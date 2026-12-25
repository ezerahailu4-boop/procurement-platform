"use client"

import { ShieldCheck, Lock, Send, FileCheck2, Users, Building2 } from 'lucide-react'

const ITEMS = [
  { icon: FileCheck2, label: 'TIN & Trade Licence Verified' },
  { icon: Users, label: 'Purchaser · Signer · Selector Roles' },
  { icon: Lock, label: '6-Digit Approval PIN Security' },
  { icon: Send, label: 'Native Telegram Mini App' },
  { icon: ShieldCheck, label: '60-Day Immutable Audit Log' },
  { icon: Building2, label: 'Multi-Tenant Company Isolation' },
]

export function TrustMarquee() {
  const repeated = [...ITEMS, ...ITEMS]
  return (
    <div className="border-b border-border/80 bg-card/70 overflow-hidden py-3.5 taf-marquee-mask">
      <div className="taf-marquee-track flex w-max items-center gap-10 pr-10">
        {repeated.map((item, idx) => {
          const Icon = item.icon
          return (
            <div
              key={`${item.label}-${idx}`}
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.11em] text-muted-foreground whitespace-nowrap"
            >
              <Icon className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>{item.label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
