import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ClipboardCheck, ListChecks } from 'lucide-react'
import { useAppState } from '../state/AppState'
import { LoadState, useRemote } from '../components/CentUI'
import { AssessmentHero } from '../components/AssessmentUI'
import { Badge, Button, Card, Notice } from '../components/UI'
import { examKinds, mockExams, mockStartIdentity, mockStorage, MockSession, terminalMock, type MockConfiguration, type MockContent, type MockCounts, type MockReview, type MockState } from '../services/mock-exams'
import { cent, courseTitle, dateFa, type CourseDirectory } from '../services/cent'
import { toman } from '../services/subjects'

export function MockExamsPage() {
  const paymentStatus = useRemote(cent.status)
  const noPayment = paymentStatus.data?.payments === 'NO_PAYMENT'
  const versions = useRemote(mockExams.versions)
  const courses = useRemote(cent.courses)
  const [configuration, setConfiguration] = useState<MockConfiguration | null>(null)
  const [access, setAccess] = useState<Awaited<ReturnType<typeof mockExams.access>> | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [consent, setConsent] = useState(false)
  const { user } = useAppState()
  const navigate = useNavigate()
  const visible = versions.data?.versions.filter(v => v.availableForNewStarts) ?? []
  const paid = (configuration?.priceRial ?? 0) > 0
  async function configure(id: string) {
    setBusy(true); setError(''); setConfiguration(null); setConsent(false); setAccess(null)
    try {
      const selected = await mockExams.configuration(id)
      if ((selected.priceRial ?? 0) > 0) setAccess(await mockExams.access(id))
      setConfiguration(selected)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'دریافت شرایط آزمون ممکن نشد.') }
    finally { setBusy(false) }
  }
  async function start() {
    if (!configuration || !consent || !user || busy || (paid && !access?.orderId)) return
    setBusy(true); setError('')
    try {
      const identity = paid ? null : mockStartIdentity(user.id, configuration, mockStorage)
      const state = await mockExams.start(identity?.input ?? {
        requestId: access!.orderId!, examVersionId: configuration.examVersionId, configurationRevision: configuration.configurationRevision,
      })
      if (identity) mockStorage.removeItem(identity.key)
      navigate(`/student/mock-exams/${state.attemptId}`)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'شروع آزمون تأیید نشد. دوباره تلاش کنید.') }
    finally { setBusy(false) }
  }
  async function checkout() {
    if (!configuration || busy) return
    setBusy(true); setError('')
    try {
      const order = await mockExams.checkout(configuration.examVersionId)
      if (order.provider === 'NO_PAYMENT') navigate(`/checkout/success?order=${order.id}`)
      else window.location.assign(order.redirectUrl)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ورود به درگاه پرداخت ممکن نشد.')
      setBusy(false)
    }
  }
  return <div className="assessment-page"><AssessmentHero icon={ClipboardCheck} title="آزمون‌های من" description="بخش‌ها، زمان‌بندی و شرایط شرکت در هر آزمون را پیش از شروع ببینید."/>
    <LoadState {...versions} retry={versions.reload}/>
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
    <Card className="assessment-panel"><h2>انتخاب آزمون</h2>
      {visible.length > 0 && <div className="student-exam-options">{visible.map(v => <button type="button" className="student-exam-option" key={v.examVersionId}
        disabled={busy} aria-label={v.label} aria-describedby={`exam-version-${v.examVersionId}-badges`}
        aria-pressed={configuration?.examVersionId === v.examVersionId} onClick={() => void configure(v.examVersionId)}>
        <ListChecks size={21} aria-hidden="true"/>
        <strong>{v.label}</strong>
        <span className="student-exam-badges" id={`exam-version-${v.examVersionId}-badges`}>
          <Badge tone="neutral">{examKinds[v.kind ?? 'simulator']}</Badge>
          {v.subscriptionOnly ? <Badge>مشمول اشتراک</Badge> : (v.priceRial ?? 0) > 0 ? <Badge>خرید تک‌آزمون</Badge> : v.kind && <Badge>رایگان</Badge>}
        </span>
      </button>)}</div>}
      {versions.data && visible.length === 0 && <p>آزمونی برای شروع در دسترس نیست. تلاش‌های قبلی را در تاریخچه ببینید.</p>}
      {configuration && <section className="student-exam-configuration" aria-label="شرایط آزمون"><h3>{configuration.label}</h3><ol>{configuration.sections.map(s => <li key={s.sectionKey}>{courseTitle(courses.data, s.subjectId)}: {s.questionCount} سؤال · {s.durationSeconds / 60} دقیقه</li>)}</ol>
        <ul><li>هر سؤال یک پاسخ صحیح دارد.</li><li>هر بخش زمان مستقل دارد؛ بازگشت به بخش بسته‌شده و انتقال زمان باقی‌مانده ممکن نیست.</li><li>با پایان زمان، سرور بخش بعدی را آغاز می‌کند؛ بستن مرورگر یا قطع ارتباط زمان را متوقف نمی‌کند.</li><li>برای هر پاسخ منتظر تأیید ذخیره بمانید. پاسخ تأییدنشده را دوباره ثبت کنید.</li><li>صحیح: ۱+؛ نادرست: ۰٫۲۵−؛ بدون پاسخ: صفر. کلید و توضیح پس از پایان کل آزمون نمایش داده می‌شوند.</li></ul>
        {!configuration.availableForNewStarts && <Notice tone="warning">شروع این نسخه تا تأیید محتوا، دسترسی و آماده‌سازی سرویس فعال نیست.</Notice>}
        {paid && (noPayment ? <p>ثبت یک بار شرکت بدون پرداخت</p> :
          <p>هزینه هر تلاش{' '}{configuration.discountPriceRial && <><del>{toman(configuration.priceRial!)}</del>{' '}</>}
            <strong>{toman(configuration.discountPriceRial ?? configuration.priceRial!)}</strong></p>)}
        {access?.activeAttemptId ? <Link className="button button-primary" to={`/student/mock-exams/${access.activeAttemptId}`}>ادامه آزمون</Link>
          : paid && !access?.orderId ? <Button loading={busy} onClick={() => void checkout()}>{noPayment ? 'ثبت یک بار شرکت' : 'خرید یک بار شرکت'}</Button>
          : <>
            {paid && <Notice>یک بار شرکت در آزمون در دسترس است.</Notice>}
            <label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/> شرایط زمان‌بندی را خوانده‌ام.</label>
            <p><Button disabled={busy || !consent || !configuration.availableForNewStarts} loading={busy} onClick={() => void start()}>شروع آزمون</Button></p>
          </>}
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
  // Remount for every account/attempt, so no prior account's content flashes.
  return user ? <MockAttempt key={`${user.id}:${id}`} owner={user.id} id={id}/> : null
}
function MockAttempt({ owner, id }: { owner: string; id: string }) {
  const courses = useRemote(cent.courses)
  const controller = useMemo(() => new MockSession(owner, id, mockStorage), [owner, id])
  const view = useSyncExternalStore(controller.subscribe, controller.snapshot)
  const [selection, setSelection] = useState({ sectionId: '', index: 0 })
  const [remaining, setRemaining] = useState(0)
  const [online, setOnline] = useState(navigator.onLine)
  const [confirmSection, setConfirmSection] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    void controller.refresh()
    const timer = window.setInterval(() => { setRemaining(controller.remaining()); if (controller.remaining() === 0) void controller.refresh() }, 1000)
    const poll = window.setInterval(() => void controller.refresh(), 5000)
    const reconnect = () => { setOnline(navigator.onLine); void controller.refresh() }
    const offline = () => setOnline(false)
    const visible = () => { if (!document.hidden) reconnect() }
    window.addEventListener('online', reconnect); window.addEventListener('offline', offline); window.addEventListener('focus', reconnect); document.addEventListener('visibilitychange', visible)
    return () => { clearInterval(timer); clearInterval(poll); window.removeEventListener('online', reconnect); window.removeEventListener('offline', offline); window.removeEventListener('focus', reconnect); document.removeEventListener('visibilitychange', visible) }
  }, [controller])
  const state = view.state
  const section = state?.activeSection
  const questionIndex = selection.sectionId === state?.activeSectionId ? Math.min(selection.index, Math.max(0, (view.content?.questions.length || 1) - 1)) : 0
  const setIndex = (index: number) => setSelection({ sectionId: state?.activeSectionId || '', index })
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [questionIndex, section?.sectionId])
  if (state && terminalMock(state) && !view.pending) return <Navigate to={`/student/mock-exams/${id}/result`} replace/>
  const blocked = view.busy || !!view.pending || !online || remaining === 0 || !!view.error
  return <div className="assessment-page cent-exam"><AssessmentHero icon={ClipboardCheck} title="آزمون جامع" description="زمان و پاسخ‌های تأییدشده از سرور دریافت می‌شوند."/>
    {!online && <Notice tone="warning" live="assertive">ارتباط قطع است. زمان آزمون ادامه دارد. پس از اتصال دوباره وضعیت سرور دریافت می‌شود.</Notice>}
    {view.error && <Notice tone="error" live="assertive">{view.error}</Notice>}
    {view.pending && <Notice tone="warning">یک درخواست منتظر تأیید است. تا دریافت تأیید، پاسخ تازه یا تغییر بخش ممکن نیست. <Button variant="secondary" disabled={view.busy || !online} onClick={() => void controller.retry()}>تلاش مجدد برای ثبت</Button></Notice>}
    <p role="status" aria-live="polite">{view.acknowledgment}</p>
    <Button variant="secondary" disabled={view.busy} onClick={() => void controller.refresh()}>همگام‌سازی با سرور</Button>
    {!state && <LoadState busy={view.busy} error="" retry={() => void controller.refresh()}/>}
    {section && <><section className="card assessment-panel"><div className="student-exam-section-heading"><h2>{courseTitle(courses.data, section.subjectId)}</h2>
      <p className="assessment-timer" role="timer" aria-label="زمان باقی‌مانده بخش" dir="ltr">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</p></div>
      {remaining === 0 && <Notice tone="warning">در حال دریافت وضعیت پایان زمان از سرور…</Notice>}
      <ol>{state.sections.map(s => <li key={s.sectionId}>{courseTitle(courses.data, s.subjectId)} · {s.state === 'ACTIVE' ? 'بخش فعال' : s.state === 'PENDING' ? 'شروع نشده' : s.order < section.order ? 'بسته‌شده' : 'شروع نشده'}</li>)}</ol>
    </section>
      {view.content && <><MockQuestionView content={view.content} index={questionIndex} blocked={blocked} heading={heading} answer={option => void controller.send('answer', view.content!.questions[questionIndex].questionId, option)}/>
        <nav aria-label="پیمایش سؤال‌های بخش فعال" className="question-dots">{view.content.questions.map((q, i) => <Button variant={questionIndex === i ? 'primary' : 'secondary'} key={q.questionId} aria-current={questionIndex === i ? 'step' : undefined} aria-label={`سؤال ${i + 1}؛ ${q.selectedOptionId === null ? 'بدون پاسخ' : 'پاسخ ذخیره‌شده'}`} onClick={() => setIndex(i)}>{i + 1}{q.selectedOptionId !== null ? ' ✓' : ''}</Button>)}</nav>
        <div className="assessment-exam-actions"><Button variant="secondary" disabled={questionIndex === 0} onClick={() => setIndex(questionIndex - 1)}>سؤال قبلی</Button><Button variant="secondary" disabled={questionIndex >= view.content.questions.length - 1} onClick={() => setIndex(questionIndex + 1)}>سؤال بعدی</Button></div>
      </>}
      <Button disabled={blocked || !view.content} onClick={() => setConfirmSection(section.sectionId)}>{section.order === state.sections.length ? 'پایان آزمون' : 'پایان این بخش و ادامه'}</Button>
      {confirmSection === section.sectionId && <SectionConfirmation blocked={blocked} unanswered={view.content?.questions.filter(q => q.selectedOptionId === null).length ?? 0} cancel={() => setConfirmSection(null)} confirm={() => { setConfirmSection(null); setIndex(0); void controller.send(section.order === state.sections.length ? 'complete' : 'advance') }}/>}
    </>}
    {state && terminalMock(state) && view.pending && <Link to={`/student/mock-exams/${id}/result`}>مشاهده نتیجه سرور</Link>}
  </div>
}

