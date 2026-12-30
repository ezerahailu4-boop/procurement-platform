// Stage 3 strict status transitions, comparable totals, badges, and permission checks.

import { round2 } from '@/lib/stage2-rules'

export const ORDER_STATUSES = ['OPEN', 'CLOSED', 'CANCELLED'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const DELIVERY_STATUSES = [
  'NOT_STARTED',
  'PROCESSING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
] as const
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number]

export const PAYMENT_STATUSES = ['UNPAID', 'SUBMITTED', 'CONFIRMED', 'NOT_FOUND'] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

export const DISPUTE_STATUSES = [
  'OPEN',
  'IN_DISCUSSION',
  'RESOLVED',
  'REFERRED_TO_ARBITRATION',
] as const
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number]

/** Delivery: NOT_STARTED -> PROCESSING -> OUT_FOR_DELIVERY -> DELIVERED. No step back. */
const DELIVERY_TRANSITIONS: Record<string, Set<string>> = {
  NOT_STARTED: new Set(['PROCESSING']),
  PROCESSING: new Set(['OUT_FOR_DELIVERY']),
  OUT_FOR_DELIVERY: new Set(['DELIVERED']),
  DELIVERED: new Set([]),
}

/** Payment (pay-before orders only): UNPAID -> SUBMITTED | CONFIRMED; SUBMITTED -> CONFIRMED | NOT_FOUND; NOT_FOUND -> SUBMITTED. */
const PAYMENT_TRANSITIONS: Record<string, Set<string>> = {
  UNPAID: new Set(['SUBMITTED', 'CONFIRMED']),
  SUBMITTED: new Set(['CONFIRMED', 'NOT_FOUND']),
  NOT_FOUND: new Set(['SUBMITTED']),
  CONFIRMED: new Set([]),
}

const ORDER_TRANSITIONS: Record<string, Set<string>> = {
  OPEN: new Set(['CLOSED', 'CANCELLED']),
  CLOSED: new Set([]),
  CANCELLED: new Set([]),
}

const DISPUTE_TRANSITIONS: Record<string, Set<string>> = {
  OPEN: new Set(['IN_DISCUSSION', 'RESOLVED', 'REFERRED_TO_ARBITRATION']),
  IN_DISCUSSION: new Set(['RESOLVED', 'REFERRED_TO_ARBITRATION']),
  RESOLVED: new Set([]),
  REFERRED_TO_ARBITRATION: new Set([]),
}

export function canTransitionDeliveryStatus(from: string, to: string): boolean {
  return DELIVERY_TRANSITIONS[from]?.has(to) ?? false
}

export function canTransitionPaymentStatus(from: string, to: string): boolean {
  return PAYMENT_TRANSITIONS[from]?.has(to) ?? false
}

export function canTransitionOrderStatus(from: string, to: string): boolean {
  return ORDER_TRANSITIONS[from]?.has(to) ?? false
}

export function canTransitionDisputeStatus(from: string, to: string): boolean {
  return DISPUTE_TRANSITIONS[from]?.has(to) ?? false
}

export function nextDeliveryStatus(current: string): DeliveryStatus | null {
  switch (current) {
    case 'NOT_STARTED':
      return 'PROCESSING'
    case 'PROCESSING':
      return 'OUT_FOR_DELIVERY'
    case 'OUT_FOR_DELIVERY':
      return 'DELIVERED'
    default:
      return null
  }
}

/**
 * Comparable total per Stage 3 spec (p. 3):
 * - If buyer collects (!deliveryNeeded): goods + VAT (exclude deliveryFee).
 * - If delivery is needed & supplier offers FREE or PAID: goods + VAT + deliveryFee.
 * - If delivery is needed & supplier offers NOT_OFFERED: separated from ranked comparable list.
 */
