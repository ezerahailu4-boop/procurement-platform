import nodemailer from 'nodemailer'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Returns true when either Resend API or real (non-placeholder) SMTP credentials are configured */
export function isEmailConfigured(): boolean {
  if (process.env.RESEND_API_KEY && !/your-|example|changeme/i.test(process.env.RESEND_API_KEY)) {
    return true
  }
  const host = (process.env.EMAIL_HOST || '').trim()
  const user = (process.env.EMAIL_USER || '').trim()
  const pass = (process.env.EMAIL_PASS || '').trim()
  if (!host || !user || !pass) return false
  if (/example\.com|yourdomain\.com/i.test(host)) return false
  if (/your-email|example\.com/i.test(user)) return false
  if (/your-email-password|changeme/i.test(pass)) return false
  return true
}

function getTransporter() {
  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: parseInt(process.env.EMAIL_PORT || '587', 10),
    secure: process.env.EMAIL_PORT === '465',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  })
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  const safeTitle = escapeHtml(title)
  return `
  <!doctype html>
  <html>
    <body style="margin:0;padding:0;background:#faf8f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#221b17;">
      <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
        <tr>
          <td align="center">
            <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e4ded5;border-radius:12px;overflow:hidden;">
              <tr>
                <td style="height:4px;background:linear-gradient(90deg,#15803d 0%,#15803d 22%,#d9a006 22%,#d9a006 42%,#b91c1c 42%,#b91c1c 64%,#e65a0e 64%,#f68221 100%);"></td>
              </tr>
              <tr>
                <td style="padding:24px 28px 12px 28px;">
                  <div style="font-size:15px;font-weight:800;letter-spacing:-0.02em;color:#221b17;">
                    TAF <span style="color:#e65a0e;">Procurement</span>
                  </div>
                  <h2 style="margin:14px 0 0 0;font-size:20px;font-weight:700;color:#221b17;">${safeTitle}</h2>
                </td>
              </tr>
              <tr>
                <td style="padding:8px 28px 28px 28px;font-size:14px;line-height:1.6;color:#4a3f38;">
                  ${bodyHtml}
                </td>
              </tr>
              <tr>
                <td style="padding:14px 28px;background:#faf8f4;border-top:1px solid #eee8de;font-size:11px;color:#7a6f66;">
                  TAF Verified B2B Procurement Platform — Automated security notice.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>`
}

export type EmailType = 'invite' | 'password-reset' | 'verification-decision'

export async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string
  subject: string
  html: string
  text?: string
}): Promise<void> {
  if (!isEmailConfigured()) {
    throw new Error('EMAIL_NOT_CONFIGURED')
  }

  const from = process.env.EMAIL_FROM || process.env.EMAIL_USER || 'noreply@tafprocurement.com'

  // Support Resend HTTP API when RESEND_API_KEY is set (ideal for Vercel serverless)
  if (process.env.RESEND_API_KEY && !/your-|example|changeme/i.test(process.env.RESEND_API_KEY)) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to, subject, html, text }),
    })
    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`Resend API error (${res.status}): ${errText}`)
    }
    return
  }

  await getTransporter().sendMail({
    from,
    to,
    subject,
    html,
    text,
  })
}

export async function sendInviteEmail({
  to,
  fullName,
  companyName,
  inviteUrl,
}: {
  to: string
  fullName: string
  companyName: string
  inviteUrl: string
}): Promise<void> {
  const safeName = escapeHtml(fullName)
  const safeCompany = escapeHtml(companyName)
  const safeUrl = escapeHtml(inviteUrl)

  await sendEmail({
    to,
    subject: `You've been invited to join ${companyName} on TAF Procurement`,
    html: wrapEmailLayout(
      `Join ${companyName}`,
      `
      <p>Hi ${safeName},</p>
      <p>You've been invited to join <strong>${safeCompany}</strong> on TAF Procurement.</p>
      <p style="margin:22px 0;">
        <a href="${safeUrl}" style="background:#e65a0e;color:#ffffff;padding:12px 24px;text-decoration:none;border-radius:8px;font-weight:600;display:inline-block;">
          Accept Invite
        </a>
      </p>
      <p style="font-size:12px;color:#7a6f66;">This invite link is valid for 72 hours. If you did not expect this invite, you can ignore this email.</p>
      `
    ),
    text: `Hi ${fullName}, you've been invited to join ${companyName} on TAF Procurement. Accept here: ${inviteUrl}. Valid for 72 hours.`,
  })
}

