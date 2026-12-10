import { CourseIcon } from '../components/CourseIcon'
import { loadPurchasedPractice } from '../services/student-learning'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, BookOpenCheck } from 'lucide-react'
import { LoadState, useRemote } from '../components/CentUI'
import { AssessmentHero, AssessmentSkeleton } from '../components/AssessmentUI'
import { EmptyState, ProgressBar } from '../components/UI'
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
        <div className="assessment-course-heading"><CourseIcon className="assessment-subject-icon" code={course.code}/><div><h2>{course.title}</h2><p className="readiness-course-meta">{course.totalChapters ? `${numberFa(course.practicedChapters)} از ${numberFa(course.totalChapters)} فصل تمرین شده` : `${numberFa(course.documents.length)} فصل`}</p></div></div>
        <div className="assessment-value-label"><span>پیشرفت درس</span><b>{numberFa(course.progressPercentage)}٪</b></div>
        <ProgressBar label={`پیشرفت ${course.title}`} value={course.progressPercentage} valueText={`${course.practicedChapters} از ${course.totalChapters} فصل تمرین شده`}/>
        <div className="assessment-actions"><Link className="button button-primary" to={`/student/practice?course=${encodeURIComponent(course.code)}`}>تمرین<ArrowLeft size={18} aria-hidden="true"/></Link></div>
      </section>)}</div>
    </>}
  </div>
}
