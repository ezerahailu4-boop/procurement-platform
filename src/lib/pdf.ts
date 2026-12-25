import { readFile } from 'fs/promises'
import { existsSync } from 'fs'
import { resolve } from 'path'
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { loadStoredFileBytes } from '@/lib/stage2-storage'
import { formatAddisDateTime, formatEtb } from '@/lib/stage2-rules'

let cachedEthiopicFontBytes: Buffer | null = null

async function loadEthiopicFont(doc: PDFDocument): Promise<PDFFont | null> {
  try {
    if (!cachedEthiopicFontBytes) {
      const fontPath = resolve(process.cwd(), 'public', 'fonts', 'NotoSansEthiopic.ttf')
      if (!existsSync(fontPath)) return null
      cachedEthiopicFontBytes = await readFile(fontPath)
    }
    doc.registerFontkit(fontkit)
    return await doc.embedFont(cachedEthiopicFontBytes, { subset: true })
  } catch {
    return null
  }
}

const ETHIOPIC_RE = /[\u1200-\u137F\u1380-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]/

function pickFont(text: string, base: PDFFont, ethiopic: PDFFont | null): PDFFont {
  if (ethiopic && ETHIOPIC_RE.test(text)) return ethiopic
  return base
}

const ORANGE = rgb(0.90, 0.35, 0.05) // #e65a0e
const INK = rgb(0.13, 0.11, 0.09)
const MUTED = rgb(0.45, 0.40, 0.36)
const BORDER = rgb(0.87, 0.84, 0.80)
const BG_SOFT = rgb(0.98, 0.97, 0.95)
const GREEN = rgb(0.08, 0.50, 0.24)
const GOLD = rgb(0.85, 0.63, 0.02)
const RED = rgb(0.73, 0.11, 0.11)

async function embedStoredImage(doc: PDFDocument, url: string | null | undefined): Promise<PDFImage | null> {
  if (!url) return null
  try {
    const file = await loadStoredFileBytes(url)
    if (!file) return null
    if (file.mimeType === 'image/png') return await doc.embedPng(file.data)
    if (file.mimeType === 'image/jpeg') return await doc.embedJpg(file.data)
    return null
  } catch {
    return null
  }
}

function drawTafStripe(page: ReturnType<PDFDocument['addPage']>, width: number, y: number) {
  const segs: [number, ReturnType<typeof rgb>][] = [
    [0.22, GREEN],
    [0.20, GOLD],
    [0.22, RED],
    [0.36, ORANGE],
  ]
  let x = 0
  for (const [frac, color] of segs) {
    const w = width * frac
    page.drawRectangle({ x, y, width: w, height: 4, color })
    x += w
  }
}

