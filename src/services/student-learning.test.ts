import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, cent, type Curriculum, type Library, type MasteryReport } from './cent'
import { chapterPracticeReport, courseReadingProgress, loadPurchasedCurriculum, loadPurchasedMastery, loadPurchasedPractice, purchasedCurriculum } from './student-learning'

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

describe('course reading progress', () => {
  it('uses the furthest saved page per readable lesson and caps it at the current page count', () => {
    const lesson = { ...curriculum.documents[0], pageCount: 20 }
    const progress = (documentId: string, lastPage: number, furthestPage: number, updatedAt = '2026-12-01') =>
      ({ documentId, lastPage, furthestPage, updatedAt })
    const report = courseReadingProgress(curriculum, { ...library,
      subjectAccess: [{ ...grant, subjectId: 'math' }, { ...grant, subjectId: 'physics' }],
      readableTrainingIds: ['math-training', 'physics-training', 'logic-training'],
      readableDocumentIds: [lesson.id, 'shortened', 'unstarted', 'draft', 'logic-doc'],
      documents: [lesson, { ...lesson, id: 'shortened', pageCount: 10 }, { ...lesson, id: 'unstarted', pageCount: 10 },
        { ...lesson, id: 'locked', pageCount: 100 }, { ...lesson, id: 'draft', published: false }, curriculum.documents[2]],
      progress: [progress(lesson.id, 3, 10), progress('shortened', 15, 15, '2026-12-02'), progress('locked', 50, 50)],
    }, now)
    expect(report).toMatchObject([
      { code: 'math', pagesReached: 20, totalPages: 40, progressPercentage: 50, resumeDocumentId: 'shortened' },
      { code: 'physics', pagesReached: 0, totalPages: 0, progressPercentage: 0 },
    ])
  })

  it('supports libraries without document-level access data and reserves 100% for the end of the last resource', () => {
    const document = { ...curriculum.documents[0], pageCount: 300 }
    const report = courseReadingProgress(curriculum, { ...library,
      entitlements: [{ ...grant, id: 'legacy', kind: 'TRAINING', trainingId: 'math-training' }],
      readableTrainingIds: ['math-training'], documents: [document],
      progress: [{ documentId: document.id, lastPage: 299, furthestPage: 299, updatedAt: '2026-12-01' }],
    }, now)
    expect(report).toMatchObject([{ code: 'math', pagesReached: 299, totalPages: 300, progressPercentage: 99 }])
  })
})

