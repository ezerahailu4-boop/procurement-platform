import nodemailer from 'nodemailer'

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: parseInt(process.env.EMAIL_PORT || '587', 10),
  secure: process.env.EMAIL_PORT === '465',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
})

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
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
  await transporter.sendMail({
    from: process.env.EMAIL_FROM || 'noreply@example.com',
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
    subject: `You've been invited to join ${companyName}`,
    html: `
      <h2>Welcome to ${safeCompany}</h2>
      <p>Hi ${safeName},</p>
      <p>You've been invited to join <strong>${safeCompany}</strong> on the Procurement Platform.</p>
      <p>
        <a href="${safeUrl}" style="background:#0f172a;color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block;">
          Accept Invite
        </a>
      </p>
      <p>This invite link is valid for 72 hours.</p>
      <p>If you did not expect this invite, please ignore this email.</p>
    `,
    text: `Hi ${fullName}, you've been invited to join ${companyName} on the Procurement Platform. Accept here: ${inviteUrl}. Valid for 72 hours.`,
  })
}

export async function sendPasswordResetEmail({
  to,
  fullName,
  resetUrl,
}: {
  to: string
  fullName: string
  resetUrl: string
}): Promise<void> {
  const safeName = escapeHtml(fullName)
  const safeUrl = escapeHtml(resetUrl)

  await sendEmail({
    to,
    subject: 'Reset your password',
    html: `
      <h2>Password Reset</h2>
      <p>Hi ${safeName},</p>
      <p>You requested a password reset. Click the button below to set a new password:</p>
      <p>
        <a href="${safeUrl}" style="background:#0f172a;color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block;">
          Reset Password
        </a>
      </p>
      <p>This link is valid for a short time. If you didn't request this, ignore this email.</p>
    `,
    text: `Hi ${fullName}, you requested a password reset. Reset here: ${resetUrl}. If you didn't request this, ignore this email.`,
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
    subject: `Company verification ${approved ? 'approved' : 'rejected'}`,
    html: `
      <h2>Verification Decision: ${safeCompany}</h2>
      <p>Your company <strong>${safeCompany}</strong> has been ${approved ? 'approved' : 'rejected'}.</p>
      ${safeReason ? `<p><strong>Reason:</strong> ${safeReason}</p>` : ''}
      ${approved ? '<p>You can now log in to the platform.</p>' : ''}
    `,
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
    html: `
      <h2>Telegram Linking Code</h2>
      <p>Hi ${safeName},</p>
      <p>Here is your personal Telegram code for <strong>${safeCompany}</strong>:</p>
      <p style="font-size:20px;font-family:monospace;background:#f1f5f9;padding:12px;border-radius:6px;text-align:center;">
        <strong>${safeCode}</strong>
      </p>
      <p>Send this code to the platform's Telegram bot to link your account.</p>
      <p>The code works once and does not expire until used.</p>
    `,
    text: `Hi ${fullName}, your Telegram code for ${companyName} is: ${telegramCode}. Send it to the Telegram bot to link your account.`,
  })
}
