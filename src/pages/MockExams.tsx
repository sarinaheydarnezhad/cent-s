import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ChartNoAxesColumn, ChevronLeft, ChevronRight, ClipboardCheck, FileText, Flag, FlaskConical, ListChecks, LockKeyhole, LogOut, MessageSquareCheck, Play, RotateCcw, ShoppingCart, TicketCheck } from 'lucide-react'
import { useAppState } from '../state/AppState'
import { LoadState, useRemote } from '../components/CentUI'
import { ProtectedQuestions } from '../components/ProtectedQuestions'
import { QuestionFigure } from '../components/QuestionFigure'
import { CourseIcon } from '../components/CourseIcon'
import { Dialog } from '../components/Dialog'
import { ExamPurchase } from '../components/ExamPurchase'
import { Badge, Button, Card, Notice } from '../components/UI'
import { examKinds, mockExams, mockStorage, MockSession, terminalMock, type MockContent, type MockCounts, type MockReview, type MockSection, type MockState } from '../services/mock-exams'
import { cent, courseTitle, dateFa, type CourseDirectory } from '../services/cent'
import { toman } from '../services/subjects'
import { ExamAgreement, ExamLanguages, ExamWorkspace, examPreference, examSubject, examTime, saveExamPreference, useExamLanguage, type ExamText, type ExamLanguage } from './MockExamFlow'

const examNumber = new Intl.NumberFormat('fa-IR')
const examName = new Intl.Collator('fa-IR', { numeric: true })

function useExamDetails(examId: string | undefined) {
  const load = useCallback(async () => {
    if (!examId) return null
    const configuration = await mockExams.configuration(examId)
    const access = await mockExams.access(examId)
    return { configuration, access }
  }, [examId])
  return useRemote(load)
}

