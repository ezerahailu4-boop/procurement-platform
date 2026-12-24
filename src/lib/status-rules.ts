/**
 * Strict Stage 1 status transition rules (no other transitions allowed):
 * - Company: PENDING -> ACTIVE | REJECTED; REJECTED -> PENDING; ACTIVE <-> SUSPENDED
 * - User:    INVITED -> ACTIVE; ACTIVE <-> DEACTIVATED
 */

const COMPANY_TRANSITIONS: Record<string, Set<string>> = {
  PENDING: new Set(['ACTIVE', 'REJECTED']),
  REJECTED: new Set(['PENDING']),
  ACTIVE: new Set(['SUSPENDED']),
  SUSPENDED: new Set(['ACTIVE']),
}

const USER_TRANSITIONS: Record<string, Set<string>> = {
  INVITED: new Set(['ACTIVE']),
  ACTIVE: new Set(['DEACTIVATED']),
  DEACTIVATED: new Set(['ACTIVE']),
}

export function canTransitionCompanyStatus(from: string, to: string): boolean {
  return COMPANY_TRANSITIONS[from]?.has(to) ?? false
}

export function canTransitionUserStatus(from: string, to: string): boolean {
  return USER_TRANSITIONS[from]?.has(to) ?? false
}

export const COMPANY_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending',
  ACTIVE: 'Active',
  REJECTED: 'Rejected',
  SUSPENDED: 'Suspended',
}

export const USER_STATUS_LABELS: Record<string, string> = {
  INVITED: 'Invited',
  ACTIVE: 'Active',
  DEACTIVATED: 'Deactivated',
}
