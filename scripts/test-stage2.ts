import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  pickPriceTier,
  computeQuotationTotals,
  canTransitionRfqStatus,
  canTransitionQuotationStatus,
  isDeadlinePassed,
  isLicenceExpired,
  isLicenceExpiringSoon,
  formatQuotationNumber,
  deliveryLabel,
  round2,
} from '../src/lib/stage2-rules'
import {
  productSchema,
  rfqCreateSchema,
  rfqSignBatchSchema,
  quotationSaveSchema,
  vatSettingSchema,
} from '../src/lib/stage2-validations'

let passed = 0
function test(name: string, fn: () => void) {
  fn()
  passed++
  console.log(`  PASS  ${name}`)
}

console.log('Running Stage 2 automated verification suite...\n')

// 1. Price tier selection
test('pickPriceTier selects exact matching tier and higher tiers', () => {
  const tiers = [
    { minQty: 1, unitPrice: 100, deliveryType: 'PAID', deliveryFee: 500 },
    { minQty: 10, unitPrice: 90, deliveryType: 'PAID', deliveryFee: 300 },
    { minQty: 50, unitPrice: 75, deliveryType: 'FREE', deliveryFee: null },
  ]
  assert.equal(pickPriceTier(tiers, 1)?.unitPrice, 100)
  assert.equal(pickPriceTier(tiers, 9)?.unitPrice, 100)
  assert.equal(pickPriceTier(tiers, 10)?.unitPrice, 90)
  assert.equal(pickPriceTier(tiers, 49)?.unitPrice, 90)
  assert.equal(pickPriceTier(tiers, 50)?.unitPrice, 75)
  assert.equal(pickPriceTier(tiers, 200)?.deliveryType, 'FREE')
})

test('pickPriceTier falls back to lowest tier below smallest minQty', () => {
  const tiers = [
    { minQty: 20, unitPrice: 40, deliveryType: 'NOT_OFFERED', deliveryFee: null },
    { minQty: 5, unitPrice: 50, deliveryType: 'FREE', deliveryFee: null },
  ]
  assert.equal(pickPriceTier(tiers, 2)?.unitPrice, 50)
  assert.equal(pickPriceTier([], 5), null)
})

// 2. Quotation totals, VAT & delivery math
test('computeQuotationTotals adds 15% VAT only for EXCLUDED', () => {
  const excluded = computeQuotationTotals({
    lines: [
      { quantity: 3, unitPrice: 100.33, vatType: 'EXCLUDED', vatRate: 15 },
      { quantity: 2, unitPrice: 50, vatType: 'EXCLUDED', vatRate: 15 },
    ],
    deliveryNeeded: true,
    deliveryType: 'PAID',
    deliveryFee: 250,
  })
  // 3 * 100.33 = 300.99; VAT = 45.15; 2 * 50 = 100; VAT = 15.00
  assert.deepEqual(excluded.lineTotals, [300.99, 100])
  assert.equal(excluded.subtotal, 400.99)
  assert.equal(excluded.vatTotal, 60.15)
  assert.equal(excluded.deliveryFee, 250)
  assert.equal(excluded.total, round2(400.99 + 60.15 + 250))

  const included = computeQuotationTotals({
    lines: [{ quantity: 4, unitPrice: 250, vatType: 'INCLUDED', vatRate: 15 }],
    deliveryNeeded: true,
    deliveryType: 'FREE',
    deliveryFee: 999, // ignored for FREE
  })
  assert.equal(included.subtotal, 1000)
  assert.equal(included.vatTotal, 0)
  assert.equal(included.deliveryFee, 0)
  assert.equal(included.total, 1000)

  const exempt = computeQuotationTotals({
    lines: [{ quantity: 10, unitPrice: 12.5, vatType: 'EXEMPT', vatRate: 15 }],
    deliveryNeeded: true,
    deliveryType: 'NOT_OFFERED',
    deliveryFee: 100, // ignored for NOT_OFFERED
  })
  assert.equal(exempt.subtotal, 125)
  assert.equal(exempt.vatTotal, 0)
  assert.equal(exempt.deliveryFee, 0)
  assert.equal(exempt.total, 125)
})

