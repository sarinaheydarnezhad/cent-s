import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PracticeScopePicker } from './PracticeScopePicker'
import { chapterTitle, topicTitle } from '../services/practice-scope'
import type { Curriculum } from '../services/cent'

const noop = () => {}
describe('practice chapter selector', () => {
  it.each(['biology', 'chemistry', 'reading', 'math', 'physics', 'logic'])('uses subject, chapter, topic order for %s and filters practice availability', code => {
    const data: Curriculum = {
      courses: [{ code, title: code, trainingId: code }], documents: [],
      chapters: [{ id: 'one', title: 'Chapter title', courseCode: code, sortOrder: 1 }],
      topics: [
        { id: 'available', chapterId: 'one', courseCode: code, title: 'فصل ۱: Topic', questionCount: 2 },
        { id: 'empty', chapterId: 'one', courseCode: code, title: 'Empty', questionCount: 0 },
        { id: 'other', chapterId: 'two', courseCode: code, title: 'Other', questionCount: 3 },
      ],
    }
    const html = renderToStaticMarkup(<PracticeScopePicker curriculum={data} course={code} chapter="one" topic="" busy={false} setCourses={noop} setChapter={noop} setTopic={noop}/> )
    expect(html.indexOf('انتخاب درس')).toBeLessThan(html.indexOf('انتخاب فصل'))
    expect(html.indexOf('انتخاب فصل')).toBeLessThan(html.indexOf('انتخاب مبحث'))
    const options = html.split('aria-label="انتخاب مبحث"')[1]
    expect(options).toContain('value="" selected="">همه مباحث')
    expect(options).not.toContain('Empty')
    expect(options).not.toContain('Other')
    if (['math', 'physics', 'logic'].includes(code)) {
      expect(options).toContain('value="available">Topic')
      expect(options).not.toContain('فصل ۱:')
    } else expect(options.match(/<option/g)).toHaveLength(1)
  })
  it('keeps chapter numbering and removes only an explicit chapter prefix from topic titles', () => {
    expect(chapterTitle('Functions', 3)).toBe('فصل ۳: Functions')
    expect(chapterTitle('فصل ۲: Logic', 2)).toBe('فصل ۲: Logic')
    expect(topicTitle('Chapter 12: Inference')).toBe('Inference')
    expect(topicTitle('فصل ۱۲: استنتاج')).toBe('استنتاج')
    expect(topicTitle('2D geometry')).toBe('2D geometry')
  })
  it('shows the supplied practice hierarchy instead of the source lesson chapters', () => {
    const data: Curriculum = { courses: [{ code: 'logic', title: 'منطق', trainingId: 'logic' }], documents: [],
      chapters: [
        { id: 'source', title: 'فصل ۱۴: نمودارها', courseCode: 'logic' },
        { id: 'reasoning', title: 'منطق و استدلال', courseCode: 'logic', practiceOnly: true },
        { id: 'data', title: 'تحلیل داده و حل مسئله', courseCode: 'logic', practiceOnly: true },
      ], topics: [{ id: 'charts', chapterId: 'data', courseCode: 'logic', title: 'نمودارهای میله‌ای', questionCount: 11, practiceOnly: true }],
    }
    const html = renderToStaticMarkup(<PracticeScopePicker curriculum={data} course="logic" chapter="data" topic="" busy={false} setCourses={noop} setChapter={noop} setTopic={noop}/>)
    expect(html).not.toContain('value="source"')
    expect(html).toContain('فصل ۱: منطق و استدلال')
    expect(html).toContain('فصل ۲: تحلیل داده و حل مسئله')
    expect(html).toContain('نمودارهای میله‌ای')
  })
})
