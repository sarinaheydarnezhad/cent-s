import { useCallback, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ChartNoAxesCombined, CheckCircle2, CircleMinus, CircleX, Info, Route, ChevronLeft, ChevronRight, ClipboardCheck } from 'lucide-react'
import { cent, dateFa, type Curriculum, type ExamOutcome } from '../services/cent'
import { LoadState, useRemote } from '../components/CentUI'
import { AssessmentHero, AssessmentSkeleton, ResultRing } from '../components/AssessmentUI'
import { CourseIcon } from '../components/CourseIcon'
import { AssessmentInsights } from '../components/AssessmentInsights'
import { QuestionReviewBody } from '../components/PracticeReview'
import { assessmentText } from '../services/assessment-presentation'
import { recommendationTopic } from '../services/learning-presentation'
import { studyReturnPath } from '../services/study-return'
import './result-report.css'

const fa = (value: number) => value.toLocaleString('fa-IR')
const labels = { good: 'صحیح', bad: 'نادرست', blank: 'بدون پاسخ' }
function answerStatus(outcome: ExamOutcome, question: ExamOutcome['review'][number]): keyof typeof labels {
  const answer = outcome.result.answers[question.id]
  return answer == null ? 'blank' : answer === question.correctAnswer ? 'good' : 'bad'
}

function ReportNextSteps({ outcome, curriculum, returnToStudy }: { outcome: ExamOutcome; curriculum: Curriculum | null; returnToStudy: string | null }) {
  const priorities = [...new Set([...outcome.analysis.priorityTopics, ...outcome.analysis.recommendedStudyAreas])]
    .flatMap(value => {
      const topic = recommendationTopic(value, curriculum)
      const course = curriculum?.courses.find(c => c.code === topic?.courseCode)
      return topic && course ? [{ title: topic.title, course: course.title, href: `/student/practice?course=${encodeURIComponent(course.code)}&topic=${encodeURIComponent(topic.id)}` }] : []
    }).filter((item, index, list) => list.findIndex(other => other.href === item.href) === index).slice(0, 2)
  const steps = priorities.length ? priorities : Object.entries(outcome.result.bySubject)
    .filter(([, score]) => score.total > 0 && score.percentage < 60)
    .sort(([, a], [, b]) => a.percentage - b.percentage)
    .flatMap(([code]) => {
      const course = curriculum?.courses.find(c => c.code === code)
      return course ? [{ title: `مرور و تمرین ${course.title}`, course: course.title, href: `/student/practice?course=${encodeURIComponent(code)}` }] : []
    }).slice(0, 2)
  const guidance = assessmentText(outcome.analysis.suggestedNextStep, curriculum)
  return <section className="rr-card rr-next assessment-guidance" aria-labelledby="report-next-title">
    <div className="rr-title"><h2 id="report-next-title"><Route aria-hidden="true"/>قدم بعدی تو</h2><span>براساس همین نتیجه</span></div>
    <p className="rr-description">{guidance || (steps.length ? 'از مرور این مباحث و تمرین هدفمند شروع کن.' : 'برای ادامه، یک درس از کتابخانه انتخاب کن و تمرینش رو انجام بده.')}</p>
    {outcome.analysis.status === 'FAILED' && <p role="status" className="rr-description">راهنمایی این نتیجه کامل نشده؛ پاسخ‌ها و نتیجه‌ات ثبت شده.</p>}
    <div className="rr-steps">{steps.map((step, index) => <Link className="rr-step" key={step.href} to={step.href}><span className="rr-step-number">{fa(index + 1)}</span><span><b>{step.title}</b><small>{step.course} · مرور درس‌نامه و تمرین مبحثی</small></span><ChevronLeft aria-hidden="true"/></Link>)}</div>
    <div className="rr-actions"><Link className="rr-button rr-primary" to={returnToStudy || steps[0]?.href || '/student/content'}>{returnToStudy ? 'بازگشت به مطالعه' : 'شروع مطالعه'}<ChevronLeft aria-hidden="true"/></Link>{steps[0] && <span>اولویت اول: {steps[0].title}</span>}</div>
  </section>
}

function ReportAnswerReview({ outcome }: { outcome: ExamOutcome }) {
  const [filter, setFilter] = useState<'all' | keyof typeof labels>('all')
  const [selectedId, setSelectedId] = useState(outcome.review[0]?.id)
  const questions = outcome.review.map((question, index) => ({ question, number: index + 1, status: answerStatus(outcome, question) }))
  const visible = questions.filter(q => filter === 'all' || q.status === filter)
  const selected = visible.find(q => q.question.id === selectedId) || visible[0]
  const index = visible.findIndex(q => q === selected)
  return <section className="rr-card rr-review" aria-labelledby="report-review-title">
    <div className="rr-title"><h2 id="report-review-title"><ClipboardCheck aria-hidden="true"/>مرور پاسخ‌ها</h2><span>{fa(questions.length)} سؤال</span></div>
    <p className="rr-description">سؤال موردنظرت رو انتخاب کن تا پاسخ و توضیحش رو ببینی.</p>
    <div className="rr-filters" role="group" aria-label="فیلتر وضعیت پاسخ">{(['all', 'bad', 'blank', 'good'] as const).map(value => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === 'all' ? 'همه' : labels[value]}<span>{fa(value === 'all' ? questions.length : questions.filter(q => q.status === value).length)}</span></button>)}</div>
    <div className="rr-question-grid" role="group" aria-label="شماره سؤال‌ها">{visible.map(q => <button className={`rr-question ${q.status}`} type="button" key={q.question.id} aria-label={`سؤال ${fa(q.number)}، ${labels[q.status]}`} aria-pressed={selected === q} onClick={() => setSelectedId(q.question.id)}>{fa(q.number)}</button>)}</div>
    <div className="rr-legend">{(['good', 'bad', 'blank'] as const).map(status => <span key={status}><i className={status}/>{labels[status]}</span>)}</div>
    {selected ? <div className="rr-question-detail"><header><h3>سؤال {fa(selected.number)}</h3><span className={`rr-status ${selected.status}`}>{labels[selected.status]}</span></header>
      <QuestionReviewBody key={selected.question.id} outcome={outcome} question={selected.question}/>
      <nav className="rr-question-nav" aria-label="پیمایش پاسخ‌ها"><button className="rr-button" type="button" disabled={index <= 0} onClick={() => setSelectedId(visible[index - 1].question.id)}><ChevronRight aria-hidden="true"/>سؤال قبلی</button><button className="rr-button" type="button" disabled={index >= visible.length - 1} onClick={() => setSelectedId(visible[index + 1].question.id)}>سؤال بعدی<ChevronLeft aria-hidden="true"/></button></nav>
    </div> : <p className="rr-empty" role="status">{questions.length ? 'سؤالی با این وضعیت وجود نداره.' : 'جزئیات سؤال‌های این آزمون در دسترس نیست.'}</p>}
  </section>
}

