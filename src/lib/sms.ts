/**
 * Pluggable SMS service for password-reset OTPs & critical alerts.
 * Supports (checked in priority order):
 *   1. AfroMessage (Ethiopia) — AFROMESSAGE_API_KEY (+ optional AFROMESSAGE_IDENTIFIER_ID, AFROMESSAGE_SENDER_NAME)
 *   2. Twilio                 — TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER
 *   3. Generic HTTP Webhook   — SMS_API_URL (+ optional SMS_API_TOKEN)
 */

export function normalizePhone(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '')
  if (!cleaned) return ''
  // Normalize Ethiopian local formats (09xxxxxxxx / 07xxxxxxxx) to +251...
  if (/^0[79]\d{8}$/.test(cleaned)) {
    return `+251${cleaned.slice(1)}`
  }
  if (/^251[79]\d{8}$/.test(cleaned)) {
    return `+${cleaned}`
  }
  if (/^\+\d{7,15}$/.test(cleaned)) {
    return cleaned
  }
  return cleaned
}

export function maskPhone(phone: string): string {
  const normalized = normalizePhone(phone)
  if (normalized.length <= 6) return '••••'
  return `${normalized.slice(0, 4)} •••• ${normalized.slice(-3)}`
}

export function isSmsConfigured(): boolean {
  const afro = (process.env.AFROMESSAGE_API_KEY || '').trim()
  if (afro && !/your-|example|changeme/i.test(afro)) return true

  const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim()
  const tok = (process.env.TWILIO_AUTH_TOKEN || '').trim()
  const from = (process.env.TWILIO_FROM_NUMBER || '').trim()
  if (sid && tok && from && !/your-|example|changeme/i.test(sid)) return true

  const customUrl = (process.env.SMS_API_URL || '').trim()
  if (customUrl && /^https?:\/\//i.test(customUrl) && !/example\.com/i.test(customUrl)) {
    return true
  }

  return false
}

export async function sendSms({
  to,
  message,
}: {
  to: string
  message: string
}): Promise<{ provider: string }> {
  const recipient = normalizePhone(to)
  if (!recipient || !/^\+?\d{7,15}$/.test(recipient)) {
    throw new Error('INVALID_PHONE')
  }

  // 1. AfroMessage (Ethiopia)
  const afroKey = (process.env.AFROMESSAGE_API_KEY || '').trim()
  if (afroKey && !/your-|example|changeme/i.test(afroKey)) {
    const payload: Record<string, string> = {
      to: recipient,
      message,
    }
    if (process.env.AFROMESSAGE_IDENTIFIER_ID) {
      payload.from = process.env.AFROMESSAGE_IDENTIFIER_ID.trim()
    }
    if (process.env.AFROMESSAGE_SENDER_NAME) {
      payload.sender = process.env.AFROMESSAGE_SENDER_NAME.trim()
    }

    const res = await fetch('https://api.afromessage.com/api/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${afroKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`AfroMessage error (${res.status}): ${errText}`)
    }
    return { provider: 'afromessage' }
  }

  // 2. Twilio
  const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim()
  const authToken = (process.env.TWILIO_AUTH_TOKEN || '').trim()
  const fromNumber = (process.env.TWILIO_FROM_NUMBER || '').trim()
  if (sid && authToken && fromNumber && !/your-|example|changeme/i.test(sid)) {
    const body = new URLSearchParams({
      To: recipient,
      From: fromNumber,
      Body: message,
    })
    const auth = Buffer.from(`${sid}:${authToken}`).toString('base64')
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    })

    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`Twilio error (${res.status}): ${errText}`)
    }
    return { provider: 'twilio' }
  }

  // 3. Generic HTTP SMS webhook
  const customUrl = (process.env.SMS_API_URL || '').trim()
  if (customUrl && /^https?:\/\//i.test(customUrl) && !/example\.com/i.test(customUrl)) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (process.env.SMS_API_TOKEN) {
      headers.Authorization = `Bearer ${process.env.SMS_API_TOKEN.trim()}`
    }
    const res = await fetch(customUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ to: recipient, message }),
    })

    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`SMS webhook error (${res.status}): ${errText}`)
    }
    return { provider: 'webhook' }
  }

  throw new Error('SMS_NOT_CONFIGURED')
}

export async function sendPasswordResetOtpSms({
  to,
  code,
}: {
  to: string
  code: string
}): Promise<{ provider: string }> {
  return sendSms({
    to,
    message: `TAF Procurement: Your password reset code is ${code}. It expires in 10 minutes. Do not share this code.`,
  })
}