function SectionConfirmation({ blocked, unanswered, cancel, confirm }: { blocked: boolean; unanswered: number; cancel: () => void; confirm: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close() }, [])
  return <dialog ref={dialog} className="card assessment-panel" aria-labelledby="confirm-section-title" onCancel={cancel}><h2 id="confirm-section-title">بسته‌شدن قطعی بخش را تأیید می‌کنید؟</h2><p>بازگشت و انتقال زمان باقی‌مانده ممکن نیست. پاسخ‌های بدون پاسخ: {unanswered}</p><Button variant="destructive" disabled={blocked} onClick={confirm}>تأیید و بستن بخش</Button><Button variant="secondary" autoFocus onClick={cancel}>ادامه پاسخ‌دادن</Button></dialog>
}

export function MockQuestionView({ content, index, blocked, answer, heading }: { content: MockContent; index: number; blocked: boolean; answer: (option: string | null) => void; heading?: React.RefObject<HTMLHeadingElement | null> }) {
  const q = content.questions[index]
  if (!q) return <Notice tone="error">سؤال دریافت نشد؛ همگام‌سازی را دوباره انجام دهید.</Notice>
  const passage = q.passageSnapshotId ? content.passages.find(p => p.passageSnapshotId === q.passageSnapshotId) : null
  if ((q.passageSnapshotId && !passage) || q.media || passage?.media || (content.bankExam ? q.options.length < 2 : q.options.length !== 5) || new Set(q.options.map(o => o.id)).size !== q.options.length) return <Notice tone="error">متن یا رسانه لازم برای این سؤال دریافت نشده است. دوباره همگام‌سازی کنید.</Notice>
  return <Card className="assessment-question"><p>سؤال {index + 1} از {content.questions.length}</p>{passage && <section lang="en" dir="ltr" aria-label="متن مرتبط با سؤال">{passage.text.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}</section>}
    <h2 ref={heading} tabIndex={-1} dir="auto">{q.stem}</h2>{q.figureSvg && <QuestionFigure svg={q.figureSvg}/>}<div className="options-list" role="group" aria-label="گزینه‌های پاسخ" lang="en" dir="ltr">{q.options.map((o, i) => <button type="button" key={o.id} className={`option ${q.selectedOptionId === o.id ? 'selected' : ''}`} aria-pressed={q.selectedOptionId === o.id} disabled={blocked} onClick={() => answer(o.id)}><span>{String.fromCharCode(65 + i)}</span>{o.text}</button>)}</div><Button variant="secondary" disabled={blocked || q.selectedOptionId === null} onClick={() => answer(null)}>پاک‌کردن پاسخ</Button>
  </Card>
}

