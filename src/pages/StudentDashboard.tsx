import { CourseIcon } from '../components/CourseIcon'
import { courseReadingProgress } from '../services/student-learning'
import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, BookOpen, CalendarDays, ChevronLeft, ClipboardCheck, Clock3, FileText, Flame, MessageSquare, Route, Target } from 'lucide-react'
import { cent, dateFa } from '../services/cent'
import { numberFa } from '../services/commerce'
import { recommendationText, recommendationTopic } from '../services/learning-presentation'
import { useAppState } from '../state/AppState'
import { LoadState, useRemote } from '../components/CentUI'
import { Badge, Card, EmptyState, Notice, ProgressBar, Skeleton } from '../components/UI'

async function latestAssessment() {
  const attempts = await cent.attempts()
  const latest = attempts[0]
  return latest ? { attempt: latest, outcome: await cent.outcome(latest.id) } : null
}
const kindLabels: Record<string, string> = { diagnostic: 'ارزیابی سطح', practice: 'تمرین مبحث', simulator: 'آزمون شبیه‌ساز' }

function BookCover({ small = false }: { small?: boolean }) {
  return <span className={`student-book-cover${small ? ' small' : ''}`} aria-hidden="true"><BookOpen/><span>ITATEST</span></span>
}

export function StudentDashboard() {
  const library = useRemote(cent.library)
  const curriculum = useRemote(cent.curriculum)
  const assessment = useRemote(latestAssessment)
  const goal = useRemote(cent.studyGoal)
  const studyActivity = useRemote(cent.studyActivity)
  const reloadLibrary = library.reload
  const reloadActivity = studyActivity.reload
  useEffect(() => {
    const refresh = () => { reloadLibrary(); reloadActivity() }
    const onVisible = () => { if (!window.document.hidden) refresh() }
    window.addEventListener('cent:study-progress', refresh)
    window.addEventListener('focus', refresh)
    window.document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('cent:study-progress', refresh)
      window.removeEventListener('focus', refresh)
      window.document.removeEventListener('visibilitychange', onVisible)
    }
  }, [reloadLibrary, reloadActivity])
  const [today, setToday] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' }))
  useEffect(() => {
    const timer = window.setInterval(() => setToday(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' })), 60000)
    return () => window.clearInterval(timer)
  }, [])
  const { user } = useAppState()
  const readingProgress = library.data && curriculum.data ? courseReadingProgress(curriculum.data, library.data) : null
  const progressError = library.error ? library : curriculum.error ? curriculum : null
  const recent = library.data?.progress.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  const document = library.data?.documents.find(document => document.id === recent?.documentId)
  const readable = document && library.data?.readableTrainingIds.includes(document.trainingId)
  const relatedCourse = document && curriculum.data?.courses.find(course => course.trainingId === document.trainingId)
  const analysis = assessment.data?.outcome.analysis
  const guidance = analysis && recommendationText(analysis.suggestedNextStep, curriculum.data)
  const priorities = analysis?.priorityTopics.map(value => ({ value, ...recommendationText(value, curriculum.data), topic: recommendationTopic(value, curriculum.data) })) || []
  const resources = library.data?.documents.slice(0, 2) || []
  const notes = library.data?.notes.reduce((sum, note) => sum + note.count, 0)
  const firstName = user?.name.trim().split(/\s+/)[0]
  const totalPages = readingProgress?.reduce((sum, course) => sum + course.totalPages, 0) ?? 0
  const pagesReached = readingProgress?.reduce((sum, course) => sum + course.pagesReached, 0) ?? 0
  const overall = totalPages ? Math.floor(100 * pagesReached / totalPages) : 0
  const examDays = goal.data?.examDate ? Math.max(0, Math.round((Date.parse(goal.data.examDate) - Date.parse(today)) / 86400000)) : null
  const documentProgress = document?.pageCount ? Math.floor(100 * Math.max(0, Math.min(document.pageCount, recent?.furthestPage ?? 0)) / document.pageCount) : 0
  const fresh = !assessment.busy && !assessment.error && !assessment.data && !library.busy && !library.error && !recent
  const activity = [
    ...(!library.error && document && recent ? [{ id: `study-${document.id}`, href: `/student/study/${document.id}`, title: `${document.title} · صفحه ${recent.lastPage}`, date: recent.updatedAt, Icon: BookOpen }] : []),
    ...(!assessment.error && assessment.data ? [{ id: assessment.data.attempt.id, href: `/student/results/${assessment.data.attempt.id}`, title: `${kindLabels[assessment.data.attempt.kind] || 'نتیجه ثبت‌شده'} · ${assessment.data.outcome.result.percentage}٪`, date: assessment.data.attempt.createdAt, Icon: ClipboardCheck }] : []),
  ].sort((a, b) => b.date.localeCompare(a.date))

  return <div className={`student-overview dashboard-redesign${fresh ? ' student-is-new' : ''}`}>
    <header className="student-greeting"><h1 id="student-welcome-title">سلام{firstName && <> <bdi>{firstName}</bdi></>}{!assessment.busy && !library.busy && (fresh ? '، خوش اومدی' : recent || assessment.data ? '، خوش برگشتی' : '')}</h1></header>

    <div className="dashboard-hero-row">
    <Card className="student-panel student-resume" data-dashboard-resume><div className="student-resume-copy">
          <div className="student-section-head"><h2><BookOpen aria-hidden="true"/> ادامه مطالعه</h2></div>
          {library.error ? <LoadState {...library} retry={library.reload}/> : library.busy && <Skeleton label="در حال دریافت محل مطالعه…" lines={3}/>}
          {library.data && !library.error && !library.busy && (document && recent ? <>

            <div className="student-resume-book"><BookCover/><div>{relatedCourse && <span className="student-subject-label">{relatedCourse.title}</span>}<h3 dir="auto">{document.title}</h3><p>آخرین مطالعه: صفحه {recent.lastPage} از {document.pageCount}</p></div></div>

            <div className="dashboard-resume-progress"><span>پیشرفت این منبع <b>{numberFa(documentProgress)}٪</b></span><ProgressBar tone="learning" label="پیشرفت این منبع" value={documentProgress}/></div>
            <Link className="button button-primary" to={`/student/study/${document.id}`}>ادامه مطالعه <ArrowLeft size={17} aria-hidden="true"/></Link>
            {!readable && <p className="student-caption">دسترسی به این منبع ممکنه به تمدید نیاز داشته باشه؛ در صفحه مطالعه می‌تونی وضعیتش رو بررسی کنی.</p>}
          </> : <div className="student-dashboard-card-empty">
            <img className="student-dashboard-card-art" src={import.meta.env.BASE_URL + 'images/student-dashboard-study.webp'} width="272" height="272" alt=""/>
            <EmptyState title={library.data.documents.length ? 'آماده‌ای اولین صفحه رو باز کنی؟' : 'اولین مطالعه‌ات از اینجا شروع می‌شه'} description={library.data.documents.length ? 'یک منبع انتخاب کن؛ دفعه بعد از همین‌جا ادامه بده.' : 'یک آموزش انتخاب کن؛ محل مطالعه‌ات اینجا در دسترس می‌مونه.'} action={<Link className="button button-secondary" to={library.data.documents.length ? '/student/content' : '/package'}>{library.data.documents.length ? 'رفتن به کتابخانه' : 'دیدن آموزش‌ها'}<ArrowLeft size={16} aria-hidden="true"/></Link>}/>
          </div>) }
</div><div className="student-resume-art" aria-hidden="true"><img src={import.meta.env.BASE_URL + 'images/student-dashboard-pisa.png'} alt=""/></div></Card>

      <Card variant="recommendation" className="student-panel student-recommendation" data-dashboard-recommendation>
        <div className="student-section-head"><h2><Target aria-hidden="true"/> قدم بعدی پیشنهادی تو</h2>{analysis && <Badge tone="recommendation">براساس آخرین نتیجه</Badge>}</div>
        <span className="student-recommendation-art" aria-hidden="true"><img src={import.meta.env.BASE_URL + 'images/student-banner-florence.png'} alt=""/></span>
        {assessment.busy || assessment.error ? <p className="student-caption">{assessment.busy ? 'در حال دریافت آخرین راهنمایی…' : 'برای دریافت پیشنهاد، آخرین نتیجه رو در بخش «آخرین نتیجه من» دوباره بارگذاری کن.'}</p> : analysis ? <>
          {curriculum.error ? <LoadState {...curriculum} retry={curriculum.reload}/> : curriculum.busy && <Skeleton label="در حال دریافت نام مباحث…" lines={2}/>}
          {analysis.status === 'FAILED' && <Notice tone="warning">راهنمایی این نتیجه کامل نشده. نتیجه ثبت‌شده‌ات رو می‌تونی در بخش «آخرین نتیجه من» ببینی.</Notice>}
          {guidance?.text && !guidance.unresolved.length ? <p dir="auto">{guidance.text}</p> : !guidance?.text ? <p>برای این نتیجه، پیشنهاد متنی در دسترس نیست. می‌تونی جزئیات نتیجه‌ات رو ببینی.</p> : null}
          <div className="student-priority-list">{priorities.map(priority => priority.topic ? <Link key={priority.value} to={`/student/practice?course=${priority.topic.courseCode}&topic=${priority.topic.id}`}><BookOpen size={18} aria-hidden="true"/><span dir="auto">{priority.text}</span><ChevronLeft size={16} aria-hidden="true"/></Link> : !priority.unresolved.length ? <span key={priority.value} dir="auto">{priority.text}</span> : null)}</div>
          <Link className="button button-primary" to="/student/content">رفتن به مطالعه <ArrowLeft size={17} aria-hidden="true"/></Link>
        </> : <><h3>از شناخت مسیرت شروع کن</h3><p>با ارزیابی سطح، مباحثی رو که به مرور نیاز دارن بشناس و قدم بعدی‌ات رو پیدا کن.</p><Link className="button button-primary" to="/diagnostic/test">شروع ارزیابی سطح <ArrowLeft size={17} aria-hidden="true"/></Link></>}
      </Card>

    </div>
    <section className="dashboard-stats" aria-label="خلاصه مسیر یادگیری">
      <div><span className="dashboard-stat-icon"><BookOpen aria-hidden="true"/></span><div><strong>{progressError ? '—' : library.busy || curriculum.busy ? '…' : `${numberFa(overall)}٪`}</strong><span>پیشرفت کل مطالعه</span><small>{!progressError && !library.busy && !curriculum.busy ? `${numberFa(pagesReached)} از ${numberFa(totalPages)} صفحه` : ' '}</small></div></div>
      <div className="dashboard-streak"><span className="dashboard-stat-icon"><Flame aria-hidden="true"/></span><div><strong>{studyActivity.busy ? '…' : studyActivity.error ? '—' : `${numberFa(studyActivity.data?.streakDays ?? 0)} روز`}</strong><span>مطالعه پشت‌سرهم</span>{studyActivity.error ? <button className="text-link" onClick={studyActivity.reload}>تلاش دوباره</button> : <small>{studyActivity.data?.studiedToday ? 'امروز هم مطالعه کردی' : 'با مطالعه امروز ادامه بده'}</small>}</div></div>
      <div><span className="dashboard-stat-icon"><ClipboardCheck aria-hidden="true"/></span><div><strong>{assessment.busy ? '…' : assessment.data && !assessment.error ? `${numberFa(assessment.data.outcome.result.percentage)}٪` : '—'}</strong><span>آخرین نتیجه آزمون</span><small>{assessment.error ? 'دریافت نشد' : assessment.data ? kindLabels[assessment.data.attempt.kind] : 'هنوز آزمونی ثبت نشده'}</small></div></div>
      <Link to="/student/profile"><span className="dashboard-stat-icon"><CalendarDays aria-hidden="true"/></span><div><strong>{goal.busy ? '…' : examDays === null ? '—' : `${numberFa(examDays)} روز`}</strong><span>تا روز آزمون</span><small>{examDays === null ? 'تنظیم تاریخ در پروفایل' : 'مدیریت هدف مطالعه'}<ChevronLeft size={13} aria-hidden="true"/></small></div></Link>
    </section>
    <div className="dashboard-insights">
      <Card className="student-panel dashboard-goal">
        <div className="student-section-head"><h2><Target aria-hidden="true"/> هدف مطالعه من</h2><Link className="text-link" to="/student/profile">ویرایش هدف <ChevronLeft size={16} aria-hidden="true"/></Link></div>
        {goal.busy ? <Skeleton label="در حال دریافت هدف مطالعه…" lines={3}/> : goal.error ? <><p className="student-caption">هدف مطالعه‌ات دریافت نشد.</p><button className="button button-secondary" onClick={goal.reload}>دوباره تلاش کن</button></> : goal.data && <>
          <div className="dashboard-goal-amount"><strong>{numberFa(goal.data.dailyPages)}</strong><span>صفحه در هر روز مطالعه</span><BookOpen aria-hidden="true"/></div>
          <div className="dashboard-goal-days" aria-label="روزهای برنامه مطالعه">{['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'].map((day, index) => <span key={day} className={goal.data!.studyDays.includes(index) ? 'selected' : ''}>{day}<small>{goal.data!.studyDays.includes(index) ? 'مطالعه' : 'آزاد'}</small></span>)}</div>
          <div className="dashboard-goal-footer"><span>هدف هفتگی <b>{numberFa(goal.data.dailyPages * goal.data.studyDays.length)} صفحه</b></span><Link className="text-link" to={document && readable ? `/student/study/${document.id}` : '/student/content'}>بریم مطالعه <ArrowLeft size={16} aria-hidden="true"/></Link></div>
        </>}
      </Card>
        <Card className="student-panel student-assessment" data-dashboard-assessment>
          <h2><ClipboardCheck aria-hidden="true"/> آخرین نتیجه من</h2>
          {assessment.error ? <LoadState {...assessment} retry={assessment.reload}/> : assessment.busy && <Skeleton label="در حال دریافت آخرین نتیجه…" lines={3}/>}
          {!assessment.busy && !assessment.error && (assessment.data ? <>
            <div className="student-result-body"><div className="student-score-ring" style={{ '--result-percentage': `${assessment.data.outcome.result.percentage}%` } as CSSProperties}><strong className="student-score">{assessment.data.outcome.result.percentage}<small>٪</small></strong><span>پاسخ صحیح</span></div><div><span className="student-result-kind">{kindLabels[assessment.data.attempt.kind] || 'نتیجه ثبت‌شده'}</span><p>{assessment.data.outcome.result.correct} پاسخ صحیح از {assessment.data.outcome.result.total} سؤال</p><small className="student-caption">{dateFa(assessment.data.attempt.createdAt)}</small></div></div>
            <Link className="button button-secondary" to={`/student/results/${assessment.data.attempt.id}`}>دیدن نتیجه <ArrowLeft size={16} aria-hidden="true"/></Link>
          </> : <div className="student-dashboard-card-empty student-first-assessment">
            <img className="student-dashboard-card-art" src={import.meta.env.BASE_URL + 'images/student-dashboard-result.webp'} width="272" height="272" alt=""/>
            <div><p>بعد از اولین ارزیابی یا تمرین، نتیجه‌ات رو اینجا می‌بینی.</p><Link className="button button-secondary" to="/diagnostic/test">شروع ارزیابی سطح <ArrowLeft size={16} aria-hidden="true"/></Link></div>
          </div>)}
        </Card>
    </div>
      <Card className="student-panel student-progress" data-dashboard-progress>
        <div className="student-section-head"><h2><Route aria-hidden="true"/> مسیر یادگیری من</h2><Link className="text-link" to="/student/content">جزئیات مطالعه <ChevronLeft size={16} aria-hidden="true"/></Link></div>
        {progressError ? <LoadState {...progressError} retry={progressError.reload}/> : (library.busy || curriculum.busy) && <Skeleton label="در حال دریافت مسیر یادگیری…" lines={4}/>}
        {readingProgress && !progressError && !library.busy && !curriculum.busy && <>
          {readingProgress.length === 0 ? <EmptyState title="هنوز درسی نخریده‌ای" description="بعد از خرید، مسیر یادگیری درس‌هات رو اینجا می‌بینی." action={<Link className="text-link" to="/package">دیدن درس‌ها</Link>}/> : <>
            <div className="student-course-progress">{readingProgress.map(course => {
              const pageSummary = `${numberFa(course.pagesReached)} از ${numberFa(course.totalPages)} صفحه`
              return <div key={course.code} className={course.pagesReached ? 'student-course assessed' : 'student-course unassessed'}>
                <div className="student-progress-label"><CourseIcon className="student-subject-icon" code={course.code}/>
                  <Link to={course.resumeDocumentId ? `/student/study/${encodeURIComponent(course.resumeDocumentId)}` : '/student/content'}>{course.title}</Link>
                </div>
                {course.totalPages > 0 ? <>
                  <Badge tone={course.pagesReached ? 'learning' : 'neutral'}>{numberFa(course.progressPercentage)}٪</Badge>
                  <ProgressBar tone="learning" label={`پیشرفت مطالعهٔ ${course.title}`} value={course.progressPercentage} valueText={pageSummary}/>
                  <small>{pageSummary}</small>
                </> : <small>صفحه‌ای برای مطالعه در دسترس نیست.</small>}
                <Link className="text-link dashboard-course-action" to={course.resumeDocumentId ? `/student/study/${encodeURIComponent(course.resumeDocumentId)}` : '/student/content'}>{course.pagesReached ? 'ادامه مطالعه' : 'شروع مطالعه'} <ArrowLeft size={16} aria-hidden="true"/></Link>
              </div>
            })}</div>
          </>}
        </>}
      </Card>
    <div className="dashboard-bottom">

        <section className="student-panel student-resources" data-dashboard-resources>
          <Link className="student-dashboard-shortcut" to="/student/content"><FileText aria-hidden="true"/><div><h2>منابع کتابخانه من</h2><p>{library.busy ? 'در حال دریافت منابع…' : library.error ? 'رفتن به کتابخانه' : resources.length ? `${library.data?.documents.length} منبع در کتابخانه` : 'منابع آموزشی منتخب در دسترس تو.'}</p></div><span><ArrowLeft size={17} aria-hidden="true"/></span></Link>
          {!library.busy && !library.error && resources.length > 0 && <div className="student-resource-list">{resources.map(resource => <Link to={`/student/study/${resource.id}`} key={resource.id}><BookCover small/><span><b dir="auto">{resource.title}</b><small>{resource.pageCount} صفحه · {library.data?.readableTrainingIds.includes(resource.trainingId) ? 'در دسترس برای مطالعه' : 'بررسی دسترسی'}</small></span><ChevronLeft size={18} aria-hidden="true"/></Link>)}</div>}
        </section>
        <section className="student-panel student-notes-link">
          <Link className="student-dashboard-shortcut" to="/student/notes"><MessageSquare aria-hidden="true"/><div><h2>یادداشت‌های من</h2><p>{notes ? `${notes} یادداشت ثبت‌شده برای مرور داری.` : 'نکته‌ها رو کنار هر صفحه بنویس.'}</p></div><span>دیدن یادداشت‌ها<ArrowLeft size={17} aria-hidden="true"/></span></Link>
        </section>

      {(activity.length > 0 || library.error || assessment.error) && <section className="student-recent" aria-labelledby="student-recent-title"><h2 id="student-recent-title"><Clock3 aria-hidden="true"/> آخرین فعالیت‌های ثبت‌شده</h2>
        {activity.length > 0 && <ol>{activity.map(({ id, href, title, date, Icon }) => <li key={id}><Icon size={17} aria-hidden="true"/><Link to={href} dir="auto">{title}</Link><time dateTime={date}>{dateFa(date)}</time></li>)}</ol>}
        {(library.error || assessment.error) && <p className="student-caption">فعالیت‌ها کامل دریافت نشدن؛ بخش‌های بالا رو دوباره بررسی کن.</p>}
      </section>}
    </div>
  </div>
}
