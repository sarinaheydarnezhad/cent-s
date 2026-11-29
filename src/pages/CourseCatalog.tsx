import { assessmentPath } from '../services/learning-presentation'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ChevronLeft } from 'lucide-react'
import { cent } from '../services/cent'
import { useRemote, LoadState } from '../components/CentUI'
import { EmptyState } from '../components/UI'
import { useCommerceAccess } from '../services/useCommerceAccess'
import { ownsTraining, numberFa } from '../services/commerce'
import { AccessLabel, CommerceLoading, OnlineAccessNotice } from '../components/CommerceUI'
import { CourseIcon } from '../components/CourseIcon'
import { Badge, Notice } from '../components/UI'
import { durationLabel, payablePrice, subjectsApi, toman } from '../services/subjects'

const courseOrder = new Map(['math', 'logic', 'biology', 'physics', 'chemistry', 'reading'].map((code, index) => [code, index]))

export function CourseCatalog({ excludeTrainingIds = [] }: { excludeTrainingIds?: string[] }) {
  const remote = useRemote(cent.curriculum)
  const curriculum = remote.data
  const courses = curriculum?.courses.filter(course => !excludeTrainingIds.includes(course.trainingId))
    .sort((a, b) => (courseOrder.get(a.code) ?? courseOrder.size) - (courseOrder.get(b.code) ?? courseOrder.size))

  return <><LoadState {...remote} retry={remote.reload}/>
    {curriculum?.courses.length === 0 && <EmptyState title="هنوز درسی منتشر نشده" description="پس از ورود منابع آموزشی، درس‌ها و فصل‌ها اینجا نمایش داده می‌شوند."/>}
    {curriculum && !!courses?.length && <div className="course-link-grid">{courses.map(course => {
      const chapters = curriculum.chapters.filter(ch => ch.courseCode === course.code)
      const topics = curriculum.topics.filter(t => t.courseCode === course.code)
      const documents = curriculum.documents.filter(d => d.trainingId === course.trainingId)
      return <article data-course={course.code} key={course.code}>
        <Link className="course-link-card" to={`/courses/${course.code}`}>
          <CourseIcon code={course.code}/>
          <h3>{course.title}</h3>
          <p>{numberFa(documents.length)} درس‌نامه · {numberFa(chapters.length)} فصل · {numberFa(topics.length)} مبحث</p>
          <ChevronLeft className="course-link-arrow" size={20} aria-hidden="true"/>
        </Link>
      </article>
    })}</div>}
  </>
}

