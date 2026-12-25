export const STATUS_BADGE: Record<string, string> = {
  ACTIVE: 'bg-success/12 text-success border-success/25',
  APPROVED: 'bg-success/12 text-success border-success/25',
  SENT: 'bg-success/12 text-success border-success/25',
  LINKED: 'bg-success/12 text-success border-success/25',
  PENDING: 'bg-warning/15 text-warning border-warning/30',
  INVITED: 'bg-info/12 text-info border-info/25',
  REJECTED: 'bg-destructive/12 text-destructive border-destructive/25',
  FAILED: 'bg-destructive/12 text-destructive border-destructive/25',
  SUSPENDED: 'bg-muted text-muted-foreground border-border',
  INACTIVE: 'bg-muted text-muted-foreground border-border',
}

export function getStatusBadgeClass(status?: string | null): string {
  if (!status) return STATUS_BADGE.PENDING
  return STATUS_BADGE[status.toUpperCase()] || STATUS_BADGE.PENDING
}