function safeText(input: string | null | undefined, maxLen = 120): string {
  // Keep ASCII, Latin-1, and Ethiopic/Amharic Unicode; strip unsupported emojis/control chars
  return String(input ?? '')
    .replace(/[^\x20-\x7E\xA0-\xFF\u1200-\u137F\u1380-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
}

export async function generateRfqPdf(params: {
  number: string
  title: string
  status: string
  categoryName: string
  buyerCompanyName: string
  buyerTin: string
  buyerCity: string
  deliveryNeeded: boolean
  deliveryLocation: string | null
  deadline: Date
  signaturesNeeded: number
  items: { description: string; quantity: number; unitName: string }[]
  signatures: {
    signerName: string
    signerRole: string
    decision: string
    signedAt: Date
    signatureFile: string | null
    stampFile: string | null
  }[]
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const ethiopic = await loadEthiopicFont(doc)
  const page = doc.addPage([595.28, 841.89]) // A4
  const { width, height } = page.getSize()

  drawTafStripe(page, width, height - 4)

  // Header with TAF logo
  let brandX = 40
  try {
    const logoPath = resolve(process.cwd(), 'public', 'taf-mark.png')
    if (existsSync(logoPath)) {
      const logoBytes = await readFile(logoPath)
      const tafImg = await doc.embedPng(logoBytes)
      const dims = tafImg.scaleToFit(42, 42)
      page.drawImage(tafImg, { x: 40, y: height - 68, width: dims.width, height: dims.height })
      brandX = 92
    }
  } catch {
    // Non-fatal fallback to text branding
  }
  page.drawText('TAF PROCUREMENT', { x: brandX, y: height - 42, size: 10, font: bold, color: ORANGE })
  page.drawText('REQUEST FOR QUOTATION', { x: brandX, y: height - 64, size: 18, font: bold, color: INK })
  page.drawText(safeText(params.number), { x: 420, y: height - 56, size: 14, font: bold, color: INK })
  page.drawText(`Status: ${safeText(params.status)}`, { x: 420, y: height - 72, size: 9, font, color: MUTED })

  page.drawLine({ start: { x: 40, y: height - 84 }, end: { x: width - 40, y: height - 84 }, thickness: 1, color: BORDER })

  // Meta grid
  let y = height - 108
  page.drawRectangle({ x: 40, y: y - 58, width: width - 80, height: 70, color: BG_SOFT, borderColor: BORDER, borderWidth: 0.75 })
  const rfqTitleTxt = `Title: ${safeText(params.title, 70)}`
  page.drawText(rfqTitleTxt, { x: 52, y: y - 4, size: 11, font: pickFont(rfqTitleTxt, bold, ethiopic), color: INK })
  const buyerTxt = `Buyer: ${safeText(params.buyerCompanyName, 45)} (TIN ${safeText(params.buyerTin)})`
  page.drawText(buyerTxt, { x: 52, y: y - 22, size: 9, font: pickFont(buyerTxt, font, ethiopic), color: MUTED })
  const catTxt = `Category: ${safeText(params.categoryName, 40)}`
  page.drawText(catTxt, { x: 52, y: y - 37, size: 9, font: pickFont(catTxt, font, ethiopic), color: MUTED })
  const delivTxt = `Delivery: ${params.deliveryNeeded ? `Deliver to ${safeText(params.deliveryLocation, 45)}` : 'Buyer will collect'}`
  page.drawText(delivTxt, { x: 52, y: y - 51, size: 9, font: pickFont(delivTxt, font, ethiopic), color: INK })
  page.drawText(`Deadline (EAT):`, { x: 380, y: y - 22, size: 8.5, font: bold, color: MUTED })
  page.drawText(safeText(formatAddisDateTime(params.deadline)), { x: 380, y: y - 36, size: 10, font: bold, color: ORANGE })
  page.drawText(`Signatures: ${params.signatures.filter((s) => s.decision === 'SIGNED').length} / ${params.signaturesNeeded}`, { x: 380, y: y - 51, size: 9, font, color: MUTED })

  // Items table
  y -= 86
  page.drawText('REQUESTED ITEMS', { x: 40, y, size: 9, font: bold, color: MUTED })
  y -= 10
  page.drawRectangle({ x: 40, y: y - 20, width: width - 80, height: 22, color: INK })
  page.drawText('#', { x: 50, y: y - 13, size: 9, font: bold, color: rgb(1, 1, 1) })
  page.drawText('Description', { x: 76, y: y - 13, size: 9, font: bold, color: rgb(1, 1, 1) })
  page.drawText('Quantity', { x: 410, y: y - 13, size: 9, font: bold, color: rgb(1, 1, 1) })
  page.drawText('Unit', { x: 485, y: y - 13, size: 9, font: bold, color: rgb(1, 1, 1) })
  y -= 20

  params.items.forEach((item, idx) => {
    if (y < 160) return
    const rowBg = idx % 2 === 1 ? BG_SOFT : rgb(1, 1, 1)
    page.drawRectangle({ x: 40, y: y - 22, width: width - 80, height: 22, color: rowBg, borderColor: BORDER, borderWidth: 0.4 })
    page.drawText(String(idx + 1), { x: 50, y: y - 14, size: 9, font, color: MUTED })
    const descTxt = safeText(item.description, 58)
    page.drawText(descTxt, { x: 76, y: y - 14, size: 9, font: pickFont(descTxt, font, ethiopic), color: INK })
    page.drawText(formatEtb(item.quantity), { x: 410, y: y - 14, size: 9, font: bold, color: INK })
    const unitTxt = safeText(item.unitName, 14)
    page.drawText(unitTxt, { x: 485, y: y - 14, size: 9, font: pickFont(unitTxt, font, ethiopic), color: MUTED })
    y -= 22
  })

  // Signatures & company stamp section
  y -= 34
  page.drawText('AUTHORIZED SIGNATURES & COMPANY STAMP', { x: 40, y, size: 9, font: bold, color: MUTED })
  y -= 14

  let sx = 40
  const approvedSigs = params.signatures.filter((s) => s.decision === 'SIGNED')
  for (const sig of approvedSigs.slice(0, 3)) {
    page.drawRectangle({ x: sx, y: y - 92, width: 162, height: 92, color: BG_SOFT, borderColor: BORDER, borderWidth: 0.75 })
    const sigImg = await embedStoredImage(doc, sig.signatureFile)
    if (sigImg) {
      const dims = sigImg.scaleToFit(90, 42)
      page.drawImage(sigImg, { x: sx + 10, y: y - 50, width: dims.width, height: dims.height })
    }
    const stampImg = await embedStoredImage(doc, sig.stampFile)
    if (stampImg) {
      const dims = stampImg.scaleToFit(48, 48)
      page.drawImage(stampImg, { x: sx + 104, y: y - 54, width: dims.width, height: dims.height })
    }
    page.drawLine({ start: { x: sx + 10, y: y - 58 }, end: { x: sx + 152, y: y - 58 }, thickness: 0.6, color: BORDER })
    const sigNameTxt = safeText(sig.signerName, 24)
    page.drawText(sigNameTxt, { x: sx + 10, y: y - 70, size: 8.5, font: pickFont(sigNameTxt, bold, ethiopic), color: INK })
    page.drawText(`${safeText(sig.signerRole, 14)} | ${safeText(formatAddisDateTime(sig.signedAt))}`, { x: sx + 10, y: y - 82, size: 6.5, font, color: MUTED })
    sx += 174
  }

  if (approvedSigs.length === 0) {
    page.drawText('No signatures recorded yet.', { x: 40, y: y - 16, size: 9, font, color: MUTED })
  }

  // Footer
  page.drawText('Generated by TAF Procurement Platform — Sealed bidding compliant.', {
    x: 40,
    y: 28,
    size: 8,
    font,
    color: MUTED,
  })

  return await doc.save()
}

export async function generateQuotationPdf(params: {
  number: string
  rfqNumber: string
  rfqTitle: string
  supplierName: string
  supplierTin: string
  supplierCity: string
  supplierLogoUrl: string | null
  buyerName: string
  currency: string
  deliveryNeeded: boolean
  deliveryType: string
  deliveryFee: number
  subtotal: number
  vatTotal: number
  total: number
  leadTimeDays: number
  paymentTerm: string
  validUntil: Date
  notes: string | null
  submittedAt: Date | null
  signerName: string | null
  signatureFile: string | null
  stampFile: string | null
  items: {
    description: string
    quantity: number
    unitName: string
    unitPrice: number
    vatType: string
    vatRate: number
    lineTotal: number
  }[]
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const ethiopic = await loadEthiopicFont(doc)
  const page = doc.addPage([595.28, 841.89])
  const { width, height } = page.getSize()

  drawTafStripe(page, width, height - 4)

  // Supplier logo & header
  const logoImg = await embedStoredImage(doc, params.supplierLogoUrl)
  let titleX = 40
  if (logoImg) {
    const dims = logoImg.scaleToFit(56, 56)
    page.drawImage(logoImg, { x: 40, y: height - 74, width: dims.width, height: dims.height })
    titleX = 108
  }

  const supNameTxt = safeText(params.supplierName, 40)
  page.drawText(supNameTxt, { x: titleX, y: height - 40, size: 15, font: pickFont(supNameTxt, bold, ethiopic), color: INK })
  const supCityTxt = `TIN: ${safeText(params.supplierTin)} | ${safeText(params.supplierCity)}`
  page.drawText(supCityTxt, { x: titleX, y: height - 55, size: 9, font: pickFont(supCityTxt, font, ethiopic), color: MUTED })

  page.drawText('QUOTATION', { x: 420, y: height - 40, size: 18, font: bold, color: ORANGE })
  page.drawText(safeText(params.number), { x: 420, y: height - 56, size: 12, font: bold, color: INK })
  page.drawText(`Ref: ${safeText(params.rfqNumber)}`, { x: 420, y: height - 70, size: 8.5, font, color: MUTED })

  page.drawLine({ start: { x: 40, y: height - 86 }, end: { x: width - 40, y: height - 86 }, thickness: 1, color: BORDER })

  // Meta
  let y = height - 106
  const toTxt = `To: ${safeText(params.buyerName, 50)}`
  page.drawText(toTxt, { x: 40, y, size: 10, font: pickFont(toTxt, bold, ethiopic), color: INK })
  const qRfqTitleTxt = `RFQ: ${safeText(params.rfqTitle, 60)}`
  page.drawText(qRfqTitleTxt, { x: 40, y: y - 16, size: 9, font: pickFont(qRfqTitleTxt, font, ethiopic), color: MUTED })
  page.drawText(`Valid until: ${safeText(formatAddisDateTime(params.validUntil))}`, { x: 375, y, size: 9, font, color: INK })
  page.drawText(`Lead time: ${params.leadTimeDays} day(s)`, { x: 375, y: y - 15, size: 9, font, color: MUTED })
  page.drawText(
    `Payment: ${params.paymentTerm === 'AFTER_DELIVERY' ? 'After delivery' : 'Before delivery'}`,
    { x: 375, y: y - 30, size: 9, font, color: MUTED }
  )

  // Table
  y -= 52
  page.drawRectangle({ x: 40, y: y - 22, width: width - 80, height: 22, color: INK })
  page.drawText('Description', { x: 48, y: y - 14, size: 8.5, font: bold, color: rgb(1, 1, 1) })
  page.drawText('Qty', { x: 270, y: y - 14, size: 8.5, font: bold, color: rgb(1, 1, 1) })
  page.drawText('Unit Price', { x: 330, y: y - 14, size: 8.5, font: bold, color: rgb(1, 1, 1) })
  page.drawText('VAT', { x: 410, y: y - 14, size: 8.5, font: bold, color: rgb(1, 1, 1) })
  page.drawText('Line Total', { x: 472, y: y - 14, size: 8.5, font: bold, color: rgb(1, 1, 1) })
  y -= 22

  params.items.forEach((item, idx) => {
    if (y < 230) return
    const bg = idx % 2 === 1 ? BG_SOFT : rgb(1, 1, 1)
    page.drawRectangle({ x: 40, y: y - 22, width: width - 80, height: 22, color: bg, borderColor: BORDER, borderWidth: 0.4 })
    const qDescTxt = safeText(item.description, 38)
    page.drawText(qDescTxt, { x: 48, y: y - 14, size: 8.5, font: pickFont(qDescTxt, font, ethiopic), color: INK })
    const qQtyTxt = `${formatEtb(item.quantity)} ${safeText(item.unitName, 6)}`
    page.drawText(qQtyTxt, { x: 270, y: y - 14, size: 8, font: pickFont(qQtyTxt, font, ethiopic), color: MUTED })
    page.drawText(formatEtb(item.unitPrice), { x: 330, y: y - 14, size: 8.5, font, color: INK })
    page.drawText(item.vatType === 'EXCLUDED' ? `+${item.vatRate}%` : item.vatType === 'INCLUDED' ? 'Incl.' : 'Exempt', { x: 410, y: y - 14, size: 8, font, color: MUTED })
    page.drawText(formatEtb(item.lineTotal), { x: 472, y: y - 14, size: 8.5, font: bold, color: INK })
    y -= 22
  })

  // Totals box (delivery fee strictly outside product lines; Free delivery in BOLD)
  y -= 18
  page.drawRectangle({ x: 310, y: y - 88, width: width - 350, height: 96, color: BG_SOFT, borderColor: BORDER, borderWidth: 0.75 })
  page.drawText('Lines subtotal:', { x: 322, y: y - 10, size: 9, font, color: MUTED })
  page.drawText(`${params.currency} ${formatEtb(params.subtotal)}`, { x: 455, y: y - 10, size: 9, font: bold, color: INK })

  page.drawText('VAT:', { x: 322, y: y - 28, size: 9, font, color: MUTED })
  page.drawText(`${params.currency} ${formatEtb(params.vatTotal)}`, { x: 455, y: y - 28, size: 9, font: bold, color: INK })

  if (params.deliveryNeeded) {
    if (params.deliveryType === 'FREE') {
      page.drawText('Delivery:', { x: 322, y: y - 46, size: 9, font, color: MUTED })
      page.drawText('Free delivery', { x: 455, y: y - 46, size: 9.5, font: bold, color: GREEN })
    } else if (params.deliveryType === 'PAID') {
      page.drawText('Delivery fee:', { x: 322, y: y - 46, size: 9, font, color: MUTED })
      page.drawText(`${params.currency} ${formatEtb(params.deliveryFee)}`, { x: 455, y: y - 46, size: 9, font: bold, color: INK })
    } else {
      page.drawText('Delivery:', { x: 322, y: y - 46, size: 9, font, color: MUTED })
      page.drawText('No delivery service', { x: 455, y: y - 46, size: 8.5, font, color: MUTED })
    }
  } else {
    page.drawText('Collection:', { x: 322, y: y - 46, size: 9, font, color: MUTED })
    page.drawText('Buyer will collect', { x: 455, y: y - 46, size: 8.5, font, color: MUTED })
  }

  page.drawLine({ start: { x: 322, y: y - 58 }, end: { x: width - 52, y: y - 58 }, thickness: 0.75, color: BORDER })
  page.drawText('Grand total:', { x: 322, y: y - 75, size: 10.5, font: bold, color: INK })
  page.drawText(`${params.currency} ${formatEtb(params.total)}`, { x: 448, y: y - 75, size: 10.5, font: bold, color: ORANGE })

  // Notes
  if (params.notes) {
    page.drawText('Notes:', { x: 40, y: y - 10, size: 9, font: bold, color: MUTED })
    const notesTxt = safeText(params.notes, 90)
    page.drawText(notesTxt, { x: 40, y: y - 24, size: 8.5, font: pickFont(notesTxt, font, ethiopic), color: INK })
  }

  // Authorized signature & stamp
  y -= 126
  page.drawText('SUPPLIER SIGNATURE & STAMP', { x: 40, y, size: 9, font: bold, color: MUTED })
  page.drawRectangle({ x: 40, y: y - 92, width: 230, height: 84, color: BG_SOFT, borderColor: BORDER, borderWidth: 0.75 })
  const sigImg = await embedStoredImage(doc, params.signatureFile)
  if (sigImg) {
    const dims = sigImg.scaleToFit(110, 44)
    page.drawImage(sigImg, { x: 52, y: y - 58, width: dims.width, height: dims.height })
  }
  const stampImg = await embedStoredImage(doc, params.stampFile)
  if (stampImg) {
    const dims = stampImg.scaleToFit(54, 54)
    page.drawImage(stampImg, { x: 185, y: y - 62, width: dims.width, height: dims.height })
  }
  page.drawLine({ start: { x: 52, y: y - 65 }, end: { x: 256, y: y - 65 }, thickness: 0.6, color: BORDER })
  const signerLineTxt =
    safeText(params.signerName || 'Authorized Signatory', 34) +
    (params.submittedAt ? ` | ${safeText(formatAddisDateTime(params.submittedAt))}` : ' (Draft)')
  page.drawText(signerLineTxt, { x: 52, y: y - 78, size: 7.5, font: pickFont(signerLineTxt, font, ethiopic), color: MUTED })

  page.drawText('Generated by TAF Procurement Platform.', { x: 40, y: 28, size: 8, font, color: MUTED })

  return await doc.save()
}