export function MockExamsPage() {
  const paymentStatus = useRemote(cent.status)
  const noPayment = paymentStatus.data?.payments === 'NO_PAYMENT'
  const versions = useRemote(mockExams.versions)
  const courses = useRemote(cent.courses)
  const [selectedId, setSelectedId] = useState<string>()
  const [busy, setBusy] = useState(false)
  const visible = versions.data?.versions
    .filter(v => v.availableForNewStarts && v.kind !== 'diagnostic')
    .sort((a, b) => examName.compare(b.label, a.label)) ?? []
  const selected = visible.find(version => version.examVersionId === selectedId) ??
    visible.find(version => !version.packageOnly || version.packageLocked === false) ?? visible[0]
  const examId = selected?.examVersionId
  const details = useExamDetails(examId)
  const current = details.data?.configuration.examVersionId === examId ? details.data : null
  const { configuration, access } = current ?? {}
  const packageLocked = !!(configuration?.packageOnly ?? selected?.packageOnly) &&
    (current ? !access?.packageAttemptId : selected?.packageLocked !== false)
  const paid = (configuration?.priceRial ?? 0) > 0
  const attemptCredit = access?.packageAttemptId ?? (configuration?.packageOnly ? null : access?.orderId)
  const latestResult = access?.latestResultAttemptId
  function selectExam(id: string) {
    if (busy || id === examId) return
    setSelectedId(id)
  }
  return <div className="assessment-page student-my-exams">
    <Card className="assessment-panel student-exam-picker">
      <h1 className="student-exam-title"><span className="student-exam-icon"><ClipboardCheck aria-hidden="true"/></span>انتخاب آزمون</h1>
      <LoadState {...versions} retry={versions.reload}/>
      {visible.length > 0 && <div className="student-exam-options">{visible.map(v => <button type="button" className="student-exam-option" key={v.examVersionId}
        disabled={busy} aria-label={v.label} aria-describedby={`exam-version-${v.examVersionId}-badges`}
        aria-pressed={examId === v.examVersionId} onClick={() => selectExam(v.examVersionId)}>
        <span className="student-exam-option-name"><ListChecks size={22} aria-hidden="true"/><strong dir="auto">{v.label}</strong></span>
        <span className="student-exam-badges" id={`exam-version-${v.examVersionId}-badges`}>
          <Badge tone="neutral"><FlaskConical size={16} aria-hidden="true"/>{examKinds[v.kind ?? 'simulator']}</Badge>
          {v.packageOnly ? (v.examVersionId === examId ? packageLocked : v.packageLocked !== false)
            ? <Badge tone="warning"><LockKeyhole size={16} aria-hidden="true"/>قفل است · نیاز به بسته آموزشی</Badge>
            : <Badge><TicketCheck size={16} aria-hidden="true"/>دسترسی از بسته آموزشی</Badge> :
            v.subscriptionOnly ? <Badge><TicketCheck size={16} aria-hidden="true"/>مشمول اشتراک</Badge> :
            (v.priceRial ?? 0) > 0 ? <Badge><ShoppingCart size={16} aria-hidden="true"/>خرید تک‌آزمون</Badge> : v.kind && <Badge>رایگان</Badge>}
        </span>
      </button>)}</div>}
      {versions.data && visible.length === 0 && <p>آزمونی برای شروع در دسترس نیست. تلاش‌های قبلی را در تاریخچه ببینید.</p>}
      {examId && !configuration && <LoadState busy={details.busy} error={details.error} retry={details.reload}/>}
      {packageLocked && <div className="student-exam-entry student-exam-entry-locked">
        <Notice tone="warning">برای شرکت در این آزمون، بستهٔ شامل آن را خریداری کنید.</Notice>
        <Link className="button button-primary" to="/package#store-packages">مشاهده بسته‌های آموزشی</Link>
        {access?.activeAttemptId && <Link className="button button-secondary" to={`/student/mock-exams/${access.activeAttemptId}`}>ادامه آزمون</Link>}
        {latestResult && <Link className="button button-secondary" to={`/student/mock-exams/${latestResult}/result`}>آخرین نتیجه</Link>}
      </div>}
      {configuration && !packageLocked && <section className="student-exam-configuration" aria-label="شرایط آزمون">
        <div className="student-exam-detail">
          <h2 className="student-exam-title"><span className="student-exam-icon"><FileText aria-hidden="true"/></span><span dir="auto">{configuration.label}</span></h2>
          <ol className="student-exam-sections" role="list">
            {configuration.sections.map((s, index) => <li key={s.sectionKey}>
              <CourseIcon className="assessment-subject-icon" code={s.subjectId}/>
              <div>
                <strong>{examNumber.format(index + 1)}. {courseTitle(courses.data, s.subjectId)}</strong>
                <span>{examNumber.format(s.questionCount)} سؤال · {examNumber.format(s.durationSeconds / 60)} دقیقه</span>
              </div>
            </li>)}
          </ol>
          <ul className="student-exam-rules">
            <li>هر سؤال یک پاسخ صحیح دارد.</li>
            <li>هر بخش زمان مستقل دارد؛ بازگشت به بخش بسته‌شده و انتقال زمان باقی‌مانده ممکن نیست.</li>
            <li>با پایان زمان، بخش بعدی آغاز می‌شود. هنگام خروج از صفحه، زمان متوقف می‌شود و با بازگشت ادامه پیدا می‌کند.</li>
            <li>برای هر پاسخ منتظر تأیید ذخیره بمانید. پاسخ تأییدنشده را دوباره ثبت کنید.</li>
            <li>پاسخ صحیح {examNumber.format(Number(configuration.scoring.correct))}، نادرست {examNumber.format(Number(configuration.scoring.incorrect))} و بدون پاسخ {examNumber.format(Number(configuration.scoring.unanswered))} امتیاز دارد. کلید و توضیح پس از پایان آزمون نمایش داده می‌شوند.</li>
          </ul>
          <div className="student-exam-entry">
            {!configuration.availableForNewStarts && <Notice tone="warning">شروع این نسخه تا تأیید محتوا، دسترسی و آماده‌سازی سرویس فعال نیست.</Notice>}
            {paid && !latestResult && !attemptCredit && (noPayment ? <p>فعال‌سازی دسترسی بدون پرداخت</p> :
              <p>هزینه دسترسی به آزمون{' '}{configuration.discountPriceRial && <><del>{toman(configuration.priceRial!)}</del>{' '}</>}
                <strong>{toman(configuration.discountPriceRial ?? configuration.priceRial!)}</strong></p>)}
            {access?.activeAttemptId ? <Link className="button button-primary" to={`/student/mock-exams/${access.activeAttemptId}`}>ادامه آزمون</Link>
              : latestResult ? <Link className="button button-primary"
                to={`/student/mock-exams/before/${encodeURIComponent(configuration.examVersionId)}?retake=${encodeURIComponent(latestResult)}`}>
                <RotateCcw size={18} aria-hidden="true"/>شرکت دوباره در آزمون
              </Link>
              : paid && !attemptCredit ? access?.canPurchase === false
                ? <Notice tone="warning">فروش تک‌آزمون در دسترس نیست.</Notice>
                : <ExamPurchase key={configuration.examVersionId} examId={configuration.examVersionId}
                  priceRial={configuration.discountPriceRial ?? configuration.priceRial!} noPayment={noPayment} onPaying={setBusy} repeatable/>
              : <>
                {attemptCredit && <Notice>{access?.packageAttemptId ? 'تا پایان اعتبار بسته می‌توانید چند بار در آزمون شرکت کنید.' : 'دسترسی به آزمون و تلاش‌های مجدد فعال است.'}</Notice>}
                {configuration.availableForNewStarts && <Link className="button button-primary" to={`/student/mock-exams/before/${encodeURIComponent(configuration.examVersionId)}`}><Play size={18} aria-hidden="true"/>شروع آزمون</Link>}
              </>}
            {latestResult && <Link className="button button-secondary" to={`/student/mock-exams/${latestResult}/result`}>آخرین نتیجه</Link>}
          </div>
        </div>
        <div className="student-exam-art" aria-hidden="true"><div className="student-exam-illustration"/></div>
      </section>}
    </Card><MockHistory/>
  </div>
}

