import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { canTransitionRfqStatus, canTransitionQuotationStatus } from '../src/lib/stage2-rules'
import {
  canTransitionDeliveryStatus,
  canTransitionPaymentStatus,
  canTransitionOrderStatus,
  canTransitionDisputeStatus,
  computeComparableTotal,
  csvCell,
} from '../src/lib/stage3-rules'
import {
  awardSelectSchema,
  awardResponseSchema,
  disputeCreateSchema,
  supplierReviewSchema,
  baselinePriceSchema,
} from '../src/lib/stage3-validations'

let passed = 0
function test(name: string, fn: () => void) {
  fn()
  console.log(`  PASS  ${name}`)
  passed++
}

console.log('Running Stage 3 automated verification suite...\n')

test('RFQ & Quotation Stage 3 transitions enforced', () => {
  assert.equal(canTransitionRfqStatus('EVALUATING', 'AWAITING_SUPPLIER'), true)
  assert.equal(canTransitionRfqStatus('AWAITING_SUPPLIER', 'AWARDED'), true)
  assert.equal(canTransitionRfqStatus('AWAITING_SUPPLIER', 'EVALUATING'), true)
  assert.equal(canTransitionRfqStatus('AWARDED', 'OPEN'), false)
  assert.equal(canTransitionQuotationStatus('SUBMITTED', 'SELECTED'), true)
  assert.equal(canTransitionQuotationStatus('SELECTED', 'ACCEPTED'), true)
  assert.equal(canTransitionQuotationStatus('SELECTED', 'DECLINED'), true)
  assert.equal(canTransitionQuotationStatus('ACCEPTED', 'DECLINED'), false)
})

test('Delivery transitions strictly forward-only', () => {
  assert.equal(canTransitionDeliveryStatus('NOT_STARTED', 'PROCESSING'), true)
  assert.equal(canTransitionDeliveryStatus('PROCESSING', 'OUT_FOR_DELIVERY'), true)
  assert.equal(canTransitionDeliveryStatus('OUT_FOR_DELIVERY', 'DELIVERED'), true)
  assert.equal(canTransitionDeliveryStatus('PROCESSING', 'NOT_STARTED'), false)
  assert.equal(canTransitionDeliveryStatus('NOT_STARTED', 'DELIVERED'), false)
  assert.equal(canTransitionDeliveryStatus('DELIVERED', 'PROCESSING'), false)
})

test('Payment & Order & Dispute transitions strictly enforced', () => {
  assert.equal(canTransitionPaymentStatus('UNPAID', 'SUBMITTED'), true)
  assert.equal(canTransitionPaymentStatus('SUBMITTED', 'CONFIRMED'), true)
  assert.equal(canTransitionPaymentStatus('SUBMITTED', 'NOT_FOUND'), true)
  assert.equal(canTransitionPaymentStatus('NOT_FOUND', 'SUBMITTED'), true)
  assert.equal(canTransitionPaymentStatus('CONFIRMED', 'UNPAID'), false)
  assert.equal(canTransitionOrderStatus('OPEN', 'CLOSED'), true)
  assert.equal(canTransitionOrderStatus('CLOSED', 'CANCELLED'), false)
  assert.equal(canTransitionDisputeStatus('OPEN', 'IN_DISCUSSION'), true)
  assert.equal(canTransitionDisputeStatus('RESOLVED', 'OPEN'), false)
})

test('Comparable total separates no-delivery suppliers when delivery needed', () => {
  const collect = computeComparableTotal({ subtotal: 1000, vatTotal: 150, deliveryNeeded: false, deliveryType: 'PAID', deliveryFee: 500 })
  assert.equal(collect.comparable, true)
  assert.equal(collect.comparableTotal, 1150)

  const delivered = computeComparableTotal({ subtotal: 1000, vatTotal: 150, deliveryNeeded: true, deliveryType: 'PAID', deliveryFee: 300 })
  assert.equal(delivered.comparable, true)
  assert.equal(delivered.comparableTotal, 1450)

  const noDeliv = computeComparableTotal({ subtotal: 1000, vatTotal: 150, deliveryNeeded: true, deliveryType: 'NOT_OFFERED', deliveryFee: 0 })
  assert.equal(noDeliv.comparable, false)
})

test('Stage 3 validations enforce PIN, decline reason, dispute length, stars', () => {
  assert.equal(awardSelectSchema.safeParse({ quotationId: 'q1', pin: '123' }).success, false)
  assert.equal(awardSelectSchema.safeParse({ quotationId: 'q1', pin: '123456' }).success, true)
  assert.equal(awardResponseSchema.safeParse({ decision: 'DECLINE', reason: 'short' }).success, false)
  assert.equal(awardResponseSchema.safeParse({ decision: 'DECLINE', reason: 'Out of stock this week' }).success, true)
  assert.equal(disputeCreateSchema.safeParse({ orderId: 'o1', description: 'too short' }).success, false)
  assert.equal(supplierReviewSchema.safeParse({ orderId: 'o1', stars: 6 }).success, false)
  assert.equal(supplierReviewSchema.safeParse({ orderId: 'o1', stars: 5, comment: 'Great!' }).success, true)
  assert.equal(baselinePriceSchema.safeParse({ item: 'Cement', unitId: 'u1', unitPrice: 0, vatType: 'EXCLUDED', priceDate: '2026-09-01' }).success, false)
})

test('CSV export neutralizes spreadsheet formula injection', () => {
  assert.equal(csvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`)
  assert.equal(csvCell('Normal "Text"'), '"Normal ""Text"""')
})

test('Stage 3 security guards present in API routes', () => {
  const root = process.cwd()
  const compareSrc = readFileSync(resolve(root, 'src/app/api/rfqs/[id]/compare/route.ts'), 'utf8')
  const awardsSrc = readFileSync(resolve(root, 'src/app/api/awards/route.ts'), 'utf8')
  const awardSelectSrc = readFileSync(resolve(root, 'src/app/api/rfqs/[id]/award/route.ts'), 'utf8')
  const orderSrc = readFileSync(resolve(root, 'src/app/api/orders/[id]/route.ts'), 'utf8')
  const filesSrc = readFileSync(resolve(root, 'src/app/api/files/[...path]/route.ts'), 'utf8')
  assert.match(compareSrc, /isDeadlinePassed\(rfq\.deadline/)
  assert.doesNotMatch(compareSrc, /closeOverdueRfqs|expireOverdueAwards/)
  assert.doesNotMatch(awardsSrc, /expireOverdueAwards/)
  assert.doesNotMatch(awardSelectSrc, /expireOverdueAwards/)
  assert.match(awardsSrc, /awardExpired/)
  assert.match(awardsSrc, /This award has expired/)
  assert.match(orderSrc, /Pay-before order: confirm payment first/)
  assert.match(orderSrc, /A delivered order cannot be cancelled/)
  assert.match(orderSrc, /order\.paymentTerm === 'AFTER_DELIVERY'/)
  assert.match(filesSrc, /folder === 'payments'/)
  assert.match(filesSrc, /folder === 'disputes'/)
})

console.log(`\nAll ${passed} Stage 3 tests passed!`)
