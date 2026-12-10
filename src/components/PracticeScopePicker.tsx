import type { Curriculum } from '../services/cent'

import { practiceChapters, chapterTitle, topicTitle } from '../services/practice-scope'

export function PracticeScopePicker({ curriculum, course, chapter, topic, busy, setCourses, setChapter, setTopic }: {
  curriculum: Curriculum | null; course: string; chapter: string; topic: string; busy: boolean;
  setCourses: (courses: string[]) => void; setChapter: (chapter: string) => void; setTopic: (topic: string) => void;
}) {
  const chapters = curriculum ? practiceChapters(curriculum, course) : []
  const topics = ['math', 'physics', 'logic'].includes(course)
    ? curriculum?.topics.filter(t => t.courseCode === course && t.chapterId === chapter && t.questionCount > 0) ?? [] : []
  return <>
    <label className="cent-section-select">درس
      <select aria-label="انتخاب درس" value={course} disabled={busy} onChange={e => setCourses(e.target.value ? [e.target.value] : [])}>
        <option value="">انتخاب درس</option>
        {curriculum?.courses.map(c => <option key={c.code} value={c.code}>{c.title}</option>)}
      </select>
    </label>
    <label className="cent-section-select">فصل
      <select aria-label="انتخاب فصل" value={chapter} disabled={busy || !course} onChange={e => setChapter(e.target.value)}>
        <option value="">انتخاب فصل</option>
        {chapters.map((c, i) => <option key={c.id} value={c.id}>{chapterTitle(c.title, i + 1)}</option>)}
      </select>
    </label>
    <label className="cent-section-select">مبحث
      <select aria-label="انتخاب مبحث" value={topic} disabled={busy || !chapter} onChange={e => setTopic(e.target.value)}>
        <option value="">{chapter ? 'همه مباحث' : 'انتخاب مبحث'}</option>
        {topics.map(t => <option key={t.id} value={t.id}>{topicTitle(t.title)}</option>)}
      </select>
    </label>
  </>
}