export function MockHistory() {
  const remote = useRemote(mockExams.history)
  const [extra, setExtra] = useState<MockState[]>([])
  const [cursor, setCursor] = useState<string | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const next = cursor === undefined ? remote.data?.nextCursor : cursor
  const rows = [...new Map([...(remote.data?.items || []), ...extra].map(row => [row.attemptId, row])).values()]
  async function more() {
    if (!next) return
    setBusy(true); setError('')
    try { const page = await mockExams.history(next); setExtra(previous => [...previous, ...page.items]); setCursor(page.nextCursor) }
    catch { setError('دریافت ادامه تاریخچه ممکن نشد؛ دوباره تلاش کنید.') } finally { setBusy(false) }
  }
  return <section className="card assessment-panel"><h2>تاریخچه آزمون‌ها</h2>
    <LoadState {...remote} retry={remote.reload}/>{error && <Notice tone="error">{error}</Notice>}
    {remote.data && rows.length === 0 && <p>هنوز آزمونی شروع نکرده‌اید.</p>}
    {rows.map(row => <article className="assessment-breakdown" key={row.attemptId}><p>{row.label || row.examVersionId} · {terminalMock(row) ? (row.status === 'EXPIRED' ? 'پایان زمان' : 'پایان‌یافته') : 'در حال انجام'} {row.effectiveEndedAt && dateFa(row.effectiveEndedAt)}</p><Link className="button button-secondary" to={`/student/mock-exams/${row.attemptId}${terminalMock(row) ? '/result' : ''}`}>{terminalMock(row) ? 'مشاهده نتیجه' : 'ادامه آزمون'}</Link></article>)}
    {next && <Button variant="secondary" disabled={busy} onClick={() => void more()}>تاریخچه بیشتر</Button>}
  </section>
}

export function MockAttemptPage() {
  const { id = '' } = useParams()
  const { user } = useAppState()
  return user ? <MockAttempt key={`${user.id}:${id}`} owner={user.id} id={id}/> : null
}

