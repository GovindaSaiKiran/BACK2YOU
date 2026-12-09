import { describe, expect, it, vi, beforeEach } from 'vitest'
import {
  MAX_ACTIVE_CLAIMS_PER_USER,
  MAX_REJECTED_CLAIM_ATTEMPTS,
  REJECTED_CLAIM_COOLDOWN_MS,
  submitClaim,
  flagSuspiciousClaim,
} from './claimService'
import * as firestore from 'firebase/firestore'

vi.mock('../lib/firebase', () => ({
  db: { _mock: true },
  ensureFirestoreReady: vi.fn(),
  auth: { currentUser: { uid: 'claimant-1', displayName: 'Alice' } },
  isFirebaseConfigured: true,
}))

vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(),
  collection: vi.fn((_db, name) => ({ _col: name })),
  doc: vi.fn((_db, col, id) => ({ _col: col, id })),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  limit: vi.fn((n) => ({ _limit: n })),
  orderBy: vi.fn(),
  query: vi.fn((col) => col),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
  updateDoc: vi.fn(),
  where: vi.fn(),
}))

function makeSnapshot(records) {
  return {
    docs: records.map((rec, idx) => ({
      id: rec.id || `doc-${idx}`,
      data: () => rec,
    })),
  }
}

describe('claimService attempt limits, cooldowns, and fraud flagging', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('enforces cooldown when a recent rejection happened within REJECTED_CLAIM_COOLDOWN_MS', async () => {
    const recentIso = new Date(Date.now() - 2 * 60 * 1000).toISOString()
    firestore.getDocs
      .mockResolvedValueOnce(
        makeSnapshot([{ id: 'c1', itemId: 'item-1', status: 'rejected', updatedAt: recentIso }]),
      )
      .mockResolvedValueOnce(makeSnapshot([]))

    await expect(
      submitClaim({
        item: { id: 'item-1', title: 'Wallet', status: 'found', reporterUid: 'finder-1' },
        claimantUid: 'claimant-1',
        claimantName: 'Alice',
        verificationResponse: 'Has initials AR inside the flap.',
      }),
    ).rejects.toThrow(/Please wait \d+ minute/i)
  })

  it('blocks claims once MAX_REJECTED_CLAIM_ATTEMPTS is reached for the item', async () => {
    firestore.getDocs
      .mockResolvedValueOnce(
        makeSnapshot(
          Array.from({ length: MAX_REJECTED_CLAIM_ATTEMPTS }, (_, i) => ({
            id: `rej-${i}`,
            itemId: 'item-1',
            status: 'rejected',
            updatedAt: '2026-12-08T10:00:00Z',
          })),
        ),
      )
      .mockResolvedValueOnce(makeSnapshot([]))

    await expect(
      submitClaim({
        item: { id: 'item-1', title: 'Wallet', status: 'found', reporterUid: 'finder-1' },
        claimantUid: 'claimant-1',
        claimantName: 'Alice',
        verificationResponse: 'Has initials AR inside the flap.',
      }),
    ).rejects.toThrow(/Maximum verification attempts reached/i)
  })

  it('enforces MAX_ACTIVE_CLAIMS_PER_USER simultaneous pending claims', async () => {
    firestore.getDocs
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(
        makeSnapshot(
          Array.from({ length: MAX_ACTIVE_CLAIMS_PER_USER }, (_, i) => ({
            id: `pend-${i}`,
            itemId: `other-${i}`,
            status: 'pending',
          })),
        ),
      )

    await expect(
      submitClaim({
        item: { id: 'item-1', title: 'Wallet', status: 'found', reporterUid: 'finder-1' },
        claimantUid: 'claimant-1',
        claimantName: 'Alice',
        verificationResponse: 'Has initials AR inside the flap.',
      }),
    ).rejects.toThrow(/simultaneous pending claims/i)
  })

  it('allows retry after cooldown expires and records incremented attemptNumber', async () => {
    const expiredCooldownIso = new Date(
      Date.now() - (REJECTED_CLAIM_COOLDOWN_MS + 60_000),
    ).toISOString()

    firestore.getDocs
      .mockResolvedValueOnce(
        makeSnapshot([
          { id: 'c1', itemId: 'item-1', status: 'rejected', updatedAt: expiredCooldownIso },
        ]),
      )
      .mockResolvedValueOnce(makeSnapshot([]))

    firestore.addDoc
      .mockResolvedValueOnce({ id: 'claim-2' })
      .mockResolvedValueOnce({ id: 'conv-2' })
      .mockResolvedValueOnce({ id: 'msg-2' })
      .mockResolvedValueOnce({ id: 'notif-2' })
    firestore.updateDoc.mockResolvedValue(undefined)

    const res = await submitClaim({
      item: { id: 'item-1', title: 'Wallet', status: 'found', reporterUid: 'finder-1' },
      claimantUid: 'claimant-1',
      claimantName: 'Alice',
      verificationResponse: 'Has initials AR inside the leather fold.',
    })

    expect(res.claimId).toBe('claim-2')
    expect(firestore.addDoc).toHaveBeenCalledWith(
      { _col: 'claims' },
      expect.objectContaining({
        attemptNumber: 2,
        flaggedForReview: false,
        status: 'pending',
      }),
    )
  })

  it('validates reason length and updates Firestore when flagging suspicious claims', async () => {
    await expect(flagSuspiciousClaim('claim-1', 'bad')).rejects.toThrow(/provide a brief reason/i)

    firestore.updateDoc.mockResolvedValueOnce(undefined)
    await flagSuspiciousClaim('claim-1', 'Claimant asked to bypass verification.')

    expect(firestore.updateDoc).toHaveBeenCalledWith(
      { _col: 'claims', id: 'claim-1' },
      expect.objectContaining({
        flaggedForReview: true,
        flagReason: 'Claimant asked to bypass verification.',
        status: 'rejected',
        recoveryStep: 2,
        updatedAt: 'SERVER_TS',
      }),
    )
  })
})
