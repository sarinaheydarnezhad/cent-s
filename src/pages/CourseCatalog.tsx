import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronDown, ChevronLeft } from 'lucide-react'
import { cent } from '../services/cent'
import { useRemote, LoadState } from '../components/CentUI'
import { EmptyState } from '../components/UI'
import { useCommerceAccess } from '../services/useCommerceAccess'
import { hasCoursePurchase, ownsTraining, numberFa } from '../services/commerce'
import { AccessLabel, CommerceLoading } from '../components/CommerceUI'
import { CourseIcon } from '../components/CourseIcon'
import { CoursePurchaseOptions } from '../components/CoursePurchaseOptions'
import { Badge, Notice } from '../components/UI'
import { subjectsApi } from '../services/subjects'
import { useAddToCourseCart } from '../state/courseCart'

export function CourseCatalog({ excludeTrainingIds = [] }: { excludeTrainingIds?: string[] }) {
  const remote = useRemote(cent.curriculum)
  const curriculum = remote.data
  const courses = curriculum?.courses.filter(course => !excludeTrainingIds.includes(course.trainingId))

  return <><LoadState {...remote} retry={remote.reload}/>
    {curriculum?.courses.length === 0 && <EmptyState title="هنوز درسی منتشر نشده" description="پس از ورود منابع آموزشی، درس‌ها و فصل‌ها اینجا نمایش داده می‌شوند."/>}
    {curriculum && !!courses?.length && <div className="course-link-grid">{courses.map(course => {
      const chapters = curriculum.chapters.filter(ch => ch.courseCode === course.code)
      const documents = curriculum.documents.filter(d => d.courseCode ? d.courseCode === course.code : d.trainingId === course.trainingId)
      return <article data-course={course.code} key={course.code}>
        <Link className="course-link-card" to={`/courses/${course.code}`}>
          <CourseIcon code={course.code}/>
          <h3>{course.title}</h3>
          <p>{numberFa(documents.length)} درس‌نامه · {numberFa(chapters.length)} فصل</p>
          <ChevronLeft className="course-link-arrow" size={20} aria-hidden="true"/>
        </Link>
      </article>
    })}</div>}
  </>
}

