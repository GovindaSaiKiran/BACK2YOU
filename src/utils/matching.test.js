import { describe, expect, it } from 'vitest'
import {
  scoreCandidateMatch,
  scoreLocationMatch,
  tokenize,
} from './matching'

describe('tokenize', () => {
  it('lowercases, deduplicates, and filters short words and stop words', () => {
    const tokens = tokenize('The Black Leather Wallet was lost near the Science Library!')
    expect(tokens).toEqual(['black', 'leather', 'wallet', 'science', 'library'])
  })
})

describe('scoreLocationMatch', () => {
  it('scores exact, partial, nearby, and non-matching locations', () => {
    expect(scoreLocationMatch('Science Library', '', 'science library', '')).toMatchObject({
      score: 30,
      matchType: 'exact',
    })
    expect(
      scoreLocationMatch('Science Library', '', 'Science Library North Wing', ''),
    ).toMatchObject({
      score: 22,
      matchType: 'partial',
    })
    expect(
      scoreLocationMatch('Student Union', 'Starbucks counter', 'Cafeteria', 'near Starbucks'),
    ).toMatchObject({
      score: 10,
      matchType: 'nearby',
    })
    expect(
      scoreLocationMatch('Gymnasium', '', 'Engineering Hall', ''),
    ).toMatchObject({
      score: 0,
      matchType: 'none',
    })
  })
})

describe('scoreCandidateMatch', () => {
  const now = Date.UTC(2026, 11, 9, 12, 0, 0)

  const baseLost = {
    id: 'lost-1',
    status: 'lost',
    category: 'Wallets',
    title: 'Black Leather Wallet',
    description: 'Bifold wallet with silver zipper lost near entrance.',
    location: 'Science Library',
    locationDetail: 'Second floor',
    reportedAtMs: now,
  }

  it('rejects same-status, resolved, or identical items', () => {
    expect(
      scoreCandidateMatch(baseLost, { ...baseLost, id: 'lost-2' }),
    ).toBeNull()
    expect(
      scoreCandidateMatch(baseLost, { ...baseLost, id: 'res-1', status: 'resolved' }),
    ).toBeNull()
    expect(scoreCandidateMatch(baseLost, baseLost)).toBeNull()
  })

  it('scores strong same-category, location, keyword, and 24h proximity match', () => {
    const found = {
      id: 'found-1',
      status: 'found',
      category: 'Wallets',
      title: 'Found Black Leather Wallet',
      description: 'Has silver zipper, turned in at desk.',
      location: 'Science Library',
      reportedAtMs: now - 4 * 60 * 60 * 1000, // 4h earlier
    }

    const result = scoreCandidateMatch(baseLost, found)
    expect(result).not.toBeNull()
    expect(result.sameCategory).toBe(true)
    expect(result.locationMatch).toBe('exact')
    expect(result.sharedKeywords).toEqual(
      expect.arrayContaining(['black', 'leather', 'wallet', 'silver', 'zipper']),
    )
    // 40 (category) + 30 (exact loc) + 40 (4+ keywords capped) + 20 (<=24h) = 130
    expect(result.score).toBe(130)
  })

  it('requires strong signal for cross-category matches and rejects weak ones', () => {
    const weakCross = {
      id: 'found-2',
      status: 'found',
      category: 'Electronics',
      title: 'Blue Charger',
      description: 'USB-C cable.',
      location: 'Science Library',
      reportedAtMs: now,
    }
    expect(scoreCandidateMatch(baseLost, weakCross)).toBeNull()

    const strongCross = {
      id: 'found-3',
      status: 'found',
      category: 'Accessories',
      title: 'Black Leather Case',
      description: 'With silver zipper.',
      location: 'Engineering Hall',
      reportedAtMs: now,
    }
    const res = scoreCandidateMatch(baseLost, strongCross)
    expect(res).not.toBeNull()
    expect(res.sameCategory).toBe(false)
    expect(res.sharedKeywords.length).toBeGreaterThanOrEqual(2)
    expect(['Strong signal', 'Moderate signal', 'Possible overlap']).toContain(
      res.signalStrength,
    )
  })

  it('incorporates stored aiAttributes into keyword matching and signal strength', () => {
    const lostWithAi = {
      ...baseLost,
      title: 'Missing item',
      description: 'Lost near library desk.',
      aiAttributes: {
        primary_colors: ['Matte Black'],
        visible_attributes: ['Engraved compass emblem', 'Brass zipper'],
        structured_description: 'Matte black bifold leather sleeve.',
      },
    }
    const foundWithAi = {
      id: 'found-ai-1',
      status: 'found',
      category: 'Wallets',
      title: 'Found item at library',
      description: 'Has engraved compass emblem and brass zipper.',
      location: 'Science Library',
      reportedAtMs: now,
    }

    const res = scoreCandidateMatch(lostWithAi, foundWithAi)
    expect(res).not.toBeNull()
    expect(res.sharedKeywords).toEqual(
      expect.arrayContaining(['engraved', 'compass', 'emblem', 'brass', 'zipper']),
    )
    expect(res.signalStrength).toBe('Strong signal')
  })
})
