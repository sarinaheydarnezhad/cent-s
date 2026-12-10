import type { Curriculum } from './cent'

export function practiceChapters(curriculum: Curriculum, course: string) {
  const chapters = curriculum.chapters.filter(c => c.courseCode === course)
  return chapters.some(c => c.practiceOnly) ? chapters.filter(c => c.practiceOnly) : chapters
}

export function topicTitle(title: string) {
  return title.replace(/^(?:فصل|chapter)\s*[0-9۰-۹٠-٩]+\s*[:：.،\-–—]?\s*/i, '')
}
export function chapterTitle(title: string, number: number) {
  return /^(?:فصل|chapter)\s*[0-9۰-۹٠-٩]+/i.test(title) ? title : `فصل ${number.toLocaleString('fa-IR')}: ${title}`
}