test('computeQuotationTotals strips delivery fee when buyer collects', () => {
  const pickup = computeQuotationTotals({
    lines: [{ quantity: 5, unitPrice: 200, vatType: 'EXCLUDED', vatRate: 15 }],
    deliveryNeeded: false,
    deliveryType: 'PAID',
    deliveryFee: 500,
  })
  assert.equal(pickup.deliveryFee, 0)
  assert.equal(pickup.subtotal, 1000)
  assert.equal(pickup.vatTotal, 150)
  assert.equal(pickup.total, 1150)
})

// 3. Status transitions
test('RFQ status transitions strictly enforced', () => {
  assert.equal(canTransitionRfqStatus('DRAFT', 'WAITING_SIGNATURE'), true)
  assert.equal(canTransitionRfqStatus('WAITING_SIGNATURE', 'OPEN'), true)
  assert.equal(canTransitionRfqStatus('WAITING_SIGNATURE', 'REJECTED'), true)
  assert.equal(canTransitionRfqStatus('OPEN', 'EVALUATING'), true)
  assert.equal(canTransitionRfqStatus('OPEN', 'NO_QUOTES'), true)
  assert.equal(canTransitionRfqStatus('NO_QUOTES', 'OPEN'), true)
  // Forbidden shortcuts
  assert.equal(canTransitionRfqStatus('DRAFT', 'OPEN'), false)
  assert.equal(canTransitionRfqStatus('CANCELLED', 'OPEN'), false)
  assert.equal(canTransitionRfqStatus('EVALUATING', 'DRAFT'), false)
})

test('Quotation status transitions strictly enforced', () => {
  assert.equal(canTransitionQuotationStatus('DRAFT', 'SUBMITTED'), true)
  assert.equal(canTransitionQuotationStatus('SUBMITTED', 'SUBMITTED'), true)
  assert.equal(canTransitionQuotationStatus('SUBMITTED', 'WITHDRAWN'), true)
  assert.equal(canTransitionQuotationStatus('WITHDRAWN', 'SUBMITTED'), false)
  assert.equal(canTransitionQuotationStatus('DRAFT', 'WITHDRAWN'), false)
})

// 4. Deadlines, licence expiry & numbering
test('Deadline & trade licence checks behave accurately', () => {
  const now = new Date('2026-06-01T12:00:00Z')
  assert.equal(isDeadlinePassed('2026-06-01T11:59:59Z', now), true)
  assert.equal(isDeadlinePassed('2026-06-01T12:00:00Z', now), true)
  assert.equal(isDeadlinePassed('2026-06-01T12:00:01Z', now), false)
  assert.equal(isLicenceExpired('2026-05-31T23:59:59Z', now), true)
  assert.equal(isLicenceExpired('2026-06-02T00:00:00Z', now), false)
  assert.equal(isLicenceExpiringSoon('2026-06-20T00:00:00Z', 30, now), true)
  assert.equal(isLicenceExpiringSoon('2026-08-01T00:00:00Z', 30, now), false)
  assert.equal(formatQuotationNumber('PI', 7), 'PI-0007')
  assert.equal(deliveryLabel('FREE'), 'Free delivery')
})

// 5. Validation schemas
test('Product validation rejects paid tier without fee and > 5 images', () => {
  const badPaid = productSchema.safeParse({
    name: 'Cement',
    categoryId: 'c1',
    unitId: 'u1',
    description: 'OPC 42.5',
    vatType: 'EXCLUDED',
    minOrderQty: 1,
    stock: 'IN_STOCK',
    leadTimeDays: 2,
    validUntil: '2026-12-31',
    priceTiers: [{ minQty: 1, unitPrice: 1200, deliveryType: 'PAID' }],
    images: [],
  })
  assert.equal(badPaid.success, false)

  const tooManyImages = productSchema.safeParse({
    name: 'Cement',
    categoryId: 'c1',
    unitId: 'u1',
    description: 'OPC 42.5',
    vatType: 'EXCLUDED',
    minOrderQty: 1,
    stock: 'IN_STOCK',
    leadTimeDays: 2,
    validUntil: '2026-12-31',
    priceTiers: [{ minQty: 1, unitPrice: 1200, deliveryType: 'FREE' }],
    images: ['/api/files/products/1.png', '/api/files/products/2.png', '/api/files/products/3.png', '/api/files/products/4.png', '/api/files/products/5.png', '/api/files/products/6.png'],
  })
  assert.equal(tooManyImages.success, false)
})