export function CentResultPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const returnToStudy = studyReturnPath(params.get('returnTo'))
  const fetcher = useCallback<() => Promise<ExamOutcome>>(() => cent.outcome(id), [id])
  const remote = useRemote(fetcher)
  const curriculum = useRemote(cent.curriculum)
  const outcome = remote.data
  return <div className="assessment-page result-detail result-report"><AssessmentHero icon={ChartNoAxesCombined} title="گزارش آزمون" description="نتیجه پاسخ‌هات در این آزمون؛ برای مرور و انتخاب قدم بعدی."><Link className="button button-secondary" to="/student/results">همه نتایج</Link></AssessmentHero>
    {remote.busy ? <AssessmentSkeleton label="در حال دریافت گزارش آزمون…"/> : <LoadState {...remote} retry={remote.reload}/>}
    <LoadState {...curriculum} busy={false} retry={curriculum.reload}/>
    {outcome && !remote.busy && !remote.error && <>
      <div className="rr-grid rr-top-grid"><section className="rr-card rr-score" aria-labelledby="report-score-title"><div className="rr-title"><h2 id="report-score-title">نتیجه کلی آزمون</h2><span>{dateFa(outcome.result.createdAt)}</span></div>
        <div className="rr-score-main"><ResultRing value={outcome.result.percentage}/><div className="rr-score-copy"><h3>{fa(outcome.result.correct)} پاسخ صحیح از {fa(outcome.result.total)} سؤال</h3><p>تعداد و نوع پاسخ‌های ثبت‌شده در این آزمون</p><div className="rr-stack" role="img" aria-label={`${fa(outcome.result.correct)} صحیح، ${fa(outcome.result.incorrect)} نادرست، ${fa(outcome.result.unanswered)} بدون پاسخ`}><i style={{ flex: outcome.result.correct }}/><i style={{ flex: outcome.result.incorrect }}/><i style={{ flex: outcome.result.unanswered }}/></div></div></div>
        <div className="rr-metrics"><div className="good"><span><CheckCircle2 aria-hidden="true"/>صحیح</span><b>{fa(outcome.result.correct)}</b></div><div className="bad"><span><CircleX aria-hidden="true"/>نادرست</span><b>{fa(outcome.result.incorrect)}</b></div><div className="blank"><span><CircleMinus aria-hidden="true"/>بدون پاسخ</span><b>{fa(outcome.result.unanswered)}</b></div></div>
        <p className="rr-fineprint"><Info aria-hidden="true"/>این درصد، نتیجه همین آزمونه؛ نه درصد تسلط یا پیشرفت مطالعه.</p>
      </section><ReportNextSteps outcome={outcome} curriculum={curriculum.data} returnToStudy={returnToStudy}/></div>
      <div className="rr-grid rr-bottom-grid"><section className="rr-card rr-performance" aria-labelledby="report-performance-title"><div className="rr-title"><h2 id="report-performance-title"><ChartNoAxesCombined aria-hidden="true"/>عملکرد درس‌ها و مباحث</h2></div><p className="rr-description">درصد پاسخ‌های صحیح در هر درس، براساس همین آزمون</p>
        {Object.entries(outcome.result.bySubject).filter(([, score]) => score.total > 0).map(([code, score]) => {
          const title = curriculum.data?.courses.find(c => c.code === code)?.title || 'درس آزمون'
          return <div className="rr-subject" key={code}><div className="rr-subject-head"><CourseIcon className="rr-subject-icon" code={code}/><div><b>{title}</b><small>{fa(score.correct)} پاسخ صحیح از {fa(score.total)} سؤال</small></div><strong>{fa(score.percentage)}٪</strong></div><div className="rr-track" role="progressbar" aria-label={title} aria-valuetext={`${fa(score.percentage)} درصد پاسخ صحیح؛ ${fa(score.incorrect)} نادرست و ${fa(score.unanswered)} بدون پاسخ`} aria-valuenow={score.percentage} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${score.percentage}%` }}/></div><p className="rr-subject-context">{fa(score.incorrect)} نادرست <span aria-hidden="true">·</span> {fa(score.unanswered)} بدون پاسخ</p></div>
        })}
        <AssessmentInsights outcome={outcome} curriculum={curriculum.data}/>
      </section><ReportAnswerReview key={id} outcome={outcome}/></div>
    </>}
  </div>
}
