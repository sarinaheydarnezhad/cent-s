import { cent, type Curriculum, type Library, type MasteryReport } from './cent'

export function purchasedCurriculum(curriculum: Curriculum, library: Library, now = Date.now()): Curriculum {
  const active = (grant: { startsAt: string; expiresAt: string | null; revokedAt: string | null }) =>
    !grant.revokedAt && Date.parse(grant.startsAt) <= now &&
    (grant.expiresAt === null || Date.parse(grant.expiresAt) > now)
  const courses = curriculum.courses.filter(course =>
    library.subjectAccess?.some(grant => grant.subjectId === course.code && active(grant)) ||
    library.entitlements.some(grant => grant.kind === 'TRAINING' && grant.trainingId === course.trainingId && active(grant)))
  const codes = new Set(courses.map(course => course.code))
  const trainingIds = new Set(courses.map(course => course.trainingId))
  return {
    ...curriculum,
    courses,
    chapters: curriculum.chapters.filter(chapter => codes.has(chapter.courseCode)),
    topics: curriculum.topics.filter(topic => codes.has(topic.courseCode)),
    documents: curriculum.documents.filter(document => document.courseCode
      ? codes.has(document.courseCode) : trainingIds.has(document.trainingId)),
  }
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
