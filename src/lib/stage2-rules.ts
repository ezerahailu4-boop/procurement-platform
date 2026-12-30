// Stage 2 status transition rules, money/VAT/tier calculations, and licence checks.

export const RFQ_STATUSES = [
  'DRAFT',
  'WAITING_SIGNATURE',
  'OPEN',
  'REJECTED',
  'EVALUATING',
  'AWAITING_SUPPLIER',
  'AWARDED',
  'NO_QUOTES',
  'CANCELLED',
] as const
export type RfqStatus = (typeof RFQ_STATUSES)[number]

export const QUOTATION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'WITHDRAWN',
  'SELECTED',
  'ACCEPTED',
  'DECLINED',
  'NOT_SELECTED',
] as const
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number]

export const VAT_TYPES = ['INCLUDED', 'EXCLUDED', 'EXEMPT'] as const
export type VatType = (typeof VAT_TYPES)[number]

export const DELIVERY_TYPES = ['FREE', 'PAID', 'NOT_OFFERED'] as const
export type DeliveryType = (typeof DELIVERY_TYPES)[number]

export const STOCK_STATUSES = ['IN_STOCK', 'ON_ORDER', 'OUT_OF_STOCK'] as const
export type StockStatus = (typeof STOCK_STATUSES)[number]

/** Strict Stage 2 + Stage 3 RFQ status transitions (no others allowed) */
const RFQ_TRANSITIONS: Record<string, Set<string>> = {
  DRAFT: new Set(['WAITING_SIGNATURE', 'CANCELLED']),
  WAITING_SIGNATURE: new Set(['OPEN', 'REJECTED', 'DRAFT', 'CANCELLED']),
  REJECTED: new Set(['DRAFT', 'CANCELLED']),
  OPEN: new Set(['EVALUATING', 'NO_QUOTES', 'CANCELLED']),
  EVALUATING: new Set(['AWAITING_SUPPLIER', 'OPEN', 'CANCELLED']),
  AWAITING_SUPPLIER: new Set(['AWARDED', 'EVALUATING']),
  AWARDED: new Set([]),
  NO_QUOTES: new Set(['OPEN', 'CANCELLED']),
  CANCELLED: new Set([]),
}

/** Strict Stage 2 + Stage 3 Quotation status transitions (no others allowed) */
const QUOTATION_TRANSITIONS: Record<string, Set<string>> = {
  DRAFT: new Set(['SUBMITTED']),
  SUBMITTED: new Set(['SUBMITTED', 'WITHDRAWN', 'SELECTED', 'NOT_SELECTED']),
  SELECTED: new Set(['ACCEPTED', 'DECLINED']),
  ACCEPTED: new Set([]),
  DECLINED: new Set([]),
  NOT_SELECTED: new Set([]),
  WITHDRAWN: new Set([]),
}

export function canTransitionRfqStatus(from: string, to: string): boolean {
  return RFQ_TRANSITIONS[from]?.has(to) ?? false
}

export function canTransitionQuotationStatus(from: string, to: string): boolean {
  return QUOTATION_TRANSITIONS[from]?.has(to) ?? false
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export interface PriceTierLike {
  minQty: number
  unitPrice: number
  deliveryType: string
  deliveryFee: number | null
}

/** Pick the highest minQty tier whose minQty <= requested qty (falls back to lowest tier if qty < smallest). */
export function pickPriceTier(tiers: PriceTierLike[], qty: number): PriceTierLike | null {
  if (!tiers || tiers.length === 0) return null
  const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty)
  let chosen = sorted[0]
  for (const tier of sorted) {
    if (qty >= tier.minQty) chosen = tier
  }
  return chosen
}

export interface QuotationLineInput {
  quantity: number
  unitPrice: number
  vatType: VatType
  vatRate: number // e.g. 15 for 15%
}

export interface QuotationTotalsResult {
  lineTotals: number[]
  subtotal: number
  vatTotal: number
  deliveryFee: number
  total: number
}

/**
 * Exact Stage 2 pricing math:
 * - Line total = round2(quantity * unitPrice)
 * - Add VAT only when vatType === 'EXCLUDED'
 * - Delivery fee is added outside product lines only when deliveryNeeded && deliveryType === 'PAID'
 * - Grand total = round2(subtotal + vatTotal + deliveryFee)
 */
export function computeQuotationTotals({
  lines,
  deliveryNeeded,
  deliveryType,
  deliveryFee,
}: {
  lines: QuotationLineInput[]
  deliveryNeeded: boolean
  deliveryType: DeliveryType
  deliveryFee: number
}): QuotationTotalsResult {
  const lineTotals: number[] = []
  let subtotal = 0
  let vatTotal = 0

  for (const line of lines) {
    const lt = round2(Number(line.quantity) * Number(line.unitPrice))
    lineTotals.push(lt)
    subtotal += lt
    if (line.vatType === 'EXCLUDED') {
      vatTotal += round2(lt * (Number(line.vatRate) / 100))
    }
  }

  subtotal = round2(subtotal)
  vatTotal = round2(vatTotal)
  const effectiveDeliveryFee =
    deliveryNeeded && deliveryType === 'PAID' ? round2(Math.max(0, Number(deliveryFee) || 0)) : 0
  const total = round2(subtotal + vatTotal + effectiveDeliveryFee)

  return { lineTotals, subtotal, vatTotal, deliveryFee: effectiveDeliveryFee, total }
}

/** A quotation is strictly sealed from buyers & platform admins until the RFQ deadline passes. */
export function isDeadlinePassed(deadline: Date | string, now: Date = new Date()): boolean {
  return new Date(deadline).getTime() <= now.getTime()
}

export function isLicenceExpired(expiry: Date | string | null | undefined, now: Date = new Date()): boolean {
  if (!expiry) return false
  return new Date(expiry).getTime() < now.getTime()
}

export function isLicenceExpiringSoon(
  expiry: Date | string | null | undefined,
  days = 30,
  now: Date = new Date()
): boolean {
  if (!expiry) return false
  const ms = new Date(expiry).getTime() - now.getTime()
  return ms >= 0 && ms <= days * 24 * 60 * 60 * 1000
}

export function formatAddisDateTime(value: Date | string): string {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Addis_Ababa',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)
}

export function formatEtb(value: number | string | null | undefined): string {
  const n = typeof value === 'string' ? parseFloat(value) : Number(value)
  if (!Number.isFinite(n)) return '0.00'
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n)
}

export function formatQuotationNumber(prefix: string, seq: number): string {
  return `${prefix}-${String(seq).padStart(4, '0')}`
}

export function deliveryLabel(deliveryType: string, deliveryFee?: number | null): string {
  if (deliveryType === 'FREE') return 'Free delivery'
  if (deliveryType === 'PAID') {
    return deliveryFee != null ? `Paid delivery (ETB ${formatEtb(deliveryFee)})` : 'Paid delivery'
  }
  return 'No delivery service'
}

export const RFQ_STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-muted text-muted-foreground border-border',
  WAITING_SIGNATURE: 'bg-warning/15 text-warning border-warning/30',
  OPEN: 'bg-success/12 text-success border-success/25',
  REJECTED: 'bg-destructive/12 text-destructive border-destructive/25',
  EVALUATING: 'bg-info/12 text-info border-info/25',
  NO_QUOTES: 'bg-warning/15 text-warning border-warning/30',
  CANCELLED: 'bg-muted text-muted-foreground border-border',
}

export const QUOTATION_STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-muted text-muted-foreground border-border',
  SUBMITTED: 'bg-success/12 text-success border-success/25',
  WITHDRAWN: 'bg-destructive/12 text-destructive border-destructive/25',
}