test('RFQ validation requires delivery location only when deliveryNeeded=true', () => {
  const missingLoc = rfqCreateSchema.safeParse({
    title: 'Office Paper Order',
    categoryId: 'c1',
    items: [{ description: 'A4 paper box', quantity: 5, unitId: 'u1' }],
    deadline: '2026-12-31T15:00:00+03:00',
    deliveryNeeded: true,
    deliveryLocation: '',
  })
  assert.equal(missingLoc.success, false)

  const pickupOk = rfqCreateSchema.safeParse({
    title: 'Office Paper Order',
    categoryId: 'c1',
    items: [{ description: 'A4 paper box', quantity: 5, unitId: 'u1' }],
    deadline: '2026-12-31T15:00:00+03:00',
    deliveryNeeded: false,
  })
  assert.equal(pickupOk.success, true)
})

test('Batch sign validation requires 6-digit PIN for SIGN and 10+ char reason for REJECT', () => {
  assert.equal(rfqSignBatchSchema.safeParse({ rfqIds: ['r1'], decision: 'SIGN', pin: '1234' }).success, false)
  assert.equal(rfqSignBatchSchema.safeParse({ rfqIds: ['r1'], decision: 'SIGN', pin: '123456' }).success, true)
  assert.equal(rfqSignBatchSchema.safeParse({ rfqIds: ['r1'], decision: 'REJECT', reason: 'too short' }).success, false)
  assert.equal(rfqSignBatchSchema.safeParse({ rfqIds: ['r1'], decision: 'REJECT', reason: 'Missing detailed quantities on line 2' }).success, true)
})

test('Quotation & VAT setting validations enforce strict bounds', () => {
  assert.equal(
    quotationSaveSchema.safeParse({
      rfqId: 'r1',
      items: [{ rfqItemId: 'i1', unitPrice: 100 }],
      vatType: 'EXCLUDED',
      leadTimeDays: 3,
      paymentTerm: 'AFTER_DELIVERY',
      validUntil: '2027-01-15',
      action: 'SUBMIT',
      pin: '12ab56',
    }).success,
    false
  )
  assert.equal(vatSettingSchema.safeParse({ vatRate: 15 }).success, true)
  assert.equal(vatSettingSchema.safeParse({ vatRate: -1 }).success, false)
  assert.equal(vatSettingSchema.safeParse({ vatRate: 90 }).success, false)
})

