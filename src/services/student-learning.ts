import { chapterTitle, practiceChapters } from './practice-scope'
import { ApiError, cent, type Curriculum, type Library, type MasteryReport } from './cent'

function purchasedCourses(curriculum: Curriculum, library: Library, now: number) {
  const active = (grant: { startsAt: string; expiresAt: string | null; revokedAt: string | null }) =>
    !grant.revokedAt && Date.parse(grant.startsAt) <= now &&
    (grant.expiresAt === null || Date.parse(grant.expiresAt) > now)
  return curriculum.courses.filter(course =>
    library.subjectAccess?.some(grant => grant.subjectId === course.code && active(grant)) ||
    library.entitlements.some(grant => grant.kind === 'TRAINING' && grant.trainingId === course.trainingId && active(grant)))
}

export function purchasedCurriculum(curriculum: Curriculum, library: Library, now = Date.now()): Curriculum {
  const courses = purchasedCourses(curriculum, library, now)
  const codes = new Set(courses.map(course => course.code))
  const trainingIds = new Set(courses.map(course => course.trainingId))
  const documents = curriculum.documents.filter(document => document.published !== false && (document.courseCode
    ? codes.has(document.courseCode) : trainingIds.has(document.trainingId)))
  const sources = new Set(documents.map(document => document.sourceId).filter(Boolean))
  const chapters = curriculum.chapters.filter(chapter => codes.has(chapter.courseCode) &&
    (chapter.practiceOnly || !chapter.sourceId || sources.has(chapter.sourceId)))
  const chapterIds = new Set(chapters.map(chapter => chapter.id))
  return {
    ...curriculum,
    courses,
    chapters,
    topics: curriculum.topics.filter(topic => codes.has(topic.courseCode) && chapterIds.has(topic.chapterId)),
    documents,
  }
}

export function courseReadingProgress(curriculum: Curriculum, library: Library, now = Date.now()) {
  const positions = new Map(library.progress.map(progress => [progress.documentId, progress]))
  const readableTrainings = new Set(library.readableTrainingIds)
  const readableDocuments = library.readableDocumentIds && new Set(library.readableDocumentIds)
  return purchasedCourses(curriculum, library, now).map(course => {
    const documents = library.documents.filter(document =>
      document.trainingId === course.trainingId && document.published !== false && document.pageCount > 0 &&
      readableTrainings.has(document.trainingId) && (!readableDocuments || readableDocuments.has(document.id)))
    let totalPages = 0
    let pagesReached = 0
    let resumeDocumentId = documents[0]?.id
    let latestUpdate = ''
    for (const document of documents) {
      const progress = positions.get(document.id)
      totalPages += document.pageCount
      pagesReached += Math.max(0, Math.min(document.pageCount, progress?.furthestPage ?? 0))
      if (progress && progress.updatedAt > latestUpdate) {
        latestUpdate = progress.updatedAt
        resumeDocumentId = document.id
      }
    }
    return { ...course, pagesReached, totalPages, resumeDocumentId,
      progressPercentage: totalPages ? Math.floor(100 * pagesReached / totalPages) : 0 }
  })
}

export function chapterPracticeReport(curriculum: Curriculum, practiced: string[]) {
  const completed = new Set(practiced)
  return curriculum.courses.map(course => {
    const documents = curriculum.documents.filter(document => document.published !== false && (document.courseCode
      ? document.courseCode === course.code : document.trainingId === course.trainingId))
      .sort((a, b) => a.sortOrder - b.sortOrder)
    const chapters = practiceChapters(curriculum, course.code)
      .map((chapter, index) => ({ ...chapter, title: chapter.practiceOnly ? chapterTitle(chapter.title, index + 1) : chapter.title,
        practiced: completed.has(chapter.id),
        questionCount: chapter.questionCount ?? curriculum.topics.filter(topic => topic.chapterId === chapter.id).reduce((sum, topic) => sum + topic.questionCount, 0) }))
    const practicedChapters = chapters.filter(chapter => chapter.practiced).length
    return { ...course, documents, chapters, practicedChapters, totalChapters: chapters.length,
      progressPercentage: chapters.length ? Math.round(100 * practicedChapters / chapters.length) : 0 }
  })
}

export async function loadPurchasedPractice() {
  const [curriculum, practice] = await Promise.all([
    loadPurchasedCurriculum(),
    cent.chapterPractice().catch(error => {
      // Older deployed backends already expose submitted practice results.
      // Only a missing route uses that contract; auth and outages must remain errors.
      if (error instanceof ApiError && error.status === 404) return null
      throw error
    }),
  ])
  let chapterIds = practice?.chapterIds
  if (!chapterIds) {
    const attempts = await cent.attempts()
    const completed = new Set<string>()
    const topics = new Map<string, Set<string>>()
    for (const topic of curriculum.topics) {
      const key = `${topic.courseCode}: ${topic.title}`
      const chapters = topics.get(key) ?? new Set<string>()
      chapters.add(topic.chapterId)
      topics.set(key, chapters)
    }
    for (const attempt of attempts) {
      if (attempt.kind !== 'practice') continue
      let result
      try { result = JSON.parse(attempt.resultJson) } catch { continue }
      if (!result?.byTopic || typeof result.byTopic !== 'object') continue
      for (const [key, chapters] of topics) {
        const evidence = result.byTopic[key]
        // Never guess a chapter when an older result's topic title is ambiguous.
        if (chapters.size === 1 && evidence &&
          Number.isFinite(evidence.correct) && Number.isFinite(evidence.incorrect) &&
          evidence.correct + evidence.incorrect > 0) {
          completed.add([...chapters][0])
        }
      }
    }
    chapterIds = [...completed]
  }
  return { curriculum, courses: chapterPracticeReport(curriculum, chapterIds) }
}

export async function loadPurchasedCurriculum(): Promise<Curriculum> {
  const [curriculum, library] = await Promise.all([cent.curriculum(), cent.library()])
  return purchasedCurriculum(curriculum, library)
}

export async function loadPurchasedMastery(): Promise<MasteryReport> {
  const [report, curriculum] = await Promise.all([cent.mastery(), loadPurchasedCurriculum()])
  const codes = new Set(curriculum.courses.map(course => course.code))
  return { ...report, courses: report.courses.filter(course => codes.has(course.code)) }
}
