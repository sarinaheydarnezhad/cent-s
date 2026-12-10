import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Route, type LucideIcon } from 'lucide-react'
import type { AIAnalysis, DiagnosticResult } from '../types'
import type { Curriculum } from '../services/cent'
import { assessmentText } from '../services/assessment-presentation'
import { recommendationTopic } from '../services/learning-presentation'
import { Badge, Card, Notice, Skeleton } from './UI'
import { StudentPageHeader } from './StudentPageHeader'

export function AssessmentHero({ title, description, icon = Route, children }: {
  title: string; description?: string; icon?: LucideIcon; children?: ReactNode
}) {
  return <StudentPageHeader title={title} description={description} icon={icon}>{children}</StudentPageHeader>
}

export function AssessmentSkeleton({ label }: { label: string }) {
  return <div className="assessment-loading"><Skeleton label={label} lines={4}/><Skeleton label="در حال دریافت جزئیات…" lines={3}/></div>
}

export function ResultRing({ value }: { value: number }) {
  return <div className="assessment-score-ring" style={{ '--score': `${value}%` } as CSSProperties}><strong>{value}<small>٪</small></strong><span>پاسخ صحیح</span></div>
}

// Suppress an unresolved identifier rather than guessing its student-facing name.
export function TopicLabel({ value, curriculum }: { value: string; curriculum: Curriculum | null }) {
  return <span dir="auto">{assessmentText(value, curriculum) ?? 'نام مبحث در دسترس نیست'}</span>
}

export function AssessmentGuidance({ analysis, curriculum, result, href = '/student/content', action = 'رفتن به مطالعه' }: { analysis: AIAnalysis; curriculum: Curriculum | null; result?: DiagnosticResult; href?: string; action?: string }) {
  const guidance = assessmentText(analysis.suggestedNextStep, curriculum)
  const explanation = assessmentText(analysis.personalizedExplanation.replace('این پیشنهاد با قواعد آموزشی ثابت و بدون ارسال اطلاعات شما به سرویس خارجی تهیه شده است.', '').trim(), curriculum)
  const priorities = [...new Set([...analysis.priorityTopics, ...analysis.recommendedStudyAreas])]
    .map(value => ({ value, label: assessmentText(value, curriculum), topic: recommendationTopic(value, curriculum) }))
    .filter(item => item.label)
  const subjects = !guidance && !priorities.length ? Object.entries(result?.bySubject || {})
    .filter(([, score]) => score.total > 0 && score.percentage < 60)
    .sort(([, a], [, b]) => a.percentage - b.percentage)
    .flatMap(([code]) => {
      const course = curriculum?.courses.find(course => course.code === code)
      return course ? [course] : []
    }) : []
  return <Card variant="recommendation" className="assessment-guidance"><div className="assessment-section-title"><Route aria-hidden="true"/><h2>قدم بعدی تو</h2><Badge tone="learning">براساس همین نتیجه</Badge></div>
    {analysis.status === 'FAILED' && <Notice tone="warning">راهنمایی این نتیجه کامل نشده؛ پاسخ‌ها و نتیجه ثبت‌شده‌ات در دسترسه.</Notice>}
    {guidance && <p dir="auto">{guidance}</p>}
    <div className="student-priority-list">{priorities.map(item => item.topic ? <Link key={item.value} to={`/student/practice?course=${encodeURIComponent(item.topic.courseCode)}&topic=${encodeURIComponent(item.topic.id)}`} dir="auto">{item.label}</Link> : <span key={item.value} dir="auto">{item.label}</span>)}</div>
    {explanation && <p className="assessment-muted" dir="auto">{explanation}</p>}
    {subjects.length > 0 && <><p>مطالعه و تمرین را از درس‌های نیازمند مرور شروع کن:</p><div className="student-priority-list">{subjects.map(course => <Link key={course.code} to={`/student/practice?course=${encodeURIComponent(course.code)}`}>مرور و تمرین {course.title}</Link>)}</div></>}
    {!guidance && !priorities.length && !subjects.length && <p>برای ادامه، یک درس از کتابخانه انتخاب کن و بعد از مرور، تمرینش رو انجام بده.</p>}
    <Link className="button button-primary" to={href}>{action}</Link>
  </Card>
}

export function AssessmentDisclosure({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return <section className="card assessment-panel assessment-disclosure">
    <h2><button className="assessment-disclosure-toggle" id={`${id}-toggle`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}>{title}<ChevronDown aria-hidden="true"/></button></h2>
    <div className={`assessment-disclosure-slide${open ? ' is-open' : ''}`} id={id} role="region" aria-labelledby={`${id}-toggle`} inert={!open}><div className="assessment-disclosure-content">{children}</div></div>
  </section>
}