// 6. Static security & sealed-quote rule assertions on API routes
test('Sealed-quote guards exist across all Stage 2 buyer/admin endpoints', () => {
  const root = resolve(process.cwd())
  const rfqsList = readFileSync(resolve(root, 'src/app/api/rfqs/route.ts'), 'utf8')
  const rfqDetail = readFileSync(resolve(root, 'src/app/api/rfqs/[id]/route.ts'), 'utf8')
  const quotesList = readFileSync(resolve(root, 'src/app/api/quotations/route.ts'), 'utf8')
  const quotePdf = readFileSync(resolve(root, 'src/app/api/quotations/[id]/pdf/route.ts'), 'utf8')
  const signRoute = readFileSync(resolve(root, 'src/app/api/rfqs/sign/route.ts'), 'utf8')

  assert.match(rfqsList, /quoteCount:\s*closed\s*\?.*:\s*null/)
  assert.match(rfqDetail, /isDeadlinePassed\(rfq\.deadline,\s*now\)/)
  assert.match(rfqDetail, /quotesSealed:\s*!deadlinePassed/)
  assert.match(quotesList, /deadline:\s*\{\s*lte:\s*now\s*\}/)
  assert.match(quotePdf, /if \(!isSupplierOwner\) \{[\s\S]*?if \(!isDeadlinePassed\(q\.rfq\.deadline\)\)/)
  assert.match(quotesList, /Late submissions, edits, and withdrawals are refused/)
  assert.match(signRoute, /MAX_PIN_ATTEMPTS\s*=\s*5/)
  assert.match(signRoute, /LOCK_MINUTES\s*=\s*15/)
})

test('Notifications and activity logs never leak PINs or quotation prices', () => {
  const root = resolve(process.cwd())
  const quotesList = readFileSync(resolve(root, 'src/app/api/quotations/route.ts'), 'utf8')
  const signRoute = readFileSync(resolve(root, 'src/app/api/rfqs/sign/route.ts'), 'utf8')
  const notifBlocks = [...quotesList.matchAll(/logActivity\([\s\S]*?\}\)/g)].map((m) => m[0])
  for (const b of notifBlocks) {
    assert.doesNotMatch(b, /unitPrice|totals\.total|data\.pin/)
  }
  const signNotifs = [...signRoute.matchAll(/notifyCompany(?:Admins|Users)\([\s\S]*?\}\)/g)].map((m) => m[0])
  for (const b of signNotifs) {
    assert.doesNotMatch(b, /data\.pin|unitPrice/)
  }
})

