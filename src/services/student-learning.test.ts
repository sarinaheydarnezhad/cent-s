import { afterEach, describe, expect, it, vi } from 'vitest'
import { cent, type Curriculum, type Library, type MasteryReport } from './cent'
import { loadPurchasedCurriculum, loadPurchasedMastery, purchasedCurriculum } from './student-learning'

const now = Date.parse('2026-12-04T12:00:00Z')
const grant = { startsAt: '2026-01-01T00:00:00Z', expiresAt: null, revokedAt: null }
const codes = ['math', 'physics', 'logic']
const curriculum: Curriculum = {
  courses: codes.map(code => ({ code, title: code, trainingId: `${code}-training` })),
  chapters: codes.map(code => ({ id: `${code}-chapter`, courseCode: code, title: code })),
  topics: codes.map(code => ({ id: `${code}-topic`, chapterId: `${code}-chapter`, courseCode: code, title: code, questionCount: 3 })),
  documents: codes.map(code => ({ id: `${code}-doc`, trainingId: `${code}-training`, courseCode: code, title: code, pageCount: 1, sortOrder: 0 })),
}
const library: Library = {
  trainings: [], documents: [], notes: [], progress: [], entitlements: [], subjectAccess: [],
  hasSubscription: false, readableTrainingIds: [],
}

afterEach(() => vi.restoreAllMocks())

describe('purchased student studies', () => {
  it('keeps only purchased courses and their chapters, topics and documents', () => {
    const result = purchasedCurriculum(curriculum, { ...library, subjectAccess: [{ ...grant, subjectId: 'math' }] }, now)
    expect(result.courses.map(course => course.code)).toEqual(['math'])
    expect(result.chapters.map(chapter => chapter.id)).toEqual(['math-chapter'])
    expect(result.topics.map(topic => topic.id)).toEqual(['math-topic'])
    expect(result.documents.map(document => document.id)).toEqual(['math-doc'])
  })

  it('supports legacy training purchases and package grants for multiple subjects', () => {
    const result = purchasedCurriculum(curriculum, { ...library,
      entitlements: [{ ...grant, id: 'legacy', kind: 'TRAINING', trainingId: 'logic-training' }],
      subjectAccess: ['math', 'physics'].map(subjectId => ({ ...grant, subjectId })),
    }, now)
    expect(result.courses).toEqual(curriculum.courses)
  })

  it.each([
    { expiresAt: '2026-12-04T12:00:00Z' },
    { revokedAt: '2026-12-01T00:00:00Z' },
    { startsAt: '2027-01-01T00:00:00Z' },
  ])('excludes inactive subject and training purchases: %j', interval => {
    expect(purchasedCurriculum(curriculum, { ...library,
      subjectAccess: [{ ...grant, ...interval, subjectId: 'math' }],
      entitlements: [{ ...grant, ...interval, id: 'legacy', kind: 'TRAINING', trainingId: 'physics-training' }],
    }, now).courses).toEqual([])
  })

  it('does not infer purchases from catalog entries or readable resources', () => {
    expect(purchasedCurriculum(curriculum, { ...library,
      readableTrainingIds: ['math-training'], hasSubscription: true,
      entitlements: [{ ...grant, id: 'subscription', kind: 'SUBSCRIPTION', trainingId: null }],
    }, now).courses).toEqual([])
  })

  it('filters mastery even when unpurchased studies have assessment history', async () => {
    const report: MasteryReport = { courses: codes.map(code => ({ code, title: code, totalTopics: 1, assessedTopics: 1,
      coveragePercentage: 100, confirmedProgressPercentage: 100, assessedAccuracyPercentage: 100, topics: [] })) }
    vi.spyOn(cent, 'curriculum').mockResolvedValue(curriculum)
    vi.spyOn(cent, 'library').mockResolvedValue({ ...library, subjectAccess: [{ ...grant, subjectId: 'math' }] })
    vi.spyOn(cent, 'mastery').mockResolvedValue(report)
    expect((await loadPurchasedMastery()).courses.map(course => course.code)).toEqual(['math'])
  })

  it('fails closed when purchase records cannot be loaded', async () => {
    vi.spyOn(cent, 'curriculum').mockResolvedValue(curriculum)
    vi.spyOn(cent, 'library').mockRejectedValue(new Error('Library unavailable'))
    vi.spyOn(cent, 'mastery').mockResolvedValue({ courses: [] })
    await expect(loadPurchasedCurriculum()).rejects.toThrow('Library unavailable')
    await expect(loadPurchasedMastery()).rejects.toThrow('Library unavailable')
  })
})