function MockAttempt({ owner, id }: { owner: string; id: string }) {
  const courses = useRemote(cent.courses)
  const { language, t, changeLanguage } = useExamLanguage()
  const controller = useMemo(() => new MockSession(owner, id, mockStorage), [owner, id])
  const view = useSyncExternalStore(controller.subscribe, controller.snapshot)
  const [, tick] = useState(0)
  const [online, setOnline] = useState(navigator.onLine)
  const [leaving, setLeaving] = useState(false)
  const [present, setPresent] = useState(false)
  const [presenceError, setPresenceError] = useState(false)
  const [presenceRetry, retryPresence] = useState(0)
  const large = examPreference('cent:exam-large-text') === 'true'
  const navigate = useNavigate()
  useEffect(() => {
    let active = true
    let lease: string | null = null
    let running = false
    let focused = document.hasFocus()
    const pause = (token: string) => void mockExams.presence(id, token, 'pause').catch(() => {})
    function leave() {
      if (lease) pause(lease)
      lease = null
      running = false
      controller.setPresence(null)
      if (active) setPresent(false)
    }
    async function enter() {
      if (!active || lease || !focused || document.hidden || !navigator.onLine) return
      const token = crypto.randomUUID()
      lease = token
      setPresenceError(false)
      try {
        await mockExams.presence(id, token, 'resume')
        if (lease !== token) { pause(token); return }
        controller.setPresence(token)
        running = true
        await controller.refresh()
        if (lease === token) setPresent(true)
      } catch {
        if (lease !== token) { pause(token); return }
        leave()
        setPresenceError(true)
      }
    }
    void Promise.resolve().then(enter)
    const timer = window.setInterval(() => tick(value => value + 1), 250)
    const poll = window.setInterval(() => { if (running) void controller.refresh() }, 5000)
    const reconnect = () => { setOnline(navigator.onLine); void enter() }
    const focus = () => { focused = true; reconnect() }
    const blur = () => { focused = false; leave() }
    const offline = () => { setOnline(false); leave() }
    const visible = () => { if (document.hidden) leave(); else reconnect() }
    window.addEventListener('online', reconnect); window.addEventListener('offline', offline)
    window.addEventListener('focus', focus); window.addEventListener('blur', blur)
    window.addEventListener('pagehide', leave); window.addEventListener('pageshow', reconnect)
    document.addEventListener('visibilitychange', visible)
    return () => {
      active = false; leave()
      clearInterval(timer); clearInterval(poll)
      window.removeEventListener('online', reconnect); window.removeEventListener('offline', offline)
      window.removeEventListener('focus', focus); window.removeEventListener('blur', blur)
      window.removeEventListener('pagehide', leave); window.removeEventListener('pageshow', reconnect)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [controller, id, presenceRetry])
  const state = view.state
  const remaining = controller.remaining()
  const section = state?.activeSection
  const expiredSectionId = remaining === 0 ? section?.sectionId : undefined
  useEffect(() => {
    if (!expiredSectionId || !online || !present) return
    void controller.refresh()
    // Retry promptly if a request is still in flight or the server has yet to advance.
    const retry = window.setInterval(() => void controller.refresh(), 1000)
    return () => window.clearInterval(retry)
  }, [controller, expiredSectionId, online, present])
  const blocked = !present || !!state?.pausedAt || view.busy || !!view.pending || !online || remaining === 0 || !!view.error
  const restartTiming = () => { setPresent(false); retryPresence(value => value + 1) }
  if (state && terminalMock(state)) return <Navigate to={`/student/mock-exams/${id}/result`} replace/>

  return <ExamWorkspace lang={language} className={`exam-attempt${large ? ' exam-large-text' : ''}`}>
    <header className="exam-attempt-header">
      <div className="exam-attempt-title"><ClipboardCheck aria-hidden="true"/><h1>{section ? examSubject(courses.data, section.subjectId, language) : state?.label || t.sections}</h1></div>
      {section && <div className="exam-clock" role="timer" aria-label={t.remaining}><span>{t.remaining}</span><strong>{examTime(remaining)}</strong></div>}
      <div className="exam-header-actions">
        <ExamLanguages lang={language} change={changeLanguage}/>
        <Button variant="secondary" onClick={() => setLeaving(true)}><LogOut size={18} aria-hidden="true"/>{t.exit}</Button>
      </div>
    </header>
    {(!online || presenceError || view.error || view.pending || section && !remaining) && <div className="exam-attempt-feedback">
      {!online && <Notice tone="warning" live="assertive">{t.offline}</Notice>}
      {presenceError && <Notice tone="error" live="assertive">{t.resumeError}</Notice>}
      {view.error && <Notice tone="error" live="assertive">{view.error}</Notice>}
      {view.pending && <Notice tone="warning">{t.pending} <Button variant="secondary" disabled={view.busy || !online || !present} onClick={() => void controller.retry()}>{t.retry}</Button></Notice>}
      {(presenceError || view.error) && <Button variant="secondary" disabled={view.busy || !online} onClick={restartTiming}>{t.refresh}</Button>}
      {!view.error && !view.pending && section && !remaining && <Button variant="secondary" disabled={view.busy || !online || !present} onClick={() => void controller.refresh()}>{t.waiting}</Button>}
    </div>}
    <span className="sr-only" role="status">{view.acknowledgment}</span>
    {!section && !view.error && !presenceError && <LoadState busy={view.busy || !state} error="" retry={restartTiming}/>}
    {state && section && <MockActiveSection key={section.sectionId} state={state} section={section} content={view.content} owner={owner}
      courses={courses.data} language={language} t={t} remaining={remaining} blocked={blocked} controller={controller}/>}
    {leaving && <Dialog open title={t.leave} onClose={() => setLeaving(false)}
      actions={<><Button variant="secondary" onClick={() => setLeaving(false)}>{t.cancel}</Button><Button onClick={() => navigate('/student/mock-exams', { replace: true })}>{t.exit}</Button></>}>
      <p>{t.continues}</p>
    </Dialog>}
  </ExamWorkspace>
}

function MockActiveSection({ state, section, content, owner, courses, language, t, remaining, blocked, controller }: {
  state: MockState; section: MockSection; content: MockContent | null; owner: string; courses: CourseDirectory | null
  language: ExamLanguage; t: ExamText; remaining: number; blocked: boolean; controller: MockSession
}) {
  const storageKey = `cent:mock-position:${owner}:${state.attemptId}`
  const [selected, setSelected] = useState(() => {
    const saved = examPreference(storageKey)
    return saved?.startsWith(section.sectionId + ':') ? saved.slice(section.sectionId.length + 1) : null
  })
  const [confirming, setConfirming] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const rail = useRef<HTMLElement>(null)
  const activeSection = useRef<HTMLLIElement>(null)
  const pane = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const questions = content?.questions ?? []
  const found = selected ? questions.findIndex(question => question.questionId === selected) : -1
  const index = found >= 0 ? found : Math.max(0, questions.findIndex(question => question.selectedOptionId === null))
  const questionId = questions[index]?.questionId
  const final = section.order === state.sections.length
  const unanswered = questions.filter(question => question.selectedOptionId === null).length
  const updateScroll = useCallback(() => {
    const element = pane.current
    setHasMore(!!element && element.scrollHeight - element.scrollTop - element.clientHeight > 2)
  }, [])

  useEffect(() => {
    const sidebar = rail.current
    const row = activeSection.current
    if (!sidebar || !row) return
    const offset = row.getBoundingClientRect().top - sidebar.getBoundingClientRect().top
    if (offset >= sidebar.clientHeight || offset + row.offsetHeight > sidebar.clientHeight) sidebar.scrollTop += offset
  }, [questions.length])

  useEffect(() => {
    const element = pane.current
    if (!element || !questionId) return
    element.scrollTop = 0
    heading.current?.focus({ preventScroll: true })
    const observer = new ResizeObserver(updateScroll)
    observer.observe(element)
    if (body.current) observer.observe(body.current)
    return () => observer.disconnect()
  }, [questionId, updateScroll])

  function goTo(next: number) {
    const question = questions[next]
    if (!question) return
    setSelected(question.questionId)
    saveExamPreference(storageKey, `${section.sectionId}:${question.questionId}`)
  }

  return <div className="exam-attempt-layout">
    <aside ref={rail} className="exam-section-rail" aria-label={t.sections}>
      <h2>{t.sections}</h2>
      <ol className="exam-section-list">{state.sections.map(item => {
        const active = item.sectionId === section.sectionId
        const status = active ? 'active' : item.order < section.order ? 'closed' : 'upcoming'
        return <li key={item.sectionId} ref={active ? activeSection : undefined} data-state={status} aria-current={active ? 'step' : undefined}>
          <div className="exam-section-name"><strong>{examSubject(courses, item.subjectId, language)}</strong><span>{active ? t.current : status === 'closed' ? t.completed : t.upcoming}</span></div>
          {active && <div className="exam-section-controls">
            <nav className="exam-question-grid" aria-label={t.question}>
              {questions.map((question, position) => <Button key={question.questionId} variant={index === position ? 'primary' : 'secondary'}
                data-saved={question.selectedOptionId !== null} aria-current={index === position ? 'step' : undefined}
                aria-label={`${t.question} ${position + 1}: ${question.selectedOptionId === null ? t.unmarked : t.answered}`}
                onClick={() => goTo(position)}>{position + 1}</Button>)}
            </nav>
            <Button className={final ? 'exam-submit' : 'exam-end-section'} variant={final ? 'primary' : 'secondary'}
              disabled={blocked || !questions.length} onClick={() => setConfirming(true)}>{final ? t.submit : t.end}{final && <Flag size={19} aria-hidden="true"/>}</Button>
          </div>}
        </li>
      })}</ol>
    </aside>
    <section className="exam-question-panel" aria-label={t.question}>
      <header className="exam-question-toolbar">
        <Button variant="secondary" disabled={index === 0} onClick={() => goTo(index - 1)} aria-label={t.previous}><ChevronLeft aria-hidden="true"/></Button>
        <span>{t.question} <strong>{questionId ? String(index + 1).padStart(2, '0') : '—'}</strong> / {section.questionCount}</span>
        <Button variant="secondary" disabled={index >= questions.length - 1} onClick={() => goTo(index + 1)} aria-label={t.following}><ChevronRight aria-hidden="true"/></Button>
      </header>
      <div ref={pane} className="exam-question-scroll" tabIndex={0} aria-label={t.question} onScroll={updateScroll}>
        <div ref={body}>{content && questionId ? <MockQuestionView content={content} index={index} blocked={blocked} heading={heading} labels={t}
          answer={option => { setSelected(questionId); saveExamPreference(storageKey, `${section.sectionId}:${questionId}`); void controller.send('answer', questionId, option) }}/>
          : <LoadState busy={!content} error="" retry={() => void controller.refresh()}/>}</div>
      </div>
      {hasMore && <div className="exam-scroll-hint">{t.scroll}</div>}
    </section>
    {confirming && <SectionConfirmation t={t} final={final} remaining={remaining} blocked={blocked} unanswered={unanswered}
      cancel={() => setConfirming(false)} confirm={() => { setConfirming(false); void controller.send(final ? 'complete' : 'advance') }}/>}
  </div>
}

function SectionConfirmation({ t, final, remaining, blocked, unanswered, cancel, confirm }: {
  t: ExamText; final: boolean; remaining: number; blocked: boolean; unanswered: number; cancel: () => void; confirm: () => void
}) {
  const [checks, setChecks] = useState([false, false, false])
  const labels = [final ? t.submitCheck : t.sectionCheck, t.forfeit, `${t.unanswered}: ${unanswered}`]
  return <Dialog open title={final ? t.submitTitle : t.end} titleIcon={<MessageSquareCheck aria-hidden="true"/>} onClose={cancel}
    actions={<><Button variant="secondary" onClick={cancel}>{t.cancel}</Button><Button className={final ? 'exam-submit' : undefined}
      disabled={blocked || checks.some(value => !value)} onClick={confirm}>{t.confirm}</Button></>}>
    <div className="exam-confirm-checks">{labels.map((label, index) => <ExamAgreement key={index} checked={checks[index]}
      onChange={() => setChecks(values => values.map((value, position) => index === position ? !value : value))}>{label}</ExamAgreement>)}</div>
    <p className="exam-modal-time"><strong>{t.running}</strong> <span role="timer">{examTime(remaining)}</span></p>
  </Dialog>
}

export function MockQuestionView({ content, index, blocked, answer, heading, labels }: {
  content: MockContent; index: number; blocked: boolean; answer: (option: string | null) => void
  heading?: React.RefObject<HTMLHeadingElement | null>; labels?: Pick<ExamText, 'answers' | 'clear'>
}) {
  const q = content.questions[index]
  if (!q) return <Notice tone="error">سؤال دریافت نشد؛ همگام‌سازی را دوباره انجام دهید.</Notice>
  const passage = q.passageSnapshotId ? content.passages.find(p => p.passageSnapshotId === q.passageSnapshotId) : null
  if ((q.passageSnapshotId && !passage) || (q.media && !q.media.trimStart().startsWith("<svg")) || passage?.media || (content.bankExam ? q.options.length < 2 : q.options.length !== 5) || new Set(q.options.map(o => o.id)).size !== q.options.length) return <Notice tone="error">متن یا رسانه لازم برای این سؤال دریافت نشده است. دوباره همگام‌سازی کنید.</Notice>
  return <Card className="assessment-question">{!labels && <p>سؤال {index + 1} از {content.questions.length}</p>}<ProtectedQuestions attemptId={content.attemptId}>{passage && <section className="exam-question-passage" lang="en" dir="ltr" aria-label={labels ? 'Reading passage' : 'متن مرتبط با سؤال'}>{passage.text.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}</section>}
    <h2 ref={heading} tabIndex={-1} dir="auto">{q.stem}</h2><QuestionFigure imageFile={q.imageFile} figureSvg={q.figureSvg ?? q.media}/><div className="options-list" role="group" aria-label={labels?.answers ?? 'گزینه‌های پاسخ'} lang="en" dir="ltr">{q.options.map((o, i) => <button type="button" key={o.id} className={`option ${q.selectedOptionId === o.id ? 'selected' : ''}`} aria-pressed={q.selectedOptionId === o.id} disabled={blocked} onClick={() => answer(o.id)}><span>{String.fromCharCode(65 + i)}</span><bdi>{o.text}</bdi></button>)}</div><Button variant="secondary" disabled={blocked || q.selectedOptionId === null} onClick={() => answer(null)}>{labels?.clear ?? 'پاک‌کردن پاسخ'}</Button></ProtectedQuestions>
  </Card>
}

export function MockResultPage() {
  const { id = '' } = useParams()
  return <MockResult key={id} id={id}/>
}

function MockResult({ id }: { id: string }) {
  const courses = useRemote(cent.courses)
  const { language, t, changeLanguage } = useExamLanguage()
  const fetchResult = useCallback(() => mockExams.result(id), [id])
  const result = useRemote(fetchResult)
  const [showReview, setShowReview] = useState(false)
  const fetchReview = useCallback(async () => showReview ? mockExams.review(id) : null, [id, showReview])
  const review = useRemote(fetchReview)
  const cells = (counts: MockCounts) => <><td>{counts.correctCount}</td><td>{counts.incorrectCount}</td><td>{counts.unansweredCount}</td><td>{counts.rawScore ?? '—'}</td></>
  return <ExamWorkspace lang={language}>
    <article className="exam-sheet exam-results">
      <header className="exam-sheet-header">
        <div className="exam-attempt-title"><ChartNoAxesColumn aria-hidden="true"/><h1>{showReview ? t.review : t.results}</h1></div>
        <ExamLanguages lang={language} change={changeLanguage}/>
      </header>
      {showReview ? <section className="exam-result-review" dir="rtl" lang="fa"><LoadState {...review} retry={review.reload}/>
        {review.data && <MockReviewView review={review.data} courses={courses.data}/>}</section> : <>
        <LoadState {...result} retry={result.reload}/>
        {result.data?.status === 'EXPIRED' && <Notice tone="info">{t.timeExpired}</Notice>}
        {result.data && <div className="exam-results-table"><table>
          <thead><tr><th scope="col">{t.sections}</th><th scope="col">{t.correct}</th><th scope="col">{t.incorrect}</th><th scope="col">{t.unmarked}</th><th scope="col">{t.score}</th></tr></thead>
          <tbody>{result.data.sections.map(section => <tr key={section.sectionId}>
            <th scope="row"><i aria-hidden="true"/>{examSubject(courses.data, section.subjectId, language)}</th>{cells(section.counts)}
          </tr>)}</tbody>
          <tfoot><tr><th scope="row">{t.total}</th>{cells(result.data)}</tr></tfoot>
        </table></div>}
      </>}
      <footer className="exam-results-footer">
        <div className="exam-header-actions"><Link className="button button-secondary" to="/student/mock-exams" replace>{t.exit}</Link>
          {result.data && <Link className="button button-secondary"
            to={`/student/mock-exams/before/${encodeURIComponent(result.data.examVersionId)}?retake=${encodeURIComponent(id)}`}>
            <RotateCcw size={18} aria-hidden="true"/>{t.retake}
          </Link>}
          <Button disabled={!result.data} onClick={() => setShowReview(value => !value)}>{showReview ? t.back : t.review}
            <ChevronRight size={18} aria-hidden="true"/></Button></div>
      </footer>
    </article>
  </ExamWorkspace>
}
export function MockMetrics({ counts }: { counts: MockCounts }) {
  return <dl className="assessment-metrics"><div><dt>نمره خام</dt><dd dir="ltr">{counts.rawScore ?? '—'} / {counts.maximumRawScore}</dd></div><div><dt>صحیح</dt><dd>{counts.correctCount}</dd></div><div><dt>نادرست</dt><dd>{counts.incorrectCount}</dd></div><div><dt>بدون پاسخ</dt><dd>{counts.unansweredCount}</dd></div><div><dt>دقت در پاسخ‌های ثبت‌شده</dt><dd>{counts.accuracy.displayPercent === null ? '—' : `${counts.accuracy.displayPercent}٪`}</dd></div><div><dt>میزان پاسخ‌گویی</dt><dd>{counts.completionRate.displayPercent === null ? '—' : `${counts.completionRate.displayPercent}٪`}</dd></div></dl>
}
export function MockReviewView({ review, courses = null }: { review: MockReview; courses?: CourseDirectory | null }) {
  return <>{review.questions.map(q => {
    const passage = q.passageRevisionId ? review.passages.find(p => p.passageRevisionId === q.passageRevisionId) : null
    return <details className="cent-answer-review assessment-review" key={q.questionId}><summary>سؤال {q.position} · {courseTitle(courses, q.sectionSubjectId)} · {q.selectedOptionId === null ? 'بدون پاسخ' : q.selectedOptionId === q.correctOptionId ? 'صحیح' : 'نادرست'}</summary>
      {q.passageRevisionId && !passage ? <Notice tone="error">متن مرتبط دریافت نشده است.</Notice> : <ProtectedQuestions attemptId={review.attemptId}><div lang="en" dir="ltr">{passage && <blockquote>{passage.text}</blockquote>}<h3 dir="auto">{q.stem}</h3><QuestionFigure imageFile={q.imageFile} figureSvg={q.figureSvg ?? q.media}/><ol type="A">{q.options.map(o => <li key={o.id}>{o.text} {o.id === q.correctOptionId ? '✓' : ''}{o.id === q.selectedOptionId ? ' ←' : ''}</li>)}</ol><p>{q.explanation}</p></div><p>گزینه صحیح: {q.options.find(o => o.id === q.correctOptionId)?.text} · پاسخ شما: {q.options.find(o => o.id === q.selectedOptionId)?.text ?? 'بدون پاسخ'}</p></ProtectedQuestions>}
    </details>
  })}</>
}
