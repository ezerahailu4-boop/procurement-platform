import { z } from 'zod'
import { isSafeUrl } from '@/lib/validations'

export const priceTierSchema = z
  .object({
    minQty: z.coerce.number().positive('Starting quantity must be above 0'),
    unitPrice: z.coerce.number().positive('Unit price must be above 0'),
    deliveryType: z.enum(['FREE', 'PAID', 'NOT_OFFERED']),
    deliveryFee: z.coerce.number().min(0, 'Delivery fee cannot be negative').optional().nullable(),
  })
  .refine((t) => t.deliveryType !== 'PAID' || (t.deliveryFee !== undefined && t.deliveryFee !== null && t.deliveryFee >= 0), {
    message: 'Delivery fee is required when delivery is Paid',
    path: ['deliveryFee'],
  })

export const productSchema = z.object({
  name: z.string().trim().min(2, 'Item name must be at least 2 characters').max(150, 'Item name must be at most 150 characters'),
  itemCode: z.string().trim().max(60).optional().nullable(),
  categoryId: z.string().min(1, 'Category is required'),
  unitId: z.string().min(1, 'Unit is required'),
  description: z.string().trim().min(1, 'Description is required').max(1000, 'Description max 1,000 characters'),
  specification: z.string().trim().max(1000, 'Specification max 1,000 characters').optional().nullable(),
  currency: z.enum(['ETB']).default('ETB'),
  vatType: z.enum(['INCLUDED', 'EXCLUDED', 'EXEMPT']),
  minOrderQty: z.coerce.number().positive('Minimum order quantity must be above 0'),
  stock: z.enum(['IN_STOCK', 'ON_ORDER', 'OUT_OF_STOCK']),
  leadTimeDays: z.coerce.number().int().min(0, 'Lead time cannot be negative'),
  validUntil: z.string().min(1, 'Price validity date is required'),
  visible: z.boolean().default(true),
  isLocal: z.boolean().default(true),
  priceTiers: z.array(priceTierSchema).min(1, 'Add at least one price level'),
  images: z
    .array(z.string().refine(isSafeUrl, 'Invalid image URL'))
    .max(5, 'Up to 5 images allowed')
    .default([]),
})

export const rfqItemSchema = z.object({
  description: z.string().trim().min(1, 'Item description is required').max(300),
  quantity: z.coerce.number().positive('Quantity must be above 0'),
  unitId: z.string().min(1, 'Unit is required'),
})

export const rfqCreateSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(150, 'Title max 150 characters'),
    categoryId: z.string().min(1, 'Select a category'),
    items: z.array(rfqItemSchema).min(1, 'Add at least one item line'),
    deadline: z.string().min(1, 'Deadline is required'),
    deliveryNeeded: z.boolean(),
    deliveryLocation: z.string().trim().max(250, 'Max 250 characters').optional().nullable(),
    attachmentUrl: z.string().refine(isSafeUrl, 'Invalid attachment URL').optional().nullable(),
    sendForSignature: z.boolean().default(false),
  })
  .refine(
    (d) => !d.deliveryNeeded || Boolean(d.deliveryLocation && d.deliveryLocation.trim().length > 0),
    {
      message: 'Delivery location is required when delivery is needed',
      path: ['deliveryLocation'],
    }
  )

export const rfqSignBatchSchema = z
  .object({
    rfqIds: z.array(z.string().min(1)).min(1, 'Select at least one RFQ'),
    decision: z.enum(['SIGN', 'REJECT']),
    pin: z.string().optional(),
    reason: z.string().trim().max(500).optional(),
    expectedUpdatedAt: z.record(z.string(), z.string()).optional(),
  })
  .refine((d) => d.decision !== 'SIGN' || Boolean(d.pin && /^\d{6}$/.test(d.pin)), {
    message: 'Enter your 6-digit PIN to sign',
    path: ['pin'],
  })
  .refine((d) => d.decision !== 'REJECT' || Boolean(d.reason && d.reason.trim().length >= 10), {
    message: 'Rejection reason must be 10–500 characters',
    path: ['reason'],
  })

export const quotationItemInputSchema = z.object({
  rfqItemId: z.string().min(1),
  unitPrice: z.coerce.number().positive('Unit price must be above 0'),
})

export const quotationSaveSchema = z
  .object({
    rfqId: z.string().min(1),
    items: z.array(quotationItemInputSchema).min(1, 'Quote every item line'),
    vatType: z.enum(['INCLUDED', 'EXCLUDED', 'EXEMPT']),
    deliveryType: z.enum(['FREE', 'PAID', 'NOT_OFFERED']).optional(),
    deliveryFee: z.coerce.number().min(0).optional().nullable(),
    leadTimeDays: z.coerce.number().int().min(0, 'Lead time cannot be negative'),
    paymentTerm: z.enum(['BEFORE_DELIVERY', 'AFTER_DELIVERY']),
    validUntil: z.string().min(1, 'Valid until date is required'),
    notes: z.string().trim().max(1000).optional().nullable(),
    action: z.enum(['DRAFT', 'SUBMIT', 'WITHDRAW']).default('DRAFT'),
    pin: z.string().optional(),
  })
  .refine((d) => d.action !== 'SUBMIT' || Boolean(d.pin && /^\d{6}$/.test(d.pin)), {
    message: 'Enter your 6-digit PIN to submit quotation',
    path: ['pin'],
  })

export const vatSettingSchema = z.object({
  vatRate: z.coerce.number().min(0, 'VAT rate cannot be negative').max(50, 'VAT rate looks too high'),
})
