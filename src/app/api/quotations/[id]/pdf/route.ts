import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { isDeadlinePassed } from '@/lib/stage2-rules'
import { generateQuotationPdf } from '@/lib/pdf'

// GET /api/quotations/[id]/pdf
// STRICT SEALED QUOTE RULE: buyers & platform admin CANNOT download quotation PDFs before the RFQ deadline!
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await context.params
    const q = await prisma.quotation.findUnique({
      where: { id },
      include: {
        rfq: {
          include: {
            company: { select: { id: true, name: true } },
            items: { include: { unit: { select: { name: true } } } },
          },
        },
        supplier: {
          include: { supplierProfile: { select: { logoUrl: true } } },
        },
        signer: { select: { fullName: true } },
        items: true,
      },
    })

    if (!q) return NextResponse.json({ error: 'Quotation not found' }, { status: 404 })

    const isSupplierOwner = q.supplierId === user.companyId
    const isBuyerOwner = q.rfq.companyId === user.companyId
    const admin = isPlatformAdmin(user)

    if (!isSupplierOwner && !isBuyerOwner && !admin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Rule 6: NEVER expose quotation prices/PDF to buyers or platform admin before deadline,
    // and NEVER expose DRAFT or WITHDRAWN quotations to them even after the deadline.
    if (!isSupplierOwner) {
      if (!isDeadlinePassed(q.rfq.deadline)) {
        return NextResponse.json(
          { error: 'Quotations are sealed until the RFQ deadline passes.' },
          { status: 403 }
        )
      }
      const buyerVisibleStatuses = new Set([
        'SUBMITTED',
        'SELECTED',
        'ACCEPTED',
        'DECLINED',
        'NOT_SELECTED',
      ])
      if (!buyerVisibleStatuses.has(q.status)) {
        return NextResponse.json(
          { error: 'Draft and withdrawn quotations are never visible to buyers or admins.' },
          { status: 403 }
        )
      }
    }

    const rfqItemMap = new Map(q.rfq.items.map((it) => [it.id, it]))

    const pdfBytes = await generateQuotationPdf({
      number: q.number,
      rfqNumber: q.rfq.number,
      rfqTitle: q.rfq.title,
      supplierName: q.supplier.name,
      supplierTin: q.supplier.tin,
      supplierCity: q.supplier.city,
      supplierLogoUrl: q.supplier.supplierProfile?.logoUrl || null,
      buyerName: q.rfq.company.name,
      currency: q.currency,
      deliveryNeeded: q.rfq.deliveryNeeded,
      deliveryType: q.deliveryType,
      deliveryFee: Number(q.deliveryFee),
      subtotal: Number(q.subtotal),
      vatTotal: Number(q.vatTotal),
      total: Number(q.total),
      leadTimeDays: q.leadTimeDays,
      paymentTerm: q.paymentTerm,
      validUntil: q.validUntil,
      notes: q.notes,
      submittedAt: q.submittedAt,
      signerName: q.signer?.fullName || null,
      signatureFile: q.signatureFile,
      stampFile: q.stampFile,
      items: q.items.map((it) => {
        const ref = rfqItemMap.get(it.rfqItemId)
        return {
          description: ref?.description || 'Item',
          quantity: Number(ref?.quantity || 0),
          unitName: ref?.unit.name || '',
          unitPrice: Number(it.unitPrice),
          vatType: it.vatType,
          vatRate: Number(it.vatRate),
          lineTotal: Number(it.lineTotal),
        }
      }),
    })

    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${q.number}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    console.error('Quotation PDF error:', error)
    return NextResponse.json({ error: 'Unable to generate quotation PDF' }, { status: 500 })
  }
}
