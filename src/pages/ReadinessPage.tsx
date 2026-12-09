import { CourseIcon } from '../components/CourseIcon'
import { loadPurchasedPractice } from '../services/student-learning'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, BookOpenCheck, ChevronDown } from 'lucide-react'
import { LoadState, useRemote } from '../components/CentUI'
import { AssessmentHero, AssessmentSkeleton } from '../components/AssessmentUI'
import { Badge, EmptyState, ProgressBar } from '../components/UI'
import { numberFa } from '../services/commerce'

export function ReadinessPage() {
  const remote = useRemote(loadPurchasedPractice)
  const { hash } = useLocation()
  useEffect(() => {
    if (!hash || remote.busy || remote.error || !remote.data) return
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [hash, remote.busy, remote.error, remote.data])
  return <div className="assessment-page readiness-page">
    <AssessmentHero icon={BookOpenCheck} title="آمادگی من"/>
    {remote.busy ? <AssessmentSkeleton label="در حال دریافت فصل‌ها و تمرین‌ها…"/> : <LoadState {...remote} retry={remote.reload}/>}
    {remote.data && !remote.busy && !remote.error && <>
      <div className="assessment-section-title"><h2>از کدوم درس شروع می‌کنی؟</h2><Link className="text-link" to="/student/content">کتابخانه من</Link></div>
      {remote.data.courses.length === 0 && <EmptyState title="هنوز درسی نخریده‌ای" description="برای شروع یادگیری، یک درس از فروشگاه انتخاب کن." action={<Link className="button button-secondary" to="/package">دیدن درس‌ها</Link>}/>}
      <div className="readiness-courses">{remote.data.courses.map(course => <section className="card assessment-course" key={course.code} id={`course-${encodeURIComponent(course.code)}`} style={{ scrollMarginBlockStart: 24 }} data-readiness-course={course.code}>
        <div className="assessment-course-heading"><CourseIcon className="assessment-subject-icon" code={course.code}/><div><h2>{course.title}</h2><Badge tone={course.practicedChapters ? 'learning' : 'neutral'}>{course.totalChapters ? `${numberFa(course.practicedChapters)} از ${numberFa(course.totalChapters)} فصل تمرین شده` : `${numberFa(course.documents.length)} فصل`}</Badge></div></div>
        <div className="assessment-value-label"><span>پیشرفت درس</span><b>{numberFa(course.progressPercentage)}٪</b></div>
        <ProgressBar label={`پیشرفت ${course.title}`} value={course.progressPercentage} valueText={`${course.practicedChapters} از ${course.totalChapters} فصل تمرین شده`}/>
        <div className="assessment-actions"><Link className="button button-primary" to={`/student/practice?course=${encodeURIComponent(course.code)}`}>تمرین<ArrowLeft size={22} aria-hidden="true"/></Link></div>
        <details className="readiness-lessons">
          <summary><span>فصل‌ها</span><ChevronDown size={24} aria-hidden="true"/></summary>
          <div className="readiness-lesson-list">
            {course.documents.map(document => <div className="readiness-topic" key={document.id} data-readiness-lesson={document.id}>
              <h3><Link to={`/student/study/${encodeURIComponent(document.id)}`}>{document.title}</Link></h3>
              <div className="readiness-lesson-actions">
                <Link className="button button-ghost button-small" aria-label={`مطالعه: ${document.title}`} to={`/student/study/${encodeURIComponent(document.id)}`}>مطالعه</Link>
                <Link className="button button-secondary button-small" aria-label={`تمرین درس‌نامه: ${document.title}`} to={`/student/practice?course=${encodeURIComponent(course.code)}`}>تمرین</Link>
              </div>
            </div>)}
            {course.chapters.map(chapter => <div className="readiness-topic readiness-season" key={chapter.id} data-readiness-chapter={chapter.id}>
              <div><h3>{chapter.title}</h3><Badge tone={chapter.practiced ? 'learning' : 'neutral'}>{chapter.practiced ? 'تمرین شده' : 'تمرین نشده'}</Badge></div>
              {chapter.questionCount > 0 ? <Link className="button button-secondary button-small" aria-label={`${chapter.practiced ? 'تمرین دوباره' : 'تمرین'}: ${chapter.title}`} to={`/student/practice?course=${encodeURIComponent(course.code)}&chapter=${encodeURIComponent(chapter.id)}`}>{chapter.practiced ? 'تمرین دوباره' : 'تمرین'}</Link> : <span className="assessment-muted">تمرین این فصل هنوز منتشر نشده</span>}
            </div>)}
            {!course.documents.length && !course.chapters.length && <p className="assessment-muted">هنوز درس‌نامه‌ای برای این درس منتشر نشده.</p>}
          </div>
        </details>
      </section>)}</div>
    </>}
  </div>
}