test('Notification routing, RBAC, RFQ copy & PDF logo rules enforced', () => {
  const root = resolve(process.cwd())
  const cronRoute = readFileSync(resolve(root, 'src/app/api/cron/stage2-deadlines/route.ts'), 'utf8')
  const signRoute = readFileSync(resolve(root, 'src/app/api/rfqs/sign/route.ts'), 'utf8')
  const rfqCreate = readFileSync(resolve(root, 'src/app/api/rfqs/route.ts'), 'utf8')
  const rfqUpdate = readFileSync(resolve(root, 'src/app/api/rfqs/[id]/route.ts'), 'utf8')
  const rfqNewPage = readFileSync(resolve(root, 'src/app/rfqs/new/page.tsx'), 'utf8')
  const pdfLib = readFileSync(resolve(root, 'src/lib/pdf.ts'), 'utf8')
  const quotesRoute = readFileSync(resolve(root, 'src/app/api/quotations/route.ts'), 'utf8')

  assert.match(signRoute, /userIds:\s*\[rfq\.createdBy\]/)
  assert.doesNotMatch(signRoute, /roles:\s*\['COMPANY_ADMIN'\]/)
  assert.match(rfqCreate, /PURCHASER/)
  assert.match(rfqUpdate, /PURCHASER/)
  assert.match(quotesRoute, /user\.role === 'VIEWER'/)
  assert.match(rfqNewPage, /if \(r\.attachmentFile\) setAttachmentUrl\(r\.attachmentFile\)/)
  assert.match(rfqNewPage, /new Date\(r\.deadline\)\.getTime\(\) > Date\.now\(\)/)
  assert.match(pdfLib, /taf-mark\.png/)
  assert.match(pdfLib, /NotoSansEthiopic\.ttf/)
  assert.match(pdfLib, /Free delivery/)

  const stage2Storage = readFileSync(resolve(root, 'src/lib/stage2-storage.ts'), 'utf8')
  const nextConfig = readFileSync(resolve(root, 'next.config.ts'), 'utf8')
  const vercelJson = readFileSync(resolve(root, 'vercel.json'), 'utf8')
  const ghCron = readFileSync(resolve(root, '.github/workflows/stage2-deadlines.yml'), 'utf8')
  assert.match(stage2Storage, /export async function closeOverdueRfqs/)
  assert.match(stage2Storage, /deadline:\s*\{\s*lte:\s*now\s*\}/)
  assert.match(stage2Storage, /roles:\s*\['SELECTOR',\s*'SIGNER'\]/)
  assert.match(stage2Storage, /userIds:\s*\[rfq\.createdBy\]/)
  assert.match(cronRoute, /closeOverdueRfqs\(\)/)
  assert.match(cronRoute, /reminded24hSigners:\s*false/)
  // Keep vercel.json Hobby-compatible (daily backup) while GitHub Actions runs every 5 minutes
  assert.match(vercelJson, /0 6 \* \* \*/)
  assert.match(ghCron, /\*\/5 \* \* \* \*/)
  assert.match(ghCron, /\/api\/cron\/stage2-deadlines/)
  // Deadline closing must run in the scheduled cron job, never lazily on API reads/writes
  assert.doesNotMatch(rfqCreate, /closeOverdueRfqs/)
  assert.doesNotMatch(rfqUpdate, /closeOverdueRfqs/)
  assert.doesNotMatch(quotesRoute, /closeOverdueRfqs/)
  assert.match(nextConfig, /outputFileTracingIncludes/)

  // Rules 1-8 hardening checks
  const filesRoute = readFileSync(resolve(root, 'src/app/api/files/[...path]/route.ts'), 'utf8')
  const uploadRoute = readFileSync(resolve(root, 'src/app/api/upload/route.ts'), 'utf8')
  const quotePdfRoute = readFileSync(resolve(root, 'src/app/api/quotations/[id]/pdf/route.ts'), 'utf8')
  const paper3d = readFileSync(resolve(root, 'src/components/ui/taf-three-d-paper.tsx'), 'utf8')

  // Rule 1: strict tenant ownership on licences/documents and rfqs attachments
  assert.match(filesRoute, /tradeLicenceUrl:\s*\{\s*in:\s*candidateUrls\s*\}/)
  assert.match(filesRoute, /attachmentFile:\s*\{\s*in:\s*candidateUrls\s*\}/)
  // Rule 2 & 3: OPEN edit clears signatures/quotations/recipients & notifies; NO_QUOTES blocked
  assert.match(rfqUpdate, /tx\.quotation\.deleteMany\(\{\s*where:\s*\{\s*rfqId:\s*id\s*\}\s*\}\)/)
  assert.match(rfqUpdate, /tx\.rfqRecipient\.deleteMany\(\{\s*where:\s*\{\s*rfqId:\s*id\s*\}\s*\}\)/)
  assert.match(rfqUpdate, /'NO_QUOTES'/)
  // Rule 4: No PLATFORM_ADMIN bypass in signing
  assert.doesNotMatch(signRoute, /user\.role === 'PLATFORM_ADMIN'/)
  assert.doesNotMatch(signRoute, /user\.role !== 'PLATFORM_ADMIN'/)
  // Rule 5: Submitted cannot return to draft; withdrawn is final
  assert.match(quotesRoute, /existing\?\.status === 'WITHDRAWN'/)
  assert.match(quotesRoute, /data\.action === 'DRAFT' && existing\?\.status === 'SUBMITTED'/)
  // Rule 6: Quote PDF rejects DRAFT/WITHDRAWN (only allows submitted/post-award statuses) for buyer/admin
  assert.match(quotePdfRoute, /!buyerVisibleStatuses\.has\(q\.status\)/)
  assert.doesNotMatch(quotePdfRoute, /'DRAFT'/)
  assert.doesNotMatch(quotePdfRoute, /'WITHDRAWN'/)
  // Rule 7: Atomic CAS open on WAITING_SIGNATURE
  assert.match(signRoute, /tx\.rfq\.updateMany\(\{[\s\S]*?status:\s*'WAITING_SIGNATURE'/)
  // Remaining work: upload rate limit + lazy three.js import
  assert.match(uploadRoute, /checkUnauthUploadRateLimit/)
  assert.match(uploadRoute, /status:\s*429/)
  assert.match(paper3d, /import\('three'\)/)
  assert.doesNotMatch(paper3d, /^import \* as THREE from 'three'/m)
})

console.log(`\nAll ${passed} Stage 2 tests passed!`)
