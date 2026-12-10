import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { ExamExperience } from './ExamExperience'
import { AssessmentGuidance, ResultRing } from './AssessmentUI'
import type { Curriculum } from '../services/cent'
import type { AIAnalysis } from '../types'

const noop = () => {}
const attempt = { id: 'attempt', kind: 'practice', expiresAt: '2030-01-01', questions: [{ id: 'question', subject: 'math', topic: 'جبر', difficulty: 'easy' as const, text: 'x² = 4', options: ['x = 2', 'x = 4'] }] }
function exam(answers: Record<string, number | null>, remaining = 120, busy = false) {
  return renderToStaticMarkup(<MemoryRouter><ExamExperience kind="practice" returnToStudy={null} catalog={{ data: null, busy: false, error: '', reload: noop }} courses={['math']} setCourses={noop} topic="" setTopic={noop} attempt={attempt} answers={answers} setAnswers={noop} index={0} setIndex={noop} busy={busy} error="" remaining={remaining} start={noop} submit={noop} restart={noop}/></MemoryRouter>)
}
describe('assessment presentation boundaries', () => {
  it('offers multiple course checkboxes in placement and keeps topic selection in practice', () => {
    const data: Curriculum = {
      courses: [
        { code: 'math', title: 'ریاضی', trainingId: 'math' },
        { code: 'physics', title: 'فیزیک', trainingId: 'physics' },
        { code: 'chemistry', title: 'شیمی', trainingId: 'chemistry' },
      ],
      topics: [
        { id: 'algebra', chapterId: 'math', courseCode: 'math', title: 'جبر', questionCount: 2 },
        { id: 'motion', chapterId: 'physics', courseCode: 'physics', title: 'حرکت', questionCount: 2 },
      ],
      chapters: [],
      documents: [],
    }
    const setup = (kind: 'diagnostic' | 'practice', courses: string[]) => renderToStaticMarkup(<MemoryRouter><ExamExperience
      kind={kind} returnToStudy={null} catalog={{ data, busy: false, error: '', reload: noop }}
      placement={kind === 'diagnostic' ? { exam: { id: 'existing', title: 'Placement fixture',
        courses: data.courses.slice(0, 2).map(course => ({ ...course, questionCount: 2, durationMinutes: 3 })),
        priceRial: 0, discountPriceRial: null, requestId: null, canStart: true, canPurchase: false, subscriptionOnly: false },
        busy: false, error: '', reload: noop } : undefined}
      courses={courses} setCourses={noop} topic="" setTopic={noop}
      attempt={null} answers={{}} setAnswers={noop} index={0} setIndex={noop}
      busy={false} error="" remaining={120} start={noop} submit={noop} restart={noop}
    /></MemoryRouter>)

    const allCourses = setup('diagnostic', [])
    expect(allCourses).toContain('aria-pressed="true"')
    expect(allCourses).toContain('همه درس‌ها')
    expect(allCourses).toMatch(/<label><input[^>]*value="math"[^>]*\/>ریاضی/)
    expect(allCourses).toMatch(/<label><input[^>]*value="physics"[^>]*\/>فیزیک/)
    expect(allCourses).not.toContain('انتخاب مبحث')
    expect(allCourses).not.toContain('value="chemistry"')
    expect(allCourses).toContain('Placement fixture')
    const selected = setup('diagnostic', ['math', 'physics'])
    expect(selected.match(/checked=""/g)).toHaveLength(2)
    expect(setup('practice', ['math'])).toContain('aria-label="انتخاب مبحث"')
  })

  it('makes selection accessible without presenting it as correct', () => {
    const html = exam({ question: 1 })
    expect(html).toContain('aria-pressed="true"')
    expect(html).toContain('aria-current="step"')
    expect(html).toContain('پاسخ انتخاب شده')
    expect(html).not.toContain('گزینه صحیح')
    expect(html).not.toContain('ui-badge-success')
    expect(html).not.toContain('ui-badge-error')
  })
  it('preserves the cleared-answer progress behavior while leaving no option selected', () => {
    const html = exam({ question: null })
    expect(html).not.toContain('aria-pressed="true"')
    expect(html).toContain('aria-valuenow="100"')
    expect(html).not.toContain('، پاسخ انتخاب شده')
  })
  it.each([{ remaining: 0, busy: false }, { remaining: 120, busy: true }])('retains disabled answer and submission states: %j', ({ remaining, busy }) => {
    const html = exam({}, remaining, busy)
    expect(html.match(/disabled=""/g)).toHaveLength(4) // Two options, previous and submit.
    expect(html).toContain(remaining === 0 ? 'آزمون تازه' : 'در حال ثبت…')
  })
  it('never shows unresolved identifiers in guidance or its markup', () => {
    const analysis: AIAnalysis = { suggestedNextStep: 'مرور math:unknown', priorityTopics: ['math:unknown'], personalizedExplanation: 'topic:unknown', strengths: [], weaknesses: [], recommendedStudyAreas: [], overallAssessment: '', provider: 'rules', status: 'FAILED' }
    const html = renderToStaticMarkup(<MemoryRouter><AssessmentGuidance analysis={analysis} curriculum={null}/></MemoryRouter>)
    expect(html).not.toContain('math:unknown')
    expect(html).not.toContain('topic:unknown')
    expect(html).toContain('راهنمایی این نتیجه کامل نشده')
    expect(html).not.toContain('نام مبحث در دسترس نیست')
    expect(html).not.toContain('نام بعضی مباحث')
    expect(html).toContain('برای ادامه، یک درس از کتابخانه انتخاب کن')
  })
  it('pairs a supplied ring with visible percentage and its correct-answer meaning', () => {
    const html = renderToStaticMarkup(<ResultRing value={37.5}/>)
    expect(html).toContain('--score:37.5%')
    expect(html).toContain('37.5')
    expect(html).toContain('پاسخ صحیح')
  })
})