export function CourseDetails() {
  const { code } = useParams()
  const remote = useRemote(cent.curriculum)
  const catalog = useRemote(cent.catalog)
  const subjects = useRemote(subjectsApi.catalog)
  const access = useCommerceAccess()
  const course = remote.data?.courses.find(c => c.code === code)
  const training = catalog.data?.trainings.find(t => t.id === course?.trainingId)
  const library = access.busy || access.error ? null : access.library
  const readable = !!course && !!library?.readableTrainingIds.includes(course.trainingId)
  const owned = ownsTraining(library, course?.trainingId)
  const subjectOffer = subjects.data?.subjects.find(s => s.subjectId === code)
  const documents = remote.data?.documents.filter(d => d.trainingId === course?.trainingId) || []
  const chapters = remote.data?.chapters.filter(c => c.courseCode === course?.code) || []
  return <div className="container commerce-page commerce-detail course-detail-page"><Link className="back-link" to="/exam">بازگشت به درس‌ها<ArrowLeft size={18} aria-hidden="true"/></Link>
    <CommerceLoading {...remote} retry={remote.reload}/>
    {!remote.busy && !remote.error && !course && <EmptyState title="این درس پیدا نشد" description="از فهرست درس‌های منتشرشده انتخاب کن." action={<Link className="button button-secondary" to="/exam">دیدن درس‌ها</Link>}/>}
    {course && !remote.busy && !remote.error && <><section className="course-detail-hero">
      <CourseIcon code={course.code}/>
      <div>
        <h1>{training?.title || course.title}</h1>
        <p className="course-detail-counts">{numberFa(documents.length)} درس‌نامه · {numberFa(chapters.length)} فصل</p>
        <div className="commerce-tags"><AccessLabel library={library} trainingId={course.trainingId}/>{training?.includedInSubscription && <Badge tone="learning">داخل اشتراک</Badge>}</div>
        {training?.description && <p>{training.description}</p>}
        <div className="commerce-actions"><Link className="button button-primary course-action" to={assessmentPath(remote.data, course.code)}>تعیین سطح این درس</Link><Link className="button button-secondary" to={'/student/practice?course=' + course.code}>تمرین این درس</Link></div>
      </div>
    </section>
    <div className="commerce-detail-grid"><div><section className="card commerce-content"><h2>درس‌نامه‌های منبع</h2>{documents.length === 0 && <p>هنوز درس‌نامه‌ای برای این درس منتشر نشده.</p>}{documents.map(d => <div className="commerce-lesson" key={d.id}><div><h3>{d.title}</h3><p>{numberFa(d.pageCount)} صفحه یا بخش مطالعه</p></div>{readable && <Link className="button button-secondary" to={'/student/study/' + d.id}>شروع مطالعه</Link>}</div>)}</section>
    <section className="card commerce-content"><h2>فصل‌ها و مهارت‌ها</h2>{chapters.map(ch => <details className="commerce-chapter" key={ch.id}><summary>{ch.title}</summary>{remote.data!.topics.filter(t => t.chapterId === ch.id).map(t => <div className="commerce-lesson" key={t.id}><div><h3>{t.title}</h3><p>{numberFa(t.questionCount)} سؤال</p></div><Link className="text-link" to={assessmentPath(remote.data, course.code, t.id)}>سنجش این مبحث</Link></div>)}</details>)}</section></div>
    <aside className="card commerce-summary"><h2>دسترسی به مطالعه</h2><CommerceLoading {...catalog} retry={catalog.reload}/>{access.user && <CommerceLoading {...access} retry={access.reload}/>}
    {readable && <Notice tone="info" title={owned ? 'این منبع رو قبلاً خریده‌ای' : 'با دسترسی فعلی می‌تونی مطالعه کنی'}>{!owned && library?.hasSubscription && training?.includedInSubscription ? 'دسترسی اشتراکی در مدت اعتبار اشتراک برقرار است؛ مالکیت دائمی نیست.' : 'مجوز مطالعه فعلی از کتابخانه دریافت شده.'}<Link className="button button-primary" to="/student/content">رفتن به کتابخانه<ArrowLeft size={18}/></Link></Notice>}
    {owned && !readable && <Notice>خرید تکی این آموزش ثبت شده، اما مطالعه آن الان در دسترس نیست.<Link to="/student/content">بررسی کتابخانه</Link></Notice>}
    <CommerceLoading {...subjects} retry={subjects.reload}/>
    {subjectOffer && <div className="commerce-purchase-choice"><h3>قیمت و مدت دسترسی</h3>
      {subjectOffer.available && subjectOffer.plans.length > 0 ?
        <ul className="commerce-intervals">{subjectOffer.plans.map(plan => <li key={plan.months}>
          <span>{durationLabel(plan.months)}</span>
          {plan.salePriceRial !== null && <del>{toman(plan.priceRial)}</del>}
          <strong>{toman(payablePrice(plan))}</strong>
        </li>)}</ul> : <p>فروش تکی این درس فعلاً در دسترس نیست.</p>}
      <Link className="button button-primary" to={'/package?subjects=' + code + '#shop-' + code}>دیدن دوره‌ها و بسته‌ها</Link>
    </div>}
    <OnlineAccessNotice/></aside></div></>}
  </div>
}
