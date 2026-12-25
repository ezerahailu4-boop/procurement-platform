import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSessionUser, isPlatformAdmin } from '@/lib/auth'
import { generateRfqPdf } from '@/lib/pdf'

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await context.params
    const rfq = await prisma.rfq.findUnique({
      where: { id },
      include: {
        company: { select: { name: true, tin: true, city: true } },
        category: { select: { name: true } },
        items: { include: { unit: { select: { name: true } } } },
        recipients: { select: { supplierId: true } },
        signatures: {
          include: { user: { select: { fullName: true, role: true } } },
          orderBy: { signedAt: 'asc' },
        },
      },
    })

    if (!rfq) return NextResponse.json({ error: 'RFQ not found' }, { status: 404 })

    const allowed =
      rfq.companyId === user.companyId ||
      isPlatformAdmin(user) ||
      rfq.recipients.some((r) => r.supplierId === user.companyId)
    if (!allowed) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const pdfBytes = await generateRfqPdf({
      number: rfq.number,
      title: rfq.title,
      status: rfq.status,
      categoryName: rfq.category.name,
      buyerCompanyName: rfq.company.name,
      buyerTin: rfq.company.tin,
      buyerCity: rfq.company.city,
      deliveryNeeded: rfq.deliveryNeeded,
      deliveryLocation: rfq.deliveryLocation,
      deadline: rfq.deadline,
      signaturesNeeded: rfq.signaturesNeeded,
      items: rfq.items.map((it) => ({
        description: it.description,
        quantity: Number(it.quantity),
        unitName: it.unit.name,
      })),
      signatures: rfq.signatures.map((s) => ({
        signerName: s.user.fullName,
        signerRole: s.user.role,
        decision: s.decision,
        signedAt: s.signedAt,
        signatureFile: s.signatureFile,
        stampFile: s.stampFile,
      })),
    })

    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${rfq.number}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    console.error('RFQ PDF error:', error)
    return NextResponse.json({ error: 'Unable to generate RFQ PDF' }, { status: 500 })
  }
}
