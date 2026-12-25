"use client"

import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSession } from '@/hooks/use-session'
import { useToast } from '@/components/ui/toaster'
import { Phone, Copy, CheckCircle2, AlertTriangle, Bot, Link2, ArrowRight } from 'lucide-react'

export default function TelegramLinkPage() {
  const { user } = useSession()
  const { toast } = useToast()
  const [telegramCode, setTelegramCode] = useState<string>('')
  const [telegramLinked, setTelegramLinked] = useState<boolean>(false)
  const [loading, setLoading] = useState(true)
  const [isCopying, setIsCopying] = useState(false)

  useEffect(() => {
    fetchStatus()
  }, [])

  const fetchStatus = async () => {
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
          description: 'Send this code to the Telegram bot to link your account.',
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
    setIsCopying(true)
    await navigator.clipboard.writeText(telegramCode)
    setTimeout(() => setIsCopying(false), 1500)
    toast({ title: 'Copied', description: 'Telegram code copied to clipboard' })
  }

  if (loading) {
    return (
      <div className="flex min-h-[360px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-sm text-muted-foreground">Loading Telegram settings...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Telegram Linking</h1>
          <p className="text-muted-foreground">
            Connect your Telegram account to receive notifications
          </p>
        </div>
        <Button onClick={() => window.open('https://t.me/tafprocurementbot', '_blank')}>
          <Phone className="h-4 w-4 mr-2" />
          Open Bot in Telegram
        </Button>
      </div>

      {telegramLinked ? (
        <Card>
          <CardHeader>
            <CardTitle>Connected ✅</CardTitle>
            <CardDescription>
              Your Telegram account is linked to {user?.fullName}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3 p-4 rounded-xl bg-success/10 border border-success/25">
              <CheckCircle2 className="h-5 w-5 text-success shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-foreground">Linked Successfully</h3>
                <p className="text-xs text-muted-foreground">
                  You&apos;ll receive notifications through the @tafprocurementbot bot.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Bot className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Bot: @tafprocurementbot</p>
                <p className="text-sm text-muted-foreground">
                  Send /status to check your connection anytime.
                </p>
              </div>
            </div>
          </CardContent>
          <CardFooter>
            <Button
              onClick={handleRegenerate}
              disabled={loading}
              variant="outline"
            >
              {loading ? 'Regenerating...' : 'Get New Code'}
            </Button>
          </CardFooter>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Get Your Code</CardTitle>
              <CardDescription>
                Generate a personal linking code to connect Telegram
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Telegram Code</Label>
                <div className="flex gap-2">
                  <Input
                    value={telegramCode}
                    readOnly
                    className="font-mono text-lg bg-background"
                    placeholder="Click Generate Code"
                  />
                  <Button
                    onClick={handleCopy}
                    disabled={!telegramCode || isCopying}
                    size="sm"
                    variant="outline"
                  >
                    {isCopying ? 'Copied!' : (<><Copy className="h-4 w-4 mr-2" /> Copy</>)}
                  </Button>
                </div>
                {telegramCode && (
                  <p className="text-xs text-muted-foreground">
                    The code works once and does not expire until used.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-info/30 bg-info/10 p-4">
                <div className="flex items-start gap-3">
                  <div className="h-8 w-8 rounded-lg bg-info text-info-foreground flex items-center justify-center shrink-0">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">How to Link</h3>
                    <ol className="text-xs text-muted-foreground list-decimal list-inside mt-1.5 space-y-1">
                      <li>Open <a href="https://t.me/tafprocurementbot" className="text-info underline font-medium">@tafprocurementbot</a> in Telegram</li>
                      <li>Send <code className="bg-info/15 text-info px-1.5 py-0.5 rounded font-mono">/start</code></li>
                      <li>Send your code: <code className="bg-info/15 text-info px-1.5 py-0.5 rounded font-mono">{telegramCode || '—'}</code></li>
                      <li>You&apos;ll be connected instantly!</li>
                    </ol>
                  </div>
                </div>
              </div>
            </CardContent>
            <CardFooter>
              <Button
                onClick={handleRegenerate}
                disabled={loading}
                className="w-full"
              >
                {loading ? 'Generating...' : 'Generate Telegram Code'}
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Why Link Telegram?</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-medium">Instant Notifications</h4>
                  <p className="text-sm text-muted-foreground">
                    Receive approval, rejection, and suspension alerts immediately.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-medium">Account Security</h4>
                  <p className="text-sm text-muted-foreground">
                    Know right away if your account is deactivated or suspended.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-medium">Easy Commands</h4>
                  <p className="text-sm text-muted-foreground">
                    Use /status, /unlink, or /help anytime in the bot.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