export async function sendPasswordResetEmail({
  to,
  fullName,
  resetUrl,
  otpCode,
}: {
  to: string
  fullName: string
  resetUrl: string
  otpCode?: string
}): Promise<void> {
  const safeName = escapeHtml(fullName)
  const safeUrl = escapeHtml(resetUrl)
  const safeOtp = otpCode ? escapeHtml(otpCode) : ''

  await sendEmail({
    to,
    subject: otpCode
      ? `${otpCode} is your TAF Procurement reset code`
      : 'Reset your TAF Procurement password',
    html: wrapEmailLayout(
      'Reset your password',
      `
      <p>Hi ${safeName},</p>
      ${
        safeOtp
          ? `<p>Enter this 6-digit code to reset your password (expires in <strong>10 minutes</strong>):</p>
             <p style="margin:18px 0;font-size:28px;font-weight:800;letter-spacing:0.35em;font-family:monospace;background:#faf8f4;border:1px solid #e4ded5;padding:16px;border-radius:10px;text-align:center;color:#221b17;">
               ${safeOtp}
             </p>
             <p style="font-size:13px;color:#5a4d45;">Or click the button below to open the reset page directly (valid 1 hour):</p>`
          : `<p>We received a request to reset your password. Click below to choose a new password:</p>`
      }
      <p style="margin:20px 0;">
        <a href="${safeUrl}" style="background:#e65a0e;color:#ffffff;padding:12px 24px;text-decoration:none;border-radius:8px;font-weight:600;display:inline-block;">
          Reset Password
        </a>
      </p>
      <p style="font-size:12px;color:#7a6f66;">If you didn't request this, you can safely ignore this email.</p>
      `
    ),
    text: otpCode
      ? `Hi ${fullName}, your 6-digit TAF Procurement reset code is ${otpCode} (expires in 10 minutes). Or reset via link: ${resetUrl}`
      : `Hi ${fullName}, reset your TAF Procurement password here (valid 1 hour): ${resetUrl}. If you didn't request this, ignore this email.`,
  })
}

export async function sendVerificationDecisionEmail({
  to,
  companyName,
  decision,
  reason,
}: {
  to: string
  companyName: string
  decision: 'APPROVED' | 'REJECTED'
  reason?: string
}): Promise<void> {
  const approved = decision === 'APPROVED'
  const safeCompany = escapeHtml(companyName)
  const safeReason = reason ? escapeHtml(reason) : ''

  await sendEmail({
    to,
    subject: `Company verification ${approved ? 'approved' : 'rejected'} — ${companyName}`,
    html: wrapEmailLayout(
      approved ? 'Company Approved' : 'Verification Rejected',
      `
      <p>Your company <strong>${safeCompany}</strong> has been <strong style="color:${approved ? '#15803d' : '#b91c1c'};">${approved ? 'approved' : 'rejected'}</strong>.</p>
      ${safeReason ? `<p style="background:#faf8f4;border-left:3px solid #e65a0e;padding:10px 14px;border-radius:6px;"><strong>Reason:</strong> ${safeReason}</p>` : ''}
      ${approved ? '<p>You can now sign in to your TAF Procurement workspace.</p>' : ''}
      `
    ),
    text: `Your company ${companyName} has been ${approved ? 'approved' : 'rejected'}.${reason ? ` Reason: ${reason}` : ''}`,
  })
}

export async function sendTelegramCodeEmail({
  to,
  fullName,
  companyName,
  telegramCode,
}: {
  to: string
  fullName: string
  companyName: string
  telegramCode: string
}): Promise<void> {
  const safeName = escapeHtml(fullName)
  const safeCompany = escapeHtml(companyName)
  const safeCode = escapeHtml(telegramCode)

  await sendEmail({
    to,
    subject: `Your Telegram linking code for ${companyName}`,
    html: wrapEmailLayout(
      'Telegram Linking Code',
      `
      <p>Hi ${safeName},</p>
      <p>Here is your personal one-time code to connect <strong>${safeCompany}</strong> with <strong>@tafprocurementbot</strong>:</p>
      <p style="font-size:18px;font-family:monospace;background:#faf8f4;border:1px solid #e4ded5;padding:14px;border-radius:8px;text-align:center;color:#221b17;">
        <strong>${safeCode}</strong>
      </p>
      <p style="font-size:12px;color:#7a6f66;">The code works once and does not expire until used.</p>
      `
    ),
    text: `Hi ${fullName}, your Telegram code for ${companyName} is: ${telegramCode}. Send it to @tafprocurementbot to link your account.`,
  })
}
