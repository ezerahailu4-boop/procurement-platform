import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { verifyPin, isLocked } from '@/lib/auth'
import { logActivity, getClientIP, withAuth } from '@/lib/security'
import { rfqSignBatchSchema } from '@/lib/stage2-validations'
import { snapshotStoredImage, findEligibleSuppliers } from '@/lib/stage2-storage'
import { isDeadlinePassed } from '@/lib/stage2-rules'
import { notifyCompanyAdmins, notifyCompanyUsers } from '@/lib/notifications'

const MAX_PIN_ATTEMPTS = 5
const LOCK_MINUTES = 15

// POST /api/rfqs/sign — Secure batch SIGN or REJECT for one or more waiting RFQs with ONE PIN entry.
// - Wrong PIN signs NONE and increments pinFailedAttempts (5 wrong -> 15 min lock).
// - Per-RFQ validation ensures one failing RFQ does NOT block valid RFQs in the batch.
// - Last required signature opens the RFQ and invites all active suppliers in its category.
export async function POST(req: NextRequest): Promise<NextResponse> {
  return withAuth(req, async (sessionUser, req) => {
    try {
      const body = await req.json()
      const data = rfqSignBatchSchema.parse(body)
      const ipAddress = getClientIP(req)

      const user = await prisma.user.findUnique({
        where: { id: sessionUser.id },
        include: { company: true },
      })

      if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

      // Rule 4: Only the buyer company's own signers can sign/reject its RFQ (no PLATFORM_ADMIN bypass)
      const isSigner =
        user.role === 'SIGNER' ||
        user.role === 'COMPANY_ADMIN' ||
        sessionUser.permissions.includes('SIGNER')

      if (!isSigner) {
        return NextResponse.json({ error: 'Only authorized signers can sign or reject RFQs.' }, { status: 403 })
      }

      if (data.decision === 'SIGN') {
        if (isLocked(user.pinLockedUntil)) {
          return NextResponse.json(
            { error: 'Signing is locked for 15 minutes due to 5 wrong PIN attempts.' },
            { status: 423 }
          )
        }
        if (!user.pinHash) {
          return NextResponse.json(
            { error: 'No signing PIN is set on your account. Set one in Settings first.' },
            { status: 400 }
          )
        }
        const okPin = await verifyPin(data.pin || '', user.pinHash)
        if (!okPin) {
          const nextAttempts = user.pinFailedAttempts + 1
          const lockedUntil =
            nextAttempts >= MAX_PIN_ATTEMPTS
              ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000)
              : null
          await prisma.user.update({
            where: { id: user.id },
            data: { pinFailedAttempts: nextAttempts, pinLockedUntil: lockedUntil },
          })
          await logActivity({
            companyId: user.companyId,
            userId: user.id,
            action: 'RFQ_SIGN_WRONG_PIN',
            entity: 'User',
            entityId: user.id,
            channel: 'WEBSITE',
            ipAddress,
          })
          return NextResponse.json(
            {
              error: lockedUntil
                ? '5 wrong PINs entered. Signing is locked for 15 minutes. No RFQs were signed.'
                : `Incorrect PIN. No RFQs were signed. ${MAX_PIN_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
            },
            { status: lockedUntil ? 423 : 401 }
          )
        }
        // Reset failed PIN attempts on valid PIN
        if (user.pinFailedAttempts > 0 || user.pinLockedUntil) {
          await prisma.user.update({
            where: { id: user.id },
            data: { pinFailedAttempts: 0, pinLockedUntil: null },
          })
        }
      }

      // Snapshot signature & stamp images once per batch
      const sigSnapshot =
        data.decision === 'SIGN' ? await snapshotStoredImage(user.signatureImageUrl, 'signatures') : null
      const stampSnapshot =
        data.decision === 'SIGN' ? await snapshotStoredImage(user.company.stampImageUrl, 'stamps') : null

      const results: { rfqId: string; number?: string; ok: boolean; status?: string; error?: string }[] = []

      for (const rfqId of data.rfqIds) {
        try {
          const rfq = await prisma.rfq.findUnique({
            where: { id: rfqId },
            include: { signatures: true },
          })
          if (!rfq) {
            results.push({ rfqId, ok: false, error: 'RFQ not found.' })
            continue
          }
          if (rfq.companyId !== user.companyId) {
            results.push({ rfqId, number: rfq.number, ok: false, error: 'Only the buyer company signers can sign this RFQ.' })
            continue
          }
          if (rfq.status !== 'WAITING_SIGNATURE') {
            results.push({ rfqId, number: rfq.number, ok: false, error: `RFQ is ${rfq.status}, not waiting for signature.` })
            continue
          }
          if (isDeadlinePassed(rfq.deadline)) {
            results.push({ rfqId, number: rfq.number, ok: false, error: 'Deadline has already passed.' })
            continue
          }
          const expectedTs = data.expectedUpdatedAt?.[rfqId]
          if (expectedTs && new Date(expectedTs).getTime() !== rfq.updatedAt.getTime()) {
            results.push({ rfqId, number: rfq.number, ok: false, error: 'RFQ was edited after you selected it. Please review again.' })
            continue
          }

          if (data.decision === 'REJECT') {
            await prisma.$transaction(async (tx) => {
              await tx.rfqSignature.create({
                data: {
                  rfqId: rfq.id,
                  userId: user.id,
                  decision: 'REJECTED',
                  reason: data.reason?.trim() || null,
                },
              })
              await tx.rfq.update({
                where: { id: rfq.id },
                data: { status: 'REJECTED', rejectionReason: data.reason?.trim() || null },
              })
            })

            await logActivity({
              companyId: rfq.companyId,
              userId: user.id,
              action: 'RFQ_REJECTED',
              entity: 'Rfq',
              entityId: rfq.id,
              newValue: data.reason?.trim() || '',
              channel: 'WEBSITE',
              ipAddress,
            })

            // Rule 8: RFQ rejection notifies ONLY the purchaser (createdBy)
            await notifyCompanyUsers({
              companyId: rfq.companyId,
              roles: [],
              userIds: [rfq.createdBy],
              type: 'SYSTEM',
              title: 'RFQ Rejected by Signer',
              message: `${rfq.number} (${rfq.title}) was rejected. Reason: ${data.reason?.trim()}`,
            })

            results.push({ rfqId, number: rfq.number, ok: true, status: 'REJECTED' })
            continue
          }

          // SIGN
          if (rfq.signatures.some((s) => s.userId === user.id && s.decision === 'SIGNED')) {
            results.push({ rfqId, number: rfq.number, ok: false, error: 'You already signed this RFQ.' })
            continue
          }

          // Rule 7: Atomic signature record + compare-and-swap open so last signature opens EXACTLY ONCE
          const eligibleSuppliers = await findEligibleSuppliers(rfq.categoryId)
          const txResult = await prisma.$transaction(async (tx) => {
            await tx.rfqSignature.create({
              data: {
                rfqId: rfq.id,
                userId: user.id,
                decision: 'SIGNED',
                signatureFile: sigSnapshot,
                stampFile: stampSnapshot,
              },
            })
            const signedCount = await tx.rfqSignature.count({
              where: { rfqId: rfq.id, decision: 'SIGNED' },
            })
            let openedNow = false
            if (signedCount >= rfq.signaturesNeeded) {
              const cas = await tx.rfq.updateMany({
                where: { id: rfq.id, status: 'WAITING_SIGNATURE' },
                data: { status: 'OPEN' },
              })
              if (cas.count === 1) {
                openedNow = true
                for (const sup of eligibleSuppliers) {
                  await tx.rfqRecipient.upsert({
                    where: {
                      rfqId_supplierId_round: {
                        rfqId: rfq.id,
                        supplierId: sup.id,
                        round: rfq.round,
                      },
                    },
                    create: {
                      rfqId: rfq.id,
                      supplierId: sup.id,
                      round: rfq.round,
                      notifiedAt: new Date(),
                    },
                    update: { notifiedAt: new Date() },
                  })
                }
              }
            }
            return { signedCount, openedNow }
          })

          const finalStatus = txResult.openedNow || txResult.signedCount >= rfq.signaturesNeeded
            ? 'OPEN'
            : 'WAITING_SIGNATURE'

          if (txResult.openedNow) {
            await notifyCompanyUsers({
              companyId: rfq.companyId,
              roles: ['COMPANY_ADMIN', 'SELECTOR'],
              userIds: [rfq.createdBy],
              type: 'SYSTEM',
              title: 'RFQ Signed & Opened',
              message: `${rfq.number} (${rfq.title}) received all required signatures and is now open to ${eligibleSuppliers.length} invited supplier(s).`,
            })
            for (const sup of eligibleSuppliers) {
              await notifyCompanyAdmins({
                companyId: sup.id,
                type: 'SYSTEM',
                title: 'New RFQ Open for Quotation',
                message: `${rfq.number} (${rfq.title}) is open for sealed quotation until ${rfq.deadline.toISOString().slice(0, 16).replace('T', ' ')} UTC.`,
              })
            }
          } else if (txResult.signedCount < rfq.signaturesNeeded) {
            await notifyCompanyUsers({
              companyId: rfq.companyId,
              roles: [],
              userIds: [rfq.createdBy],
              type: 'SYSTEM',
              title: 'RFQ Partially Signed',
              message: `${rfq.number} (${rfq.title}) now has ${txResult.signedCount}/${rfq.signaturesNeeded} required signature(s).`,
            })
          }

          const signedCount = txResult.signedCount

          await logActivity({
            companyId: rfq.companyId,
            userId: user.id,
            action: finalStatus === 'OPEN' ? 'RFQ_OPENED' : 'RFQ_SIGNED',
            entity: 'Rfq',
            entityId: rfq.id,
            newValue: `${signedCount}/${rfq.signaturesNeeded} signed -> ${finalStatus}`,
            channel: 'WEBSITE',
            ipAddress,
          })

          results.push({ rfqId, number: rfq.number, ok: true, status: finalStatus })
        } catch (err) {
          console.error(`Batch sign error for RFQ ${rfqId}:`, err)
          results.push({ rfqId, ok: false, error: 'Unexpected error while signing.' })
        }
      }

      const succeeded = results.filter((r) => r.ok).length
      const failed = results.filter((r) => !r.ok).length

      return NextResponse.json({
        message: `${succeeded} ${data.decision === 'SIGN' ? 'signed' : 'rejected'}${failed ? `, ${failed} failed` : ''}.`,
        results,
      })
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message || 'Validation error' }, { status: 400 })
      }
      console.error('Batch sign error:', error)
      return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 })
    }
  })
}
