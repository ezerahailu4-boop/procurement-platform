import { z } from 'zod'
import { isSafeUrl } from '@/lib/validations'

export const awardSelectSchema = z.object({
  quotationId: z.string().min(1, 'Select a winning quotation'),
  reason: z.string().trim().max(500, 'Reason max 500 characters').optional().nullable(),
  estimatedTransportCost: z.coerce.number().min(0, 'Transport cost cannot be negative').optional().nullable(),
  pin: z.string().regex(/^\d{6}$/, 'Enter your 6-digit PIN'),
})

export const awardNewRoundSchema = z.object({
  deadline: z.string().min(1, 'New deadline is required'),
})

export const awardResponseSchema = z
  .object({
    decision: z.enum(['ACCEPT', 'DECLINE']),
    reason: z.string().trim().max(500).optional().nullable(),
  })
  .refine(
    (d) => d.decision !== 'DECLINE' || Boolean(d.reason && d.reason.trim().length >= 10),
    {
      message: 'Please provide a reason (10–500 characters) to decline',
      path: ['reason'],
    }
  )

export const orderDeliveryUpdateSchema = z.object({
  action: z.literal('delivery'),
  deliveryStatus: z.enum(['PROCESSING', 'OUT_FOR_DELIVERY', 'DELIVERED']),
  expectedDeliveryDate: z.string().optional().nullable(),
})

export const orderPaymentSubmitSchema = z.object({
  action: z.literal('payment_submit'),
  paymentReference: z.string().trim().max(100, 'Max 100 characters').optional().nullable(),
  paymentAttachmentUrl: z
    .string()
    .refine(isSafeUrl, 'Invalid attachment URL')
    .optional()
    .nullable(),
})

export const orderPaymentConfirmSchema = z
  .object({
    action: z.literal('payment_confirm'),
    result: z.enum(['CONFIRMED', 'NOT_FOUND']),
    note: z.string().trim().max(500).optional().nullable(),
  })
  .refine(
    (d) => d.result !== 'NOT_FOUND' || Boolean(d.note && d.note.trim().length >= 10),
    {
      message: 'Please provide a note (10–500 characters) when payment is not found',
      path: ['note'],
    }
  )

export const orderCancelSchema = z.object({
  action: z.literal('cancel'),
  reason: z.string().trim().min(10, 'Reason must be 10–500 characters').max(500),
})

export const orderAdminCloseSchema = z.object({
  action: z.literal('admin_close'),
  reason: z.string().trim().min(10, 'Reason must be 10–500 characters').max(500),
})

export const cancellationReviewDecisionSchema = z
  .object({
    reviewId: z.string().min(1),
    decision: z.enum(['ACCEPTED', 'FLAGGED']),
    note: z.string().trim().max(500).optional().nullable(),
  })
  .refine(
    (d) => d.decision !== 'FLAGGED' || Boolean(d.note && d.note.trim().length >= 10),
    {
      message: 'A note (10–500 characters) is required to flag a cancellation',
      path: ['note'],
    }
  )

export const disputeCreateSchema = z.object({
  orderId: z.string().min(1, 'Order ID is required'),
  description: z.string().trim().min(10, 'Description must be 10–1,000 characters').max(1000),
  attachmentUrl: z.string().refine(isSafeUrl, 'Invalid attachment URL').optional().nullable(),
})

export const disputeMessageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(1000),
  attachmentUrl: z.string().refine(isSafeUrl, 'Invalid attachment URL').optional().nullable(),
})

export const disputeStatusSchema = z.object({
  status: z.enum(['IN_DISCUSSION', 'RESOLVED', 'REFERRED_TO_ARBITRATION']),
  outcome: z.string().trim().max(1000).optional().nullable(),
})

export const supplierReviewSchema = z.object({
  orderId: z.string().min(1),
  stars: z.coerce.number().int().min(1, 'Choose 1 to 5 stars').max(5, 'Choose 1 to 5 stars'),
  comment: z.string().trim().max(500, 'Max 500 characters').optional().nullable(),
})

export const baselinePriceSchema = z.object({
  item: z.string().trim().min(2, 'Item must be 2–150 characters').max(150),
  unitId: z.string().min(1, 'Unit is required'),
  unitPrice: z.coerce.number().positive('Unit price must be above 0'),
  vatType: z.enum(['INCLUDED', 'EXCLUDED', 'EXEMPT']),
  priceDate: z.string().min(1, 'Price date is required'),
  usualDays: z.coerce.number().int().min(0, 'Must be 0 or more').default(0),
})

export const linkBaselineSchema = z.object({
  rfqItemId: z.string().min(1),
  baselinePriceId: z.string().optional().nullable(),
})

export const adminOtpVerifySchema = z.object({
  email: z.string().email(),
  challengeToken: z.string().min(1),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
})
