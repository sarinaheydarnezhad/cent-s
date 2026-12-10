import { PracticeScopePicker } from './PracticeScopePicker'
import { ProtectedQuestions } from './ProtectedQuestions'
import { QuestionFigure } from './QuestionFigure'
import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import { Check, Clock3, ListChecks } from 'lucide-react'
import type { Curriculum, ExamAttempt, PlacementExam } from '../services/cent'
import type { AnswerMap } from '../types'
import { LoadState } from './CentUI'
import { AssessmentHero, AssessmentSkeleton, TopicLabel } from './AssessmentUI'
import { ExamPurchase } from './ExamPurchase'
import { Badge, Button, Notice, ProgressBar } from './UI'

export function ExamExperience({ kind, returnToStudy, catalog, placement, chapter, setChapter, courses, setCourses, topic, setTopic, attempt, answers, setAnswers, index, setIndex, busy, timingPaused = false, error, remaining, start, submit, restart }: {
  kind: 'diagnostic' | 'practice' | 'simulator'; returnToStudy: string | null; catalog: { data: Curriculum | null; busy: boolean; error: string; reload: () => void };
  placement?: { exam: PlacementExam | null | undefined; busy: boolean; error: string; reload: () => void };
  chapter?: { id: string; title: string };
  setChapter?: (chapter: string) => void;
  courses: string[]; setCourses: (courses: string[]) => void; topic: string; setTopic: (topic: string) => void;
  attempt: ExamAttempt | null; answers: AnswerMap; setAnswers: Dispatch<SetStateAction<AnswerMap>>; index: number; setIndex: Dispatch<SetStateAction<number>>;
  busy: boolean; timingPaused?: boolean; error: string; remaining: number; start: () => void; submit: () => void; restart: () => void;
}) {
  const isDiagnostic = kind === 'diagnostic'
  const title = chapter ? `تمرین فصل: ${chapter.title}` : isDiagnostic ? 'آزمون تعیین سطح' : kind === 'practice' ? 'تمرین مبحث' : 'آزمون شبیه‌ساز'
  const question = attempt?.questions[index]
  const passage = question?.passageId ? attempt?.passages?.find(p => p.id === question.passageId) : null
  const missingPassage = Boolean(question?.passageId && !passage)
  const placementExam = placement?.exam
  const selectedSections = placementExam?.courses.filter(section => !courses.length || courses.includes(section.code))
  const placementQuestionCount = selectedSections?.reduce((total, section) => total + section.questionCount, 0)
  const placementMinutes = selectedSections?.reduce((total, section) => total + section.durationMinutes, 0)
  const availableCourses = catalog.data?.courses.filter(c => kind === 'practice' || c.supportsLegacyAssessment !== false)
  const course = courses[0] ?? ''
  const availableTopics = isDiagnostic ? [] : catalog.data?.topics.filter(t => (!course || t.courseCode === course) && (kind === 'practice' || t.contentContract !== 'passage-v1'))
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (question) heading.current?.focus({ preventScroll: true }) }, [question])
  return <div className={`container cent-exam assessment-page${attempt ? ' assessment-active' : ''}`}>
    <div className="assessment-topline"><Link className="back-link" to={returnToStudy || (chapter ? `/student/preparation#course-${encodeURIComponent(course)}` : '/student')}>{returnToStudy ? 'بازگشت به مطالعه' : chapter ? 'بازگشت به آمادگی من' : 'بازگشت به پنل'}</Link></div>
    {!attempt ? <><AssessmentHero icon={ListChecks} title={title} description={isDiagnostic
      ? 'درس‌هایی که می‌خوای بسنجی رو انتخاب کن؛ بعد از ثبت پاسخ‌ها، نتیجه و پیشنهاد ادامه رو می‌بینی.'
      : chapter ? 'تمرین این فصل رو انجام بده؛ بعد از ثبت پاسخ‌ها، نتیجه‌ات رو می‌بینی.' : 'درس و مبحثت رو انتخاب کن؛ بعد از ثبت پاسخ‌ها، نتیجه و پیشنهاد ادامه رو می‌بینی.'}/>
      {error && <Notice tone="error" live="assertive">{error}</Notice>}
      <section className="card assessment-setup"><div><h2>{placementExam?.title || 'با آرامش شروع کن'}</h2>
        <div className="assessment-config">
          {kind === 'practice' && setChapter ? <PracticeScopePicker curriculum={catalog.data} course={course} chapter={chapter?.id || ''} topic={topic} busy={busy} setCourses={setCourses} setChapter={setChapter} setTopic={setTopic}/> : chapter ? <p>{catalog.data?.courses.find(c => c.code === course)?.title} · {chapter.title}</p> : isDiagnostic ? placementExam && <fieldset className="assessment-course-picker" disabled={busy}>
            <legend>درس‌ها</legend>
            <Button size="small" variant={courses.length ? 'secondary' : 'primary'} aria-pressed={!courses.length}
              onClick={() => setCourses([])}>همه درس‌ها</Button>
            <div className="assessment-course-options">
              {placementExam.courses.map(c => <label key={c.code}>
                <input type="checkbox" value={c.code} checked={courses.includes(c.code)}
                  onChange={e => setCourses(e.target.checked ? [...courses, c.code] : courses.filter(code => code !== c.code))}/>
                {c.title}
              </label>)}
            </div>
          </fieldset> : <>
            <label className="cent-section-select">درس
              <select aria-label="انتخاب درس" value={course} disabled={busy} onChange={e => setCourses(e.target.value ? [e.target.value] : [])}>
                <option value="">همه درس‌ها</option>
                {availableCourses?.map(c => <option key={c.code} value={c.code}>{c.title}</option>)}
              </select>
            </label>
            <label className="cent-section-select">مبحث
              <select aria-label="انتخاب مبحث" value={topic} disabled={busy} onChange={e => setTopic(e.target.value)}>
                <option value="">همه مباحث</option>
                {availableTopics?.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </label>
          </>}
        </div>
        {isDiagnostic ? <>
          {placement && <LoadState {...placement} retry={placement.reload}/>}
          {placement?.exam === null && !placement.busy && !placement.error && <Notice>آزمون تعیین سطح فعالی منتشر نشده است.</Notice>}
          {placementExam && (placementExam.canStart ? <Button loading={busy} onClick={start}>شروع آزمون</Button>
            : placementExam.canPurchase ? <ExamPurchase key={placementExam.id} examId={placementExam.id}
              priceRial={placementExam.discountPriceRial ?? placementExam.priceRial}/>
            : <Notice>{placementExam.subscriptionOnly ? 'برای شروع این آزمون به اشتراک فعال نیاز داری.' : 'شروع آزمون در حال حاضر در دسترس نیست.'}</Notice>)}
        </> : <>
          {catalog.busy ? <AssessmentSkeleton label="در حال دریافت گزینه‌های آزمون…"/> : <LoadState {...catalog} retry={catalog.reload}/>}
          <button className="button button-primary" disabled={busy || kind === 'practice' && !!setChapter && (!course || !chapter || catalog.busy || !!catalog.error)} aria-busy={busy} onClick={start}>{busy ? 'در حال آماده‌سازی…' : 'شروع آزمون'}</button>
        </>}
      </div><aside className="assessment-instructions"><h3>پیش از شروع</h3>
        {isDiagnostic ? placementExam && <>
          <p><Clock3 aria-hidden="true"/> زمان آزمون در درس‌های انتخابی {placementMinutes?.toLocaleString('fa-IR')} دقیقه</p>
          <p><ListChecks aria-hidden="true"/> تعداد سؤال‌های درس‌های انتخابی {placementQuestionCount?.toLocaleString('fa-IR')}</p>
        </> : <>
          <p><Clock3 aria-hidden="true"/> برای هر تلاش، حداکثر ۶۰ دقیقه زمان داری.</p>
          <p><ListChecks aria-hidden="true"/> تعداد سؤال‌ها بعد از آماده شدن آزمون مشخص می‌شه.</p>
        </>}
        <p>می‌تونی بین سؤال‌ها جابه‌جا بشی یا پاسخت رو پاک کنی. نتیجه بعد از ثبت پاسخ‌ها نمایش داده می‌شه.</p><p>پاسخ‌ها تا زمان ثبت، در همین مرورگر حفظ می‌شن.</p>{kind === 'simulator' && <p>شبیه‌ساز به اشتراک فعال نیاز داره.</p>}</aside></section></> : question && <>
      <div className="assessment-session-head"><h1>{title}</h1><div className="cent-exam-status"><span>سؤال {index + 1} از {attempt.questions.length}</span><span className="assessment-timer" aria-label="زمان باقی‌مانده"><Clock3 size={18} aria-hidden="true"/><bdi dir="ltr">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</bdi></span></div></div>
      {error && <Notice tone="error" live="assertive">{error}</Notice>}
      <ProgressBar tone="action" label="پاسخ‌های آزمون" value={100 * Object.keys(answers).length / attempt.questions.length}/>
      {timingPaused && remaining > 0 && <Notice tone="info">زمان آزمون متوقف است. با بازگشت به این پنجره و اتصال به سرور، آزمون ادامه می‌یابد.</Notice>}
      <div className="assessment-taking-layout"><nav className="assessment-question-map" aria-label="جابه‌جایی بین سؤال‌ها"><h2>سؤال‌های آزمون</h2><p>نشانه ✓ یعنی پاسخی انتخاب شده.</p><div className="cent-exam-dots">{attempt.questions.map((q, i) => <button aria-label={`سؤال ${i + 1}${answers[q.id] != null ? '، پاسخ انتخاب شده' : ''}`} aria-current={i === index ? 'step' : undefined} className={i === index ? 'active' : answers[q.id] != null ? 'answered' : ''} key={q.id} onClick={() => setIndex(i)}>{i + 1}{answers[q.id] != null && <Check size={12} aria-hidden="true"/>}</button>)}</div></nav>
        <section className="card sim-question" aria-labelledby="assessment-question-title"><div className="assessment-question-meta"><TopicLabel value={question.topic} curriculum={catalog.data}/><Badge>{({ easy: 'آسان', medium: 'متوسط', hard: 'سخت' })[question.difficulty] || '\u062a\u062e\u0645\u06cc\u0646 \u0646\u0634\u062f\u0647'}</Badge></div>
          <ProtectedQuestions attemptId={attempt.id}>{passage && <section aria-label="متن مرتبط با سؤال" lang="en" dir="ltr">{passage.text.split(/\n\s*\n/).map((paragraph, i) => <p key={i}>{paragraph}</p>)}</section>}
          {missingPassage ? <Notice tone="error" live="assertive">متن مرتبط با این سؤال دریافت نشده است. تمرین را دوباره بارگذاری کن.</Notice> : <><h2 ref={heading} tabIndex={-1} id="assessment-question-title" dir="auto">{question.text}</h2><QuestionFigure imageFile={question.imageFile} figureSvg={question.figureSvg}/>
          <div className="options-list" lang={attempt.contentContract === 'passage-v1' ? 'en' : undefined} dir={attempt.contentContract === 'passage-v1' ? 'ltr' : undefined} role="group" aria-labelledby="assessment-question-title">{question.options.map((option, i) => <button key={i} aria-pressed={answers[question.id] === i} disabled={busy || timingPaused || remaining <= 0} className={answers[question.id] === i ? 'selected' : ''} onClick={() => setAnswers(a => ({ ...a, [question.id]: i }))}><span>{attempt.contentContract === 'passage-v1' ? String.fromCharCode(65 + i) : ['الف', 'ب', 'ج', 'د', 'هـ', 'و'][i] || i + 1}</span><b dir="auto">{option}</b><Check aria-hidden="true"/></button>)}</div></>}</ProtectedQuestions>
          <div className="question-actions"><button className="button button-ghost" disabled={index <= 0} onClick={() => setIndex(i => i - 1)}>قبلی</button><button className="button button-ghost" disabled={timingPaused} onClick={() => setAnswers(a => ({ ...a, [question.id]: null }))}>پاک‌کردن پاسخ</button>{index < attempt.questions.length - 1 ? <button className="button button-secondary" onClick={() => setIndex(i => i + 1)}>بعدی</button> : <button className="button button-primary" disabled={busy || timingPaused || remaining <= 0} aria-busy={busy} onClick={submit}>{busy ? 'در حال ثبت…' : 'ثبت و دیدن نتیجه'}</button>}</div>
          {remaining <= 0 && <Notice tone="warning">زمان آزمون پایان یافته است. <button className="button button-ghost" onClick={restart}>آزمون تازه</button></Notice>}
        </section></div>
    </>}
  </div>
}
