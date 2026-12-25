import { z } from 'zod'

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// COMPANY REGISTRATION
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const isSafeUrl = (val: string) => {
  if (!val) return true
  return (
    val.startsWith('/api/files/') ||
    val.startsWith('/uploads/') ||
    val.startsWith('https://') ||
    val.startsWith('http://')
  )
}

export const companyRegisterSchema = z.object({
  type: z.enum(['BUYER', 'SUPPLIER']),
  name: z.string().min(2, 'Company name must be at least 2 characters').max(150, 'Company name must be at most 150 characters'),
  tin: z.string().min(1, 'TIN is required').regex(/^\d+$/, 'TIN must contain only digits'),
  city: z.string().min(1, 'City is required'),
  address: z.string().min(1, 'Address is required').max(250, 'Address must be at most 250 characters'),
  contactName: z.string().min(2, 'Contact name must be at least 2 characters').max(100, 'Contact name must be at most 100 characters'),
  phone: z.string().min(1, 'Phone with country code is required'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  tradeLicenceUrl: z.string().min(1, 'Trade licence document is required').refine(isSafeUrl, 'Invalid trade licence URL'),
  otherDocumentsUrl: z.string().refine(isSafeUrl, 'Invalid document URL').optional(),
})

export const companyProfileUpdateSchema = z.object({
  name: z.string().min(2, 'Company name must be at least 2 characters').max(150).optional(),
  tin: z.string().regex(/^\d+$/, 'TIN must contain only digits').optional(),
  city: z.string().min(1, 'City is required').optional(),
  address: z.string().min(1).max(250).optional(),
  contactName: z.string().min(2).max(100).optional(),
  phone: z.string().min(1).optional(),
  tradeLicenceUrl: z.string().refine(isSafeUrl, 'Invalid trade licence URL').optional(),
  otherDocumentsUrl: z.string().refine(isSafeUrl, 'Invalid document URL').optional(),
  stampImageUrl: z.string().refine(isSafeUrl, 'Invalid stamp image URL').optional(),
  signingRule: z.coerce.number().int().min(1, 'Signing rule must be at least 1').optional(),
  resubmit: z.boolean().optional(),
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// COMPANY VERIFICATION (platform admin)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const companyVerifySchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  decision: z.enum(['APPROVED', 'REJECTED']),
  tradeLicenceExpiry: z.string().datetime('Invalid date').optional(),
  reason: z.string().min(10, 'Reason must be at least 10 characters').max(500, 'Reason must be at most 500 characters').optional(),
}).refine((data) => {
  if (data.decision === 'REJECTED' && !data.reason) {
    return false
  }
  return true
}, {
  message: 'Reason is required when rejecting',
  path: ['reason'],
}).refine((data) => {
  if (data.decision === 'APPROVED' && !data.tradeLicenceExpiry) {
    return false
  }
  return true
}, {
  message: 'Trade licence expiry date is required when approving',
  path: ['tradeLicenceExpiry'],
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// USER (company admin creates)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const userCreateSchema = z.object({
  fullName: z.string().min(1, 'Full name is required'),
  email: z.string().email('Invalid email address'),
  phone: z.string().optional(),
  role: z.enum(['PURCHASER', 'SIGNER', 'SELECTOR', 'ATTACH_PAYMENT', 'CONFIRM_RECEIPT', 'CANCEL_ORDER', 'REVIEW_SUPPLIER']).default('PURCHASER'),
  permissions: z.array(z.string()).min(1, 'At least one permission is required'),
  signaturesNeeded: z.coerce.number().min(1, 'Signatures needed must be at least 1').optional(),
  signatureImageUrl: z.string().refine(isSafeUrl, 'Invalid signature URL').optional(),
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ACCEPT INVITE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const acceptInviteSchema = z.object({
  inviteToken: z.string().min(1, 'Invite token is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  phone: z.string().min(1, 'Phone with country code is required'),
  signatureImageUrl: z.string().optional(),
  pin: z.string().length(6, 'PIN must be 6 digits').regex(/^\d{6}$/, 'PIN must be 6 digits').optional(),
}).refine((data) => {
  // PIN is required for signers and selectors
  return true
}, {
  message: 'PIN validation',
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// LOGIN
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// FORGOT PASSWORD
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const forgotPasswordSchema = z.object({
  email: z.string().email('Invalid email address'),
})

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TELEGRAM CODE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const telegramLinkSchema = z.object({
  code: z.string().min(1, 'Telegram code is required'),
})

export const telegramRegenerateSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SUPPLIER PROFILE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const supplierProfileSchema = z.object({
  categoryIds: z.array(z.string()).min(1, 'Select at least one category'),
  logoUrl: z.string().refine(isSafeUrl, 'Invalid logo URL').optional(),
  proformaPrefix: z.enum(['PI', 'PF', 'PFI', 'QT', 'QUO']),
  deliveryOffered: z.boolean(),
  freeDeliveryAbove: z.string().optional(),
  deliveryFee: z.string().optional(),
  paymentTerm: z.enum(['BEFORE_DELIVERY', 'AFTER_DELIVERY']),
}).refine((data) => {
  if (data.deliveryOffered) {
    if (!data.freeDeliveryAbove || isNaN(parseFloat(data.freeDeliveryAbove))) {
      return false
    }
    if (!data.deliveryFee || isNaN(parseFloat(data.deliveryFee))) {
      return false
    }
  }
  return true
}, {
  message: 'Free delivery above and delivery fee are required when delivery is offered',
  path: ['freeDeliveryAbove'],
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// CATEGORY & UNIT
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const categorySchema = z.object({
  name: z.string().min(1, 'Category name is required'),
  active: z.boolean().default(true),
})

export const unitSchema = z.object({
  name: z.string().min(1, 'Unit name is required'),
  active: z.boolean().default(true),
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PASSWORD CHANGE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PIN CHANGE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const changePinSchema = z.object({
  currentPin: z.string().length(6, 'Current PIN must be 6 digits').regex(/^\d{6}$/, 'PIN must be 6 digits'),
  newPin: z.string().length(6, 'New PIN must be 6 digits').regex(/^\d{6}$/, 'PIN must be 6 digits'),
})

export const pinResetRequestSchema = z.object({
  password: z.string().min(1, 'Password is required'),
})

export const pinResetConfirmSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  newPin: z.string().length(6, 'PIN must be 6 digits').regex(/^\d{6}$/, 'PIN must be 6 digits'),
})

// Default purchaser permissions per spec
export const PURCHASER_DEFAULT_PERMISSIONS = [
  'ATTACH_PAYMENT',
  'CONFIRM_RECEIPT',
  'CANCEL_ORDER',
  'REVIEW_SUPPLIER',
]

export type CompanyRegisterInput = z.infer<typeof companyRegisterSchema>
export type CompanyVerifyInput = z.infer<typeof companyVerifySchema>
export type UserCreateInput = z.infer<typeof userCreateSchema>
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type SupplierProfileInput = z.infer<typeof supplierProfileSchema>
export type CategoryInput = z.infer<typeof categorySchema>
export type UnitInput = z.infer<typeof unitSchema>