describe('purchased student studies', () => {
  it('keeps canonical practice chapters without a study document and counts direct chapter questions', () => {
    const data: Curriculum = { ...curriculum,
      chapters: [...curriculum.chapters,
        { id: 'canonical', courseCode: 'math', title: 'اعداد و عبارت‌های جبری', sourceId: 'practice-source', practiceOnly: true, questionCount: 68 }],
    }
    const purchased = purchasedCurriculum(data, { ...library, subjectAccess: [{ ...grant, subjectId: 'math' }] }, now)
    const report = chapterPracticeReport(purchased, ['canonical'])
    expect(report[0].chapters.map(c => c.id)).toEqual(['canonical'])
    expect(report[0].chapters[0].questionCount).toBe(68)
    expect(report[0].chapters[0].title).toBe('فصل ۱: اعداد و عبارت‌های جبری')
    expect(report[0].totalChapters).toBe(1)
    expect(report[0].progressPercentage).toBe(100)
  })
  it('connects each purchased course to its published uploaded lessons even without source IDs', () => {
    const uploaded = { ...curriculum, documents: [
      { ...curriculum.documents[0], id: 'later', sourceId: null, title: 'Published later lesson', sortOrder: 2 },
      { ...curriculum.documents[0], id: 'first', sourceId: null, title: 'Published first lesson', sortOrder: 1 },
      { ...curriculum.documents[0], id: 'draft', title: 'Draft lesson', published: false },
      curriculum.documents[1],
    ] }
    const purchased = purchasedCurriculum(uploaded, { ...library, subjectAccess: [{ ...grant, subjectId: 'math' }] }, now)
    expect(purchased.documents.map(document => document.id)).toEqual(['later', 'first'])
    const courses = chapterPracticeReport(purchased, [])
    expect(courses).toHaveLength(1)
    expect(courses[0].documents.map(document => document.id)).toEqual(['first', 'later'])
    expect(courses[0].documents.map(document => document.title)).toEqual(['Published first lesson', 'Published later lesson'])
  })

  function mockPurchasedCourse() {
    vi.spyOn(cent, 'curriculum').mockResolvedValue(curriculum)
    vi.spyOn(cent, 'library').mockResolvedValue({ ...library, subjectAccess: [{ ...grant, subjectId: 'math' }] })
  }

  it('uses the chapter endpoint without requesting legacy history when available', async () => {
    mockPurchasedCourse()
    vi.spyOn(cent, 'chapterPractice').mockResolvedValue({ chapterIds: ['math-chapter'] })
    const history = vi.spyOn(cent, 'attempts')
    expect((await loadPurchasedPractice()).courses[0].progressPercentage).toBe(100)
    expect(history).not.toHaveBeenCalled()
  })

  it('loads purchased chapters using answered practice history when the deployed route is missing', async () => {
    mockPurchasedCourse()
    vi.spyOn(cent, 'chapterPractice').mockRejectedValue(new ApiError('Not found', 404))
    vi.spyOn(cent, 'attempts').mockResolvedValue([
      { id: 'answered', kind: 'practice', createdAt: '', resultJson: JSON.stringify({ byTopic: {
        'math: math': { correct: 0, incorrect: 1 }, 'physics: physics': { correct: 1, incorrect: 0 },
      } }) },
      { id: 'invalid', kind: 'practice', createdAt: '', resultJson: 'invalid' },
    ])
    const report = await loadPurchasedPractice()
    expect(report.courses).toHaveLength(1)
    expect(report.courses[0].chapters[0].practiced).toBe(true)
    expect(report.courses[0].progressPercentage).toBe(100)
  })

  it('does not count assessments, blank practices, or ambiguous legacy topic titles', async () => {
    mockPurchasedCourse()
    vi.spyOn(cent, 'chapterPractice').mockRejectedValue(new ApiError('Not found', 404))
    const resultJson = JSON.stringify({ byTopic: { 'math: math': { correct: 1, incorrect: 0 } } })
    const history = vi.spyOn(cent, 'attempts').mockResolvedValue([
      { id: 'diagnostic', kind: 'diagnostic', createdAt: '', resultJson },
      { id: 'blank', kind: 'practice', createdAt: '', resultJson: JSON.stringify({ byTopic: { 'math: math': { correct: 0, incorrect: 0, unanswered: 5 } } }) },
    ])
    expect((await loadPurchasedPractice()).courses[0].progressPercentage).toBe(0)
    vi.mocked(cent.curriculum).mockResolvedValue({ ...curriculum, topics: [...curriculum.topics,
      { ...curriculum.topics[0], id: 'duplicate', chapterId: 'another-chapter' }],
      chapters: [...curriculum.chapters, { id: 'another-chapter', courseCode: 'math', title: 'Another' }],
    })
    history.mockResolvedValue([{ id: 'ambiguous', kind: 'practice', createdAt: '', resultJson }])
    expect((await loadPurchasedPractice()).courses[0].progressPercentage).toBe(0)
  })

  it.each([401, 403, 500, 503])('preserves service errors instead of showing invented progress (%i)', async status => {
    mockPurchasedCourse()
    vi.spyOn(cent, 'chapterPractice').mockRejectedValue(new ApiError('Service error', status))
    const history = vi.spyOn(cent, 'attempts')
    await expect(loadPurchasedPractice()).rejects.toMatchObject({ status })
    expect(history).not.toHaveBeenCalled()
  })

  it('preserves history errors when using the compatibility path', async () => {
    mockPurchasedCourse()
    vi.spyOn(cent, 'chapterPractice').mockRejectedValue(new ApiError('Not found', 404))
    vi.spyOn(cent, 'attempts').mockRejectedValue(new ApiError('History unavailable', 500))
    await expect(loadPurchasedPractice()).rejects.toThrow('History unavailable')
  })

  it('uses only chapters belonging to the published course sources', () => {
    const scoped = { ...curriculum,
      chapters: [...curriculum.chapters.map(chapter => ({ ...chapter, sourceId: `${chapter.courseCode}-source` })),
        { id: 'unrelated', courseCode: 'math', sourceId: 'old-source', title: 'Old lesson' }],
      documents: curriculum.documents.map(document => ({ ...document, sourceId: `${document.courseCode}-source` })),
    }
    expect(purchasedCurriculum(scoped, { ...library, subjectAccess: [{ ...grant, subjectId: 'math' }] }, now).chapters.map(c => c.id))
      .toEqual(['math-chapter'])
  })

  it('counts completed chapters once and uses all course chapters as the denominator', () => {
    const scoped = { ...curriculum, chapters: [...curriculum.chapters, { id: 'math-second', courseCode: 'math', title: 'Second' }] }
    const math = chapterPracticeReport(scoped, ['math-chapter', 'math-chapter', 'unknown'])[0]
    expect(math.practicedChapters).toBe(1)
    expect(math.progressPercentage).toBe(50)
    expect(math.chapters.map(chapter => chapter.practiced)).toEqual([true, false])
    expect(chapterPracticeReport(scoped, ['math-chapter', 'math-second'])[0].progressPercentage).toBe(100)
    expect(chapterPracticeReport({ ...scoped, chapters: [] }, [])[0].progressPercentage).toBe(0)
  })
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
