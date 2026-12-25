"use client"

import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BorderBeamFrame } from '@/components/ui/border-beam-frame'
import { Skeleton } from '@/components/affectui/shimmer-loader'
import { useSession } from '@/hooks/use-session'
import { useToast } from '@/components/ui/toaster'
import { Copy, Check, CheckCircle2, Bot, Send, ArrowRight, ShieldCheck, Zap, Terminal } from 'lucide-react'

export default function TelegramLinkPage() {
  const { user } = useSession()
  const { toast } = useToast()
  const [telegramCode, setTelegramCode] = useState<string>('')
  const [telegramLinked, setTelegramLinked] = useState<boolean>(false)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/telegram')
        if (res.ok) {
          const data = await res.json()
          setTelegramLinked(data.telegramLinked)
        }
      } catch {
        toast({ title: 'Error', description: 'Failed to load Telegram status' })
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [toast])

  const handleRegenerate = async () => {
    if (!user?.id) {
      toast({ title: 'Error', description: 'Please wait for your session to load.' })
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/telegram', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id }),
      })
      if (res.ok) {
        const result = await res.json()
        setTelegramCode(result.telegramCode || '')
        toast({
          title: 'New Telegram Code',
          description: 'Send this code to @tafprocurementbot to link your account.',
          variant: 'info',
        })
      } else {
        const err = await res.json()
        toast({ title: 'Error', description: err.error || 'Failed to regenerate code' })
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong' })
    } finally {
      setLoading(false)
    }
  }

  const handleCopy = async () => {
    if (!telegramCode) return
    await navigator.clipboard.writeText(telegramCode)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
    toast({ title: 'Copied', description: 'Telegram code copied to clipboard.' })
  }

  if (loading) {
    return (
      <div className="space-y-6 max-w-3xl">
        <div className="space-y-2">
          <Skeleton width={220} height={30} radius={8} />
          <Skeleton width={320} height={14} radius={6} />
        </div>
        <Skeleton height={260} radius={16} />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary mb-1">
            Integrations
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Telegram Linking</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Connect @tafprocurementbot for instant approval alerts and mobile Mini App access.
          </p>
        </div>
        <Button
          variant="brand"
          className="group gap-2 shrink-0"
          onClick={() => window.open('https://t.me/tafprocurementbot', '_blank')}
        >
          <Send className="h-4 w-4" />
          Open Bot in Telegram
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </Button>
      </div>

      {telegramLinked ? (
        <BorderBeamFrame colorVariant="sunset" size="md" duration={7} strength={0.75}>
          <Card className="shadow-sm overflow-hidden">
            <div className="taf-stripe h-[3px] w-full" aria-hidden />
            <CardHeader>
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-success/15 text-success">
                  <span className="t-success-check" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                </span>
                <div>
                  <CardTitle>Connected to Telegram</CardTitle>
                  <CardDescription>
                    Linked to <strong>{user?.fullName}</strong> via @tafprocurementbot
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3 p-4 rounded-xl bg-success/10 border border-success/25">
                <CheckCircle2 className="h-5 w-5 text-success shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Live Notifications Active</h3>
                  <p className="text-xs text-muted-foreground">
                    Approvals, rejections, and security updates are delivered immediately with 3× retry protection.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-border/80 bg-muted/35 p-4">
                <Bot className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold">Bot: @tafprocurementbot</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Send <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">/app</code> to launch the Mini App or{' '}
                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">/status</code> anytime.
                  </p>
                </div>
              </div>
            </CardContent>
            <CardFooter className="gap-2">
              <Button onClick={handleRegenerate} disabled={loading} variant="outline">
                Get New Link Code
              </Button>
            </CardFooter>
          </Card>
        </BorderBeamFrame>
      ) : (
        <>
          <BorderBeamFrame colorVariant="sunset" size="md" duration={7} strength={0.8}>
            <Card className="shadow-sm overflow-hidden">
              <div className="taf-stripe h-[3px] w-full" aria-hidden />
              <CardHeader>
                <CardTitle>Generate Your One-Time Code</CardTitle>
                <CardDescription>
                  Send this personal code to <strong>@tafprocurementbot</strong> to connect your account securely.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="tg-code">Telegram linking code</Label>
                  <div className="flex gap-2">
                    <Input
                      id="tg-code"
                      value={telegramCode}
                      readOnly
                      className="font-mono text-sm tracking-wide tabular-nums bg-muted/35"
                      placeholder="Click Generate Code below"
                    />
                    <Button
                      type="button"
                      onClick={handleCopy}
                      disabled={!telegramCode}
                      variant="outline"
                      className="shrink-0 gap-1.5 min-w-[96px]"
                    >
                      {copied ? (
                        <>
                          <Check className="h-4 w-4 text-success" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          Copy
                        </>
                      )}
                    </Button>
                  </div>
                  {telegramCode && (
                    <p className="text-xs text-muted-foreground">
                      This code works once and does not expire until used.
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-info/30 bg-info/10 p-4">
                  <div className="flex items-start gap-3">
                    <div className="h-8 w-8 rounded-lg bg-info text-info-foreground flex items-center justify-center shrink-0">
                      <Bot className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">How to link in 3 steps</h3>
                      <ol className="text-xs text-muted-foreground list-decimal list-inside mt-1.5 space-y-1.5">
                        <li>
                          Open{' '}
                          <a href="https://t.me/tafprocurementbot" className="text-info underline font-semibold">
                            @tafprocurementbot
                          </a>{' '}
                          in Telegram
                        </li>
                        <li>
                          Send <code className="bg-info/15 text-info px-1.5 py-0.5 rounded font-mono">/start</code>
                        </li>
                        <li>
                          Paste and send your code:{' '}
                          <code className="bg-info/15 text-info px-1.5 py-0.5 rounded font-mono">
                            {telegramCode || '—'}
                          </code>
                        </li>
                      </ol>
                    </div>
                  </div>
                </div>
              </CardContent>
              <CardFooter>
                <Button
                  variant="brand"
                  onClick={handleRegenerate}
                  disabled={loading}
                  className="group w-full h-11 font-semibold gap-2"
                >
                  {loading ? 'Generating...' : 'Generate Telegram Code'}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Button>
              </CardFooter>
            </Card>
          </BorderBeamFrame>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <BenefitCard
              icon={Zap}
              title="Instant Alerts"
              desc="Receive approval, rejection, and suspension updates immediately."
            />
            <BenefitCard
              icon={ShieldCheck}
              title="Account Security"
              desc="Know right away if access changes or a new login occurs."
            />
            <BenefitCard
              icon={Terminal}
              title="Quick Commands"
              desc="Use /app, /status, /unlink, or /help anytime in Telegram."
            />
          </div>
        </>
      )}
    </div>
  )
}

function BenefitCard({
  icon: Icon,
  title,
  desc,
}: {
  icon: React.ElementType
  title: string
  desc: string
}) {
  return (
    <Card className="shadow-sm taf-card-hover">
      <CardContent className="p-4 space-y-2">
        <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
          <Icon className="h-4 w-4" />
        </div>
        <h4 className="text-sm font-bold">{title}</h4>
        <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
      </CardContent>
    </Card>
  )
}