function QuestionFigure({ svg }: { svg: string }) {
  return <img className="cent-question-figure" alt="شکل سؤال" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}/>
}

export function MockResultPage() {
  const { id = '' } = useParams()
  const courses = useRemote(cent.courses)
  const fetchResult = useCallback(() => mockExams.result(id), [id])
  const result = useRemote(fetchResult)
  const fetchReview = useCallback(async () => {
    const state = await mockExams.state(id)
    if (!terminalMock(state)) throw new Error('مرور پاسخ‌ها پس از پایان آزمون در دسترس است.')
    return mockExams.review(id)
  }, [id])
  const review = useRemote(fetchReview)
  return <div className="assessment-page"><AssessmentHero icon={ClipboardCheck} title="نتیجه آزمون جامع" description="نمره خام Itatest؛ این نمره تراز یا نمره نرمال‌شده رسمی CISIA نیست."><Link className="button button-secondary" to="/student/mock-exams">آزمون‌ها و تاریخچه</Link></AssessmentHero>
    <LoadState {...result} retry={result.reload}/>
    {result.data && <><Card className="assessment-panel"><h2>{result.data.status === 'EXPIRED' ? 'پایان زمان آزمون' : 'آزمون پایان یافت'}</h2><MockMetrics counts={result.data}/><p>صحیح ۱+، نادرست ۰٫۲۵−، بدون پاسخ صفر. فرم‌های تمرینی کالیبره نشده‌اند.</p></Card><section className="card assessment-panel"><h2>عملکرد هر درس</h2>{result.data.sections.map(s => <article className="assessment-breakdown" key={s.sectionId}><h3>{courseTitle(courses.data, s.subjectId)}</h3><MockMetrics counts={s.counts}/></article>)}</section></>}
    <section className="card assessment-panel"><h2>مرور سؤال‌ها و توضیح پاسخ</h2><LoadState {...review} retry={review.reload}/>{review.data && <MockReviewView review={review.data} courses={courses.data}/>}</section>
  </div>
}
export function MockMetrics({ counts }: { counts: MockCounts }) {
  return <dl className="assessment-metrics"><div><dt>نمره خام</dt><dd dir="ltr">{counts.rawScore ?? '—'} / {counts.maximumRawScore}</dd></div><div><dt>صحیح</dt><dd>{counts.correctCount}</dd></div><div><dt>نادرست</dt><dd>{counts.incorrectCount}</dd></div><div><dt>بدون پاسخ</dt><dd>{counts.unansweredCount}</dd></div><div><dt>دقت در پاسخ‌های ثبت‌شده</dt><dd>{counts.accuracy.displayPercent === null ? '—' : `${counts.accuracy.displayPercent}٪`}</dd></div><div><dt>میزان پاسخ‌گویی</dt><dd>{counts.completionRate.displayPercent === null ? '—' : `${counts.completionRate.displayPercent}٪`}</dd></div></dl>
}
export function MockReviewView({ review, courses = null }: { review: MockReview; courses?: CourseDirectory | null }) {
  return <>{review.questions.map(q => {
    const passage = q.passageRevisionId ? review.passages.find(p => p.passageRevisionId === q.passageRevisionId) : null
    return <details className="cent-answer-review assessment-review" key={q.questionId}><summary>سؤال {q.position} · {courseTitle(courses, q.sectionSubjectId)} · {q.selectedOptionId === null ? 'بدون پاسخ' : q.selectedOptionId === q.correctOptionId ? 'صحیح' : 'نادرست'}</summary>
      {q.passageRevisionId && !passage ? <Notice tone="error">متن مرتبط دریافت نشده است.</Notice> : <><div lang="en" dir="ltr">{passage && <blockquote>{passage.text}</blockquote>}<h3 dir="auto">{q.stem}</h3>{q.figureSvg && <QuestionFigure svg={q.figureSvg}/>}<ol type="A">{q.options.map(o => <li key={o.id}>{o.text} {o.id === q.correctOptionId ? '✓' : ''}{o.id === q.selectedOptionId ? ' ←' : ''}</li>)}</ol><p>{q.explanation}</p></div><p>گزینه صحیح: {q.options.find(o => o.id === q.correctOptionId)?.text} · پاسخ شما: {q.options.find(o => o.id === q.selectedOptionId)?.text ?? 'بدون پاسخ'}</p></>}
    </details>
  })}</>
}