export function computeComparableTotal(params: {
  subtotal: number
  vatTotal: number
  deliveryNeeded: boolean
  deliveryType: string
  deliveryFee: number
}): { comparable: boolean; comparableTotal: number } {
  const goodsWithVat = round2(Number(params.subtotal) + Number(params.vatTotal))
  if (!params.deliveryNeeded) {
    return { comparable: true, comparableTotal: goodsWithVat }
  }
  if (params.deliveryType === 'NOT_OFFERED') {
    return { comparable: false, comparableTotal: goodsWithVat }
  }
  const fee = params.deliveryType === 'PAID' ? Number(params.deliveryFee || 0) : 0
  return { comparable: true, comparableTotal: round2(goodsWithVat + fee) }
}

/** Check if a user holds a role or permission (COMPANY_ADMIN or PLATFORM_ADMIN bypass optionally). */
export function hasPermission(
  user: { role: string; permissions: string[] },
  perm: string,
  allowCompanyAdmin = true
): boolean {
  if (user.role === perm || user.permissions.includes(perm)) return true
  if (allowCompanyAdmin && user.role === 'COMPANY_ADMIN') return true
  return false
}

export const ORDER_STATUS_BADGE: Record<string, string> = {
  OPEN: 'bg-info/12 text-info border-info/25',
  CLOSED: 'bg-success/12 text-success border-success/25',
  CANCELLED: 'bg-destructive/12 text-destructive border-destructive/25',
}

export const DELIVERY_STATUS_BADGE: Record<string, string> = {
  NOT_STARTED: 'bg-muted text-muted-foreground border-border',
  PROCESSING: 'bg-warning/15 text-warning border-warning/30',
  OUT_FOR_DELIVERY: 'bg-info/12 text-info border-info/25',
  DELIVERED: 'bg-success/12 text-success border-success/25',
}

export const PAYMENT_STATUS_BADGE: Record<string, string> = {
  UNPAID: 'bg-muted text-muted-foreground border-border',
  SUBMITTED: 'bg-warning/15 text-warning border-warning/30',
  CONFIRMED: 'bg-success/12 text-success border-success/25',
  NOT_FOUND: 'bg-destructive/12 text-destructive border-destructive/25',
}

export const DISPUTE_STATUS_BADGE: Record<string, string> = {
  OPEN: 'bg-destructive/12 text-destructive border-destructive/25',
  IN_DISCUSSION: 'bg-warning/15 text-warning border-warning/30',
  RESOLVED: 'bg-success/12 text-success border-success/25',
  REFERRED_TO_ARBITRATION: 'bg-primary/10 text-primary border-primary/25',
}

export const STAGE3_RFQ_STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-muted text-muted-foreground border-border',
  WAITING_SIGNATURE: 'bg-warning/15 text-warning border-warning/30',
  OPEN: 'bg-success/12 text-success border-success/25',
  REJECTED: 'bg-destructive/12 text-destructive border-destructive/25',
  EVALUATING: 'bg-info/12 text-info border-info/25',
  AWAITING_SUPPLIER: 'bg-primary/12 text-primary border-primary/30',
  AWARDED: 'bg-success/15 text-success border-success/30',
  NO_QUOTES: 'bg-muted text-muted-foreground border-border',
  CANCELLED: 'bg-destructive/12 text-destructive border-destructive/25',
}

export const STAGE3_QUOTE_STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-muted text-muted-foreground border-border',
  SUBMITTED: 'bg-info/12 text-info border-info/25',
  WITHDRAWN: 'bg-muted text-muted-foreground border-border',
  SELECTED: 'bg-warning/15 text-warning border-warning/30',
  ACCEPTED: 'bg-success/12 text-success border-success/25',
  DECLINED: 'bg-destructive/12 text-destructive border-destructive/25',
  NOT_SELECTED: 'bg-muted text-muted-foreground border-border',
}

export function formatLabel(raw: string | null | undefined): string {
  if (!raw) return '—'
  return raw
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export function csvCell(value: unknown): string {
  const s = String(value ?? '')
  const escaped = s.replace(/"/g, '""')
  // Guard spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(escaped) ? `'${escaped}` : escaped
  return `"${safe}"`
}
