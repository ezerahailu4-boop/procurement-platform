import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { round2 } from '@/lib/stage2-rules'
import { computeComparableTotal, csvCell, hasPermission } from '@/lib/stage3-rules'

// GET /api/reports?scope=buyer|platform&from=&to=&categoryId=&supplierId=&format=json|csv
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const admin = isPlatformAdmin(user)
    const scope = searchParams.get('scope') === 'platform' ? 'platform' : 'buyer'
    const from = searchParams.get('from')?.trim() || ''
    const to = searchParams.get('to')?.trim() || ''
    const categoryId = searchParams.get('categoryId')?.trim() || ''
    const supplierId = searchParams.get('supplierId')?.trim() || ''
    const format = searchParams.get('format') || 'json'

    if (from && to && new Date(from).getTime() > new Date(to).getTime()) {
      return NextResponse.json({ error: 'Start date cannot be after end date.' }, { status: 400 })
    }

    const dateFilter: Record<string, Date> = {}
    if (from) dateFilter.gte = new Date(`${from}T00:00:00.000Z`)
    if (to) dateFilter.lte = new Date(`${to}T23:59:59.999Z`)

    // PLATFORM REPORTS
    if (scope === 'platform') {
      if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

      const [
        totalCompanies,
        activeBuyers,
        activeSuppliers,
        pendingCompanies,
        totalRfqs,
        awardedRfqs,
        orders,
        flaggedCancellations,
        totalProducts,
        localProducts,
      ] = await Promise.all([
        prisma.company.count(),
        prisma.company.count({ where: { type: 'BUYER', status: 'ACTIVE' } }),
        prisma.company.count({ where: { type: 'SUPPLIER', status: 'ACTIVE' } }),
        prisma.company.count({ where: { status: 'PENDING' } }),
        prisma.rfq.count(Object.keys(dateFilter).length ? { where: { createdAt: dateFilter } } : undefined),
        prisma.rfq.count({
          where: {
            status: 'AWARDED',
            ...(Object.keys(dateFilter).length ? { createdAt: dateFilter } : {}),
          },
        }),
        prisma.order.findMany({
          where: {
            status: { not: 'CANCELLED' },
            ...(Object.keys(dateFilter).length ? { createdAt: dateFilter } : {}),
          },
          select: { total: true },
        }),
        prisma.cancellationReview.count({
          where: {
            status: 'FLAGGED',
            ...(Object.keys(dateFilter).length ? { createdAt: dateFilter } : {}),
          },
        }),
        prisma.product.count(),
        prisma.product.count({ where: { isLocal: true } }),
      ])

      const orderValue = round2(orders.reduce((s, o) => s + Number(o.total), 0))
      const awardRate = totalRfqs > 0 ? round2((awardedRfqs / totalRfqs) * 100) : 0
      const localShare = totalProducts > 0 ? round2((localProducts / totalProducts) * 100) : 0

      const payload = {
        scope: 'platform',
        companies: { total: totalCompanies, activeBuyers, activeSuppliers, pending: pendingCompanies },
        rfqs: { total: totalRfqs, awarded: awardedRfqs, awardRatePct: awardRate },
        orders: { count: orders.length, totalValue: orderValue },
        flaggedCancellations,
        localProducts: { local: localProducts, total: totalProducts, sharePct: localShare },
      }

      if (format === 'csv') {
        const rows = [
          ['Metric', 'Value'],
          ['Total Companies', totalCompanies],
          ['Active Buyers', activeBuyers],
          ['Active Suppliers', activeSuppliers],
          ['Pending Companies', pendingCompanies],
          ['Total RFQs', totalRfqs],
          ['Awarded RFQs', awardedRfqs],
          ['Award Rate (%)', awardRate],
          ['Non-Cancelled Orders', orders.length],
          ['Order Value (ETB)', orderValue],
          ['Flagged Cancellations', flaggedCancellations],
          ['Local Products (%)', localShare],
        ]
        const csv = rows.map((r) => r.map(csvCell).join(',')).join('\n')
        return new NextResponse(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="taf-platform-report.csv"',
          },
        })
      }

      return NextResponse.json(payload)
    }

    // BUYER REPORTS (company admin, selector, or platform admin)
    if (!admin && user.role !== 'COMPANY_ADMIN' && !hasPermission(user, 'SELECTOR')) {
      return NextResponse.json(
        { error: 'Only company admins or selectors can view buyer reports.' },
        { status: 403 }
      )
    }

    const rfqWhere: Record<string, unknown> = admin ? {} : { companyId: user.companyId }
    if (Object.keys(dateFilter).length) rfqWhere.createdAt = dateFilter
    if (categoryId && categoryId !== 'ALL') rfqWhere.categoryId = categoryId

    const rfqs = await prisma.rfq.findMany({
      where: rfqWhere,
      include: {
        category: { select: { name: true } },
        recipients: { select: { supplierId: true, round: true } },
        items: {
          include: {
            baselinePrice: true,
            unit: { select: { name: true } },
          },
        },
        quotations: {
          where: { status: { in: ['SUBMITTED', 'SELECTED', 'ACCEPTED', 'DECLINED', 'NOT_SELECTED'] } },
          include: {
            supplier: { select: { id: true, name: true } },
            items: true,
          },
        },
        orders: {
          where: {
            status: { not: 'CANCELLED' },
            ...(supplierId && supplierId !== 'ALL' ? { supplierId } : {}),
          },
          include: { supplier: { select: { id: true, name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 250,
    })

    // 1. Speed (days from RFQ created to awarded)
    const speedDays: number[] = []
    // 2. Competition
    let invitedTotal = 0
    let quotesTotal = 0
    // 3. Price spread
    const priceSpread: { rfqNumber: string; awarded: number; average: number; highest: number }[] = []
    // 4. Savings against baseline (same unit + VAT type only)
    const savingsRows: {
      rfqNumber: string
      item: string
      baselineUnitPrice: number
      awardedUnitPrice: number
      quantity: number
      savings: number
      priceDate: string
    }[] = []
    // 5. Exceptions
    const exceptions: { rfqNumber: string; type: string; detail: string }[] = []
    // 6. Spend by category & supplier
    const spendByCategory = new Map<string, number>()
    const spendBySupplier = new Map<string, number>()
    const seenSuppliers = new Map<string, string>()

    for (const r of rfqs) {
      for (const q of r.quotations) seenSuppliers.set(q.supplier.id, q.supplier.name)
      for (const ord of r.orders) seenSuppliers.set(ord.supplier.id, ord.supplier.name)
      const roundRecipients = r.recipients.filter((rec) => rec.round === r.round)
      const roundQuotes = r.quotations.filter((q) => q.round === r.round)
      invitedTotal += roundRecipients.length
      quotesTotal += roundQuotes.length

      if (r.awardedAt) {
        const days = Math.max(0, (r.awardedAt.getTime() - r.createdAt.getTime()) / (24 * 60 * 60 * 1000))
        speedDays.push(round2(days))
      }

      const winnerQuote = roundQuotes.find(
        (q) => q.id === r.selectedQuotationId || q.status === 'ACCEPTED'
      )

      if (winnerQuote) {
        if (supplierId && supplierId !== 'ALL' && winnerQuote.supplierId !== supplierId) {
          continue
        }
        const totals = roundQuotes.map((q) =>
          computeComparableTotal({
            subtotal: Number(q.subtotal),
            vatTotal: Number(q.vatTotal),
            deliveryNeeded: r.deliveryNeeded,
            deliveryType: q.deliveryType,
            deliveryFee: Number(q.deliveryFee),
          }).comparableTotal
        )
        const awardedTot = computeComparableTotal({
          subtotal: Number(winnerQuote.subtotal),
          vatTotal: Number(winnerQuote.vatTotal),
          deliveryNeeded: r.deliveryNeeded,
          deliveryType: winnerQuote.deliveryType,
          deliveryFee: Number(winnerQuote.deliveryFee),
        }).comparableTotal
        const avg = totals.length ? round2(totals.reduce((s, v) => s + v, 0) / totals.length) : awardedTot
        const highest = totals.length ? Math.max(...totals) : awardedTot
        priceSpread.push({ rfqNumber: r.number, awarded: awardedTot, average: avg, highest })

        const lowest = totals.length ? Math.min(...totals) : awardedTot
        if (awardedTot > lowest + 0.01) {
          exceptions.push({
            rfqNumber: r.number,
            type: 'Above Lowest',
            detail: r.selectionReason || 'No reason recorded',
          })
        }
        if (roundQuotes.length === 1) {
          exceptions.push({
            rfqNumber: r.number,
            type: 'Single-Quote Award',
            detail: `Awarded with only 1 quote (${winnerQuote.supplier.name})`,
          })
        }
        if (r.sameSignerAndSelector) {
          exceptions.push({
            rfqNumber: r.number,
            type: 'Same Signer & Selector',
            detail: 'Same person both signed and selected the winner.',
          })
        }

        // Baseline savings (strictly same unitId AND vatType!)
        for (const item of r.items) {
          const b = item.baselinePrice
          if (!b || b.unitId !== item.unitId) continue
          const qi = winnerQuote.items.find((x) => x.rfqItemId === item.id)
          if (!qi || qi.vatType !== b.vatType) continue
          const basePrice = Number(b.unitPrice)
          const awardPrice = Number(qi.unitPrice)
          const qty = Number(item.quantity)
          savingsRows.push({
            rfqNumber: r.number,
            item: item.description,
            baselineUnitPrice: basePrice,
            awardedUnitPrice: awardPrice,
            quantity: qty,
            savings: round2((basePrice - awardPrice) * qty),
            priceDate: b.priceDate.toISOString().slice(0, 10),
          })
        }
      }

      for (const ord of r.orders) {
        const val = Number(ord.total)
        spendByCategory.set(r.category.name, round2((spendByCategory.get(r.category.name) || 0) + val))
        spendBySupplier.set(ord.supplier.name, round2((spendBySupplier.get(ord.supplier.name) || 0) + val))
      }
    }

    const avgSpeed = speedDays.length
      ? round2(speedDays.reduce((s, d) => s + d, 0) / speedDays.length)
      : null
    const maxSpeed = speedDays.length ? Math.max(...speedDays) : null
    const totalSavings = round2(savingsRows.reduce((s, r) => s + r.savings, 0))
    const totalSpend = round2(Array.from(spendByCategory.values()).reduce((s, v) => s + v, 0))

    const result = {
      scope: 'buyer',
      rfqCount: rfqs.length,
      speed: { avgDays: avgSpeed, longestDays: maxSpeed },
      competition: {
        invitedSuppliers: invitedTotal,
        submittedQuotes: quotesTotal,
        avgQuotesPerRfq: rfqs.length > 0 ? round2(quotesTotal / rfqs.length) : 0,
      },
      priceSpread,
      savings: { total: totalSavings, rows: savingsRows },
      exceptions,
      spend: {
        total: totalSpend,
        byCategory: Array.from(spendByCategory.entries()).map(([name, total]) => ({ name, total })),
        bySupplier: Array.from(spendBySupplier.entries()).map(([name, total]) => ({ name, total })),
      },
      suppliers: Array.from(seenSuppliers.entries())
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }

    if (format === 'csv') {
      const lines: unknown[][] = [
        ['Section', 'Label', 'Value 1', 'Value 2', 'Value 3'],
        ['Speed', 'Average days to award', avgSpeed ?? 'N/A', '', ''],
        ['Speed', 'Longest days to award', maxSpeed ?? 'N/A', '', ''],
        ['Competition', 'Suppliers invited', invitedTotal, 'Quotes submitted', quotesTotal],
        ['Savings', 'Total verified savings (ETB)', totalSavings, '', ''],
        ['Spend', 'Total non-cancelled spend (ETB)', totalSpend, '', ''],
        ...result.spend.byCategory.map((c) => ['Spend by Category', c.name, c.total, '', '']),
        ...result.spend.bySupplier.map((s) => ['Spend by Supplier', s.name, s.total, '', '']),
        ...exceptions.map((e) => ['Exception', e.rfqNumber, e.type, e.detail, '']),
      ]
      const csv = lines.map((r) => r.map(csvCell).join(',')).join('\n')
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="taf-buyer-report.csv"',
        },
      })
    }

    return NextResponse.json(result)
  } catch (error) {
    if ((error as { digest?: string })?.digest === 'HANGING_PROMISE_REJECTION') throw error
    console.error('Reports error:', error)
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
  }
}