export function CourseDetails() {
  const { code } = useParams()
  const [params] = useSearchParams()
  const sampleRequested = params.get('sample') === 'first'
  const [expandedDocument, setExpandedDocument] = useState<string | null | undefined>()
  const remote = useRemote(cent.curriculum)
  const catalog = useRemote(subjectsApi.catalog)
  const add = useAddToCourseCart(catalog.data?.packages ?? [])
  const access = useCommerceAccess()
  const course = remote.data?.courses.find(c => c.code === code)
  const training = catalog.data?.trainings?.find(t => t.id === course?.trainingId)
  const library = access.busy || access.error ? null : access.library
  const readable = !!course && !!library?.readableTrainingIds.includes(course.trainingId)
  const owned = ownsTraining(library, course?.trainingId)
  const alreadyOwned = hasCoursePurchase(library, code, course?.trainingId)
  const checkingAccess = !!access.user && !library
  const subjectOffer = catalog.data?.subjects?.find(s => s.subjectId === code)
  const documents = remote.data?.documents.filter(d => d.courseCode ? d.courseCode === course?.code : d.trainingId === course?.trainingId) || []
  const topics = remote.data?.topics.filter(topic => topic.courseCode === course?.code) || []
  const firstDocumentId = documents[0]?.id
  const firstTopicId = topics[0]?.id
  useEffect(() => {
    if (!sampleRequested || !firstDocumentId) return
    const timer = window.setTimeout(() => {
      const target = document.getElementById(firstTopicId ? 'first-lesson-topic' : 'first-document-topics')
      target?.scrollIntoView({ block: 'center' })
      target?.focus({ preventScroll: true })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [sampleRequested, firstDocumentId, firstTopicId])
  return <div className="container commerce-page commerce-detail course-detail-page"><Link className="back-link" to="/exam">بازگشت به درس‌ها<ArrowLeft size={18} aria-hidden="true"/></Link>
    <CommerceLoading {...remote} retry={remote.reload}/>
    {!remote.busy && !remote.error && !course && <EmptyState title="این درس پیدا نشد" description="از فهرست درس‌های منتشرشده انتخاب کن." action={<Link className="button button-secondary" to="/exam">دیدن درس‌ها</Link>}/>}
    {course && !remote.busy && !remote.error && <><section className="course-detail-hero">
      <CourseIcon code={course.code}/>
      <h1>{training?.title || course.title}</h1>
      <div className="commerce-tags"><AccessLabel library={library} trainingId={course.trainingId}/>{training?.includedInSubscription && <Badge tone="learning">داخل اشتراک</Badge>}</div>
    </section>
    <div className="commerce-detail-grid"><div><section className="card commerce-content"><h2>درسنامه‌ها</h2>{documents.length === 0 && <p>هنوز درس‌نامه‌ای برای این درس منتشر نشده.</p>}{documents.map((d, index) => {
      const expanded = expandedDocument === d.id || (expandedDocument === undefined && sampleRequested && index === 0)
      return <div className="course-document" key={d.id}>
        <div className="commerce-lesson">
          {index === 0 ? <h3 className="course-document-heading"><button type="button" className="course-topics-toggle" aria-expanded={expanded} aria-controls="first-document-topics" onClick={() => setExpandedDocument(expanded ? null : d.id)}><span>{d.title}</span><ChevronDown size={20} aria-hidden="true"/></button></h3> : <h3>{d.title}</h3>}
          {(library?.readableDocumentIds?.includes(d.id) ?? readable) && <Link className="button button-secondary" to={'/student/study/' + d.id}>شروع مطالعه</Link>}
        </div>
        {index === 0 && <div id="first-document-topics" tabIndex={-1} className="course-topics-reveal" data-expanded={expanded} aria-hidden={!expanded} inert={!expanded}>
          <div><div className="course-topics-body"><h4>مباحث این درس</h4>{topics.length ? <ul>{topics.map((topic, topicIndex) => <li key={topic.id} id={topicIndex === 0 ? 'first-lesson-topic' : undefined} tabIndex={-1}>{topic.title}</li>)}</ul> : <p>هنوز مبحثی برای این درس منتشر نشده.</p>}</div></div>
        </div>}
      </div>
    })}</section>
    </div>
    <aside className="card commerce-summary"><h2>دسترسی به مطالعه</h2><CommerceLoading {...catalog} retry={catalog.reload}/>{access.user && <CommerceLoading {...access} retry={access.reload}/>}
    {readable && <Notice tone="info" title={owned ? 'این منبع رو قبلاً خریده‌ای' : 'با دسترسی فعلی می‌تونی مطالعه کنی'}>{!owned && library?.hasSubscription && training?.includedInSubscription ? 'دسترسی اشتراکی در مدت اعتبار اشتراک برقرار است؛ مالکیت دائمی نیست.' : 'مجوز مطالعه فعلی از کتابخانه دریافت شده.'}<Link className="button button-primary" to="/student/content">رفتن به کتابخانه<ArrowLeft size={18}/></Link></Notice>}
    {owned && !readable && <Notice>خرید تکی این آموزش ثبت شده، اما مطالعه آن الان در دسترس نیست.<Link to="/student/content">بررسی کتابخانه</Link></Notice>}
    {subjectOffer && <div className="commerce-purchase-choice"><h3>قیمت و مدت دسترسی</h3>
      {alreadyOwned ? <p>برای این درس از قبل دسترسی داری.</p> : subjectOffer.available && subjectOffer.plans.length > 0 ?
        <CoursePurchaseOptions key={subjectOffer.subjectId} title={subjectOffer.title} plans={subjectOffer.plans}
          disabled={checkingAccess} onAdd={months =>
            add({ id: subjectOffer.subjectId, months, isPackage: false }, subjectOffer.title, [subjectOffer.subjectId])}/> :
        <p>فروش تکی این درس فعلاً در دسترس نیست.</p>}
    </div>}
    <Link className="button button-secondary public-motion-static public-hover-feedback" to={'/package?subjects=' + course.code + '#shop-' + course.code}>بازگشت به دوره ها و بسته ها</Link>
    </aside></div></>}
  </div>
}
