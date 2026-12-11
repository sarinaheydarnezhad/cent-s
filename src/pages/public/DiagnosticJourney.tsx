import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowDownToLine, Check, Clock3, LockKeyhole, ShoppingBag } from 'lucide-react'
import { useAppState } from '../../state/AppState'
import { ApiError, cent, type AuthSession, type ExamOutcome } from '../../services/cent'
import { journeyApi, journeyStorage, markDiagnosticCompleted, randomJourneyToken, recommendJourney, studySchedule, type JourneyAttempt, type JourneyOffer } from '../../services/diagnostic-journey'
import { latinDigits, normalizeIranPhone, signInWithPassword, verifySms, type SmsChallenge } from '../../services/sms-auth'
import { durationLabel, payablePrice, subjectsApi, toman } from '../../services/subjects'
import { cartKey, updateCourseCart, useAddToCourseCart, useCourseCart } from '../../state/courseCart'
import { hasCoursePurchase } from '../../services/commerce'
import { Button, Notice } from '../../components/UI'
import { LoadState, useRemote } from '../../components/CentUI'
import { ResultRing, TopicLabel } from '../../components/AssessmentUI'
import { QuestionFigure } from '../../components/QuestionFigure'
import { CourseIcon } from '../../components/CourseIcon'
import './diagnostic-journey.css'

const fa = (n: number) => n.toLocaleString('fa-IR')
const errorText = (e: unknown) => e instanceof Error ? e.message : 'ارتباط برقرار نشد. دوباره تلاش کن.'
function savedToken() { try { return sessionStorage.getItem(journeyStorage) ?? '' } catch { return '' } }

export function DiagnosticJourney() {
  const navigate = useNavigate()
  const config = useRemote(journeyApi.configuration)
  const [token, setToken] = useState(savedToken)
  const [attempt, setAttempt] = useState<JourneyAttempt | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(!!token)
  const [error, setError] = useState('')
  const [report, setReport] = useState<{ attemptId: string; hasPassword: boolean } | null>(null)
  const { user, loading } = useAppState()
  const lock = useRef(false)
  const selectedCourses = config.data?.exam?.courses.filter(course => selected.includes(course.code)) ?? []
  const selectedMinutes = selectedCourses.reduce((sum, course) => sum + course.durationMinutes, 0)
  const selectedQuestions = selectedCourses.reduce((sum, course) => sum + course.questionCount, 0)

  useEffect(() => {
    if (!token) return
    let active = true
    journeyApi.resume(token).then(data => { if (active) setAttempt(data) }).catch(e => {
      if (active) setError(errorText(e))
    }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [token])

  const claim = useCallback(async () => {
    if (!token || lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      const result = await journeyApi.claim(token)
      markDiagnosticCompleted()
      try { sessionStorage.removeItem(journeyStorage) } catch { /* In-memory report remains available. */ }
      if (result.returningStudent) {
        navigate('/student/results/' + result.attemptId, { replace: true })
      } else setReport(result)
    }
    catch (e) { setError(errorText(e)) }
    finally { lock.current = false; setBusy(false) }
  }, [token, navigate])

  async function start() {
    if (!config.data?.exam || !selected.length || lock.current) return
    lock.current = true; setBusy(true); setError('')
    const next = token || savedToken() || randomJourneyToken()
    try {
      sessionStorage.setItem(journeyStorage, next)
      const data = await journeyApi.start(next, config.data.exam.id, selected)
      setToken(next); setAttempt(data)
    } catch (e) { setError(errorText(e)) }
    finally { lock.current = false; setBusy(false) }
  }
  function restart() {
    try { sessionStorage.removeItem(journeyStorage) } catch { /* Memory still resets. */ }
    setToken(''); setAttempt(null); setReport(null); setError(''); setBusy(false)
  }

  return <div className="diagnostic-journey" dir="rtl">
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
    {report && user ? <JourneyReport id={report.attemptId} initialSubjects={attempt?.courses ?? selected} hasPassword={report.hasPassword}/> :
      attempt?.submittedAt ? <section className="dj-card dj-gate">
        <span className="dj-tag">آزمون تشخیص سطح تموم شد 🎉</span>
        <h1>نتیجه‌ات آماده‌ست</h1>
        <p className="dj-sub">شمارهٔ موبایلت رو وارد کن تا گزارش کامل و برنامهٔ مطالعه‌ات برات ذخیره بشه.</p>
        <div className="dj-lock" aria-hidden="true"><div className="dj-blur-ring"/><LockKeyhole size={36}/></div>
        <div className="dj-pills"><span>نقاط قوت</span><span>نقاط ضعف</span><span>برنامه مطالعه شخصی</span><span>بسته پیشنهادی</span></div>
        {loading ? <p role="status">در حال بررسی حساب…</p> : user ? <>
          <p>گزارشت در حساب {user.name} ذخیره می‌شه.</p><Button fullWidth onClick={claim} loading={busy}>نمایش نتیجه و ذخیره در حساب من</Button>
        </> : <JourneySignIn token={token} onSuccess={() => { void claim() }}/>}
      </section> : attempt ? <JourneyQuestions token={token} attempt={attempt} onFinish={() => { setAttempt({ ...attempt, submittedAt: new Date().toISOString() }); window.scrollTo(0, 0) }}/>
      : <section className="dj-card dj-selection"><span className="dj-tag">آزمون رایگان تشخیص سطح</span><h1>مسیرت رو با شناخت خودت شروع کن</h1>
        <p className="dj-sub">درس‌هایی که می‌خوای در آزمونشون شرکت کنی رو انتخاب کن. بعد از پایان آزمون، با ورود به حسابت گزارش و برنامهٔ شخصی‌ات رو ببین.</p>
        <LoadState {...config} retry={config.reload}/>
        {busy && <p role="status">در حال دریافت آزمون ذخیره‌شده…</p>}
        {!token && config.data?.exam && <><fieldset className="dj-subject-picker" disabled={busy} aria-describedby="dj-subject-hint"><legend>درس‌های آزمون</legend><p id="dj-subject-hint" className="dj-fine">می‌تونی یک یا چند درس رو انتخاب کنی.</p><div className="dj-subjects">{config.data.exam.courses.map(course => <button type="button" className="dj-subject" key={course.code} aria-pressed={selected.includes(course.code)}
          onClick={() => setSelected(ids => ids.includes(course.code) ? ids.filter(id => id !== course.code) : [...ids, course.code])}>
          <CourseIcon className="dj-subject-icon" code={course.code}/><span className="dj-subject-copy"><strong>{course.title}</strong><span>{fa(course.questionCount)} سؤال <span aria-hidden="true">·</span> {fa(course.durationMinutes)} دقیقه</span></span>
          <span className="dj-subject-check" aria-hidden="true">{selected.includes(course.code) && <Check size={15}/>}</span></button>)}</div></fieldset>
          <div className="dj-selection-footer"><div className="dj-selection-summary" role="status" aria-live="polite" aria-atomic="true">{selectedCourses.length ? <><span>{fa(selectedCourses.length)} درس انتخاب شده</span><span>{fa(selectedQuestions)} سؤال <span aria-hidden="true">·</span> <Clock3 size={15} aria-hidden="true"/> {fa(selectedMinutes)} دقیقه</span></> : <span>برای شروع، حداقل یک درس رو انتخاب کن.</span>}</div>
          <Button fullWidth disabled={busy || !selectedCourses.length} loading={busy} onClick={start}>شروع آزمون رایگان</Button></div></>}
        {!config.busy && !config.error && !config.data?.exam && <p>آزمون تعیین سطح هنوز منتشر نشده است.</p>}
        {token && <Button variant="secondary" disabled={busy} onClick={restart}>شروع یک آزمون تازه</Button>}
      </section>}
  </div>
}

function JourneyQuestions({ token, attempt, onFinish }: { token: string; attempt: JourneyAttempt; onFinish: () => void }) {
  const [answers, setAnswers] = useState<Record<string, number | null>>(attempt.answers ?? {})
  const answersRef = useRef(answers)
  const queue = useRef(Promise.resolve())
  const [position, setPosition] = useState(0)
  const [now, setNow] = useState(Date.now)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const submitting = useRef(false)
  const autoSubmitted = useRef(false)
  const [saved, setSaved] = useState(true)
  const left = Math.max(0, Math.ceil((Date.parse(attempt.expiresAt) - now) / 1000))
  const finish = useCallback(async () => {
    if (submitting.current) return
    submitting.current = true; setBusy(true); setError('')
    try { await queue.current; await journeyApi.submit(token, answersRef.current); markDiagnosticCompleted(); onFinish() }
    catch (e) { setError(errorText(e)) }
    finally { submitting.current = false; setBusy(false) }
  }, [token, onFinish])
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer) }, [])
  useEffect(() => { if (!left && !autoSubmitted.current) { autoSubmitted.current = true; void finish() } }, [left, finish])
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (!saved) event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saved])
  function answer(value: number | null) {
    const next = { ...answersRef.current, [attempt.questions[position].id]: value }
    answersRef.current = next; setAnswers(next); setSaved(false); setError('')
    queue.current = queue.current.catch(() => {}).then(async () => {
      try { await journeyApi.save(token, next); if (answersRef.current === next) setSaved(true) }
      catch (e) { setError(errorText(e)) }
    })
  }
  const q = attempt.questions[position]
  return <section className="dj-card dj-exam"><header><span className="dj-tag">سؤال {fa(position + 1)} از {fa(attempt.questions.length)}</span><strong dir="ltr">{fa(Math.floor(left / 60))}:{fa(left % 60).padStart(2, '۰')}</strong></header>
    <progress max={attempt.questions.length} value={Object.values(answers).filter(a => a !== null).length} aria-label="پاسخ‌های ثبت‌شده"/>
    <p className="dj-sub">{q.topic}</p><h1 className="dj-question-text" dir="auto">{q.text}</h1><QuestionFigure imageFile={q.imageFile} figureSvg={q.figureSvg}/>
    <fieldset disabled={busy || !left}><legend className="sr-only">گزینه پاسخ</legend>{q.options.map((option, i) => <label key={i} className="dj-answer" data-selected={answers[q.id] === i}>
      <input type="radio" name={q.id} checked={answers[q.id] === i} onChange={() => answer(i)}/><span dir="auto">{option}</span></label>)}</fieldset>
    <button className="dj-link" disabled={busy || !left} onClick={() => answer(null)}>پاک کردن پاسخ</button>
    <p className="dj-sub" role="status">{saved ? 'پاسخ‌ها ذخیره شده‌اند.' : 'در حال ذخیره پاسخ‌ها…'}</p>
    <div className="dj-question-nav" aria-label="رفتن به سؤال">{attempt.questions.map((question, i) => <button type="button" key={question.id} aria-current={position === i ? 'step' : undefined}
      data-answered={answers[question.id] != null} onClick={() => { setPosition(i); setConfirm(false) }}>{fa(i + 1)}</button>)}</div>
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
    {!left && error && <Button loading={busy} onClick={() => { void finish() }}>تلاش دوباره برای ثبت آزمون</Button>}
    <footer><Button variant="secondary" disabled={!position || busy} onClick={() => { setPosition(position - 1); setConfirm(false) }}>قبلی</Button>
      {position < attempt.questions.length - 1 && <Button disabled={busy} onClick={() => { setPosition(position + 1); setConfirm(false) }}>سؤال بعدی</Button>}
      <Button variant="secondary" disabled={busy} onClick={() => setConfirm(true)}>پایان آزمون</Button></footer>
    {confirm && <div className="dj-confirm"><p>{fa(attempt.questions.length - Object.values(answers).filter(a => a !== null).length)} سؤال بدون پاسخ است. آزمون رو تمام می‌کنی؟</p>
      <Button loading={busy} onClick={() => { void finish() }}>ثبت نهایی و دیدن نتیجه</Button><Button variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>ادامه آزمون</Button></div>}
  </section>
}

function JourneySignIn({ token, onSuccess }: { token: string; onSuccess: () => void }) {
  const { authenticated } = useAppState()
  const [phone, setPhone] = useState('')
  const [method, setMethod] = useState<'sms' | 'password'>('sms')
  const [challenge, setChallenge] = useState<SmsChallenge | null>(null)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [now, setNow] = useState(Date.now)
  const [retryAt, setRetryAt] = useState(0)
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer) }, [])
  const remaining = Math.max(0, Math.ceil((Math.max(retryAt, challenge ? Date.parse(challenge.resendAt) : 0) - now) / 1000))
  function success(result: AuthSession) { authenticated(result.user, result.token, result.expiresAt); onSuccess() }
  async function submit(event: FormEvent) {
    event.preventDefault()
    const normalized = normalizeIranPhone(phone)
    if (!normalized) { setError('شماره موبایل معتبر وارد کن؛ مثلاً ۰۹۱۲۳۴۵۶۷۸۹'); return }
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      if (method === 'password') success(await signInWithPassword(normalized, password))
      else if (challenge) success(await verifySms(challenge.challengeId, code, false))
      else setChallenge(await journeyApi.sms(token, normalized))
    } catch (e) {
      setError(errorText(e))
      if (e instanceof ApiError && e.retryAfterMs) setRetryAt(Date.now() + e.retryAfterMs)
    } finally { lock.current = false; setBusy(false) }
  }
  async function resend() {
    if (remaining || lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { setChallenge(await journeyApi.sms(token, normalizeIranPhone(phone)!)); setCode('') }
    catch (e) { setError(errorText(e)); if (e instanceof ApiError && e.retryAfterMs) setRetryAt(Date.now() + e.retryAfterMs) }
    finally { lock.current = false; setBusy(false) }
  }
  return <><form className="dj-form" onSubmit={submit}>
    {challenge && method === 'sms' ? <><h2>کد تأیید رو وارد کن</h2><p className="dj-sub">کد ۶ رقمی به <bdi>{phone}</bdi> پیامک شد.</p>
      <label htmlFor="dj-code">کد تأیید</label><input id="dj-code" className="dj-otp" inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} required pattern="[0-9]{6}" onChange={e => setCode(latinDigits(e.target.value).replace(/\D/g, ''))} disabled={busy}/>
      <button type="button" className="dj-link" disabled={busy} onClick={() => { setChallenge(null); setCode(''); setError('') }}>اصلاح شماره</button></> : <>
      <label htmlFor="dj-phone">شماره موبایل</label><input id="dj-phone" type="tel" inputMode="tel" dir="ltr" autoComplete="username" placeholder="09123456789" maxLength={14} required value={phone} onChange={e => setPhone(latinDigits(e.target.value))} disabled={busy}/>
      {method === 'password' && <><label htmlFor="dj-password">رمز عبور</label><input id="dj-password" type="password" autoComplete="current-password" maxLength={128} required value={password} onChange={e => setPassword(e.target.value)} disabled={busy}/></>}
    </>}
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
    <Button fullWidth type="submit" loading={busy} disabled={method === 'sms' && !challenge && remaining > 0}>{method === 'password' ? 'ورود و نمایش نتیجه' : challenge ? 'نمایش نتیجه' : 'دریافت کد تأیید'}</Button>
  </form>
    {challenge && method === 'sms' && <button className="dj-link" disabled={busy || remaining > 0} onClick={() => { void resend() }}>{remaining ? `ارسال دوباره کد تا ${fa(remaining)} ثانیه دیگه` : 'ارسال دوباره کد'}</button>}
    {!challenge && remaining > 0 && <p role="status">درخواست بعدی تا {fa(remaining)} ثانیهٔ دیگر</p>}
    <button className="dj-link" disabled={busy} onClick={() => { setMethod(method === 'sms' ? 'password' : 'sms'); setError('') }}>{method === 'sms' ? 'قبلاً رمز عبور ساختی؟ ورود با رمز عبور' : 'ورود با کد پیامکی'}</button>
  </>
}

function JourneyProfile() {
  const [done, setDone] = useState(false)
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { retrySession } = useAppState()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return
    const data = new FormData(event.currentTarget)
    setBusy(true); setError('')
    try { await journeyApi.profile(String(data.get('password')), String(data.get('name'))); setDone(true); retrySession() }
    catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return <section className="dj-card dj-profile">{done ? <p role="status">✓ تنظیمات حسابت ثبت شد. از پروفایل می‌تونی اطلاعاتت رو مدیریت کنی.</p> : <>
    <h2>نتیجه در حسابت ذخیره شد 🎉 رمز عبور بساز</h2><p className="dj-sub">با رمز عبور، دفعهٔ بعد بدون کد پیامکی وارد می‌شی. این کار اختیاریه.</p>
    <form className="dj-form" onSubmit={submit}><div className="dj-two"><label>نام و نام خانوادگی (اختیاری)<input name="name" autoComplete="name" maxLength={120}/></label>
      <label>رمز عبور (حداقل ۸ نویسه)<input name="password" type={show ? 'text' : 'password'} minLength={8} maxLength={128} autoComplete="new-password" required/></label></div>
      {error && <Notice tone="error">{error}</Notice>}<div className="dj-actions"><Button type="submit" loading={busy}>ذخیره</Button><Button variant="secondary" disabled={busy} onClick={() => setDone(true)}>بعداً</Button><button type="button" className="dj-link" onClick={() => setShow(!show)}>{show ? 'پنهان' : 'نمایش'}</button></div></form>
  </>}</section>
}

function JourneyReport({ id, initialSubjects, hasPassword }: { id: string; initialSubjects: string[]; hasPassword: boolean }) {
  const fetcher = useCallback(() => cent.outcome(id), [id])
  const outcome = useRemote(fetcher)
  const catalog = useRemote(subjectsApi.catalog)
  const pages = useRemote(journeyApi.pages)
  const curriculum = useRemote(cent.curriculum)
  const { library } = useAppState()
  const [selected, setSelected] = useState(initialSubjects)
  const [months, setMonths] = useState(6)
  const cart = useCourseCart()
  const add = useAddToCourseCart(catalog.data?.packages ?? [])
  const subjects = catalog.data?.subjects ?? []
  const packages = catalog.data?.packages ?? []
  const owned = new Set(subjects.filter(s => hasCoursePurchase(library, s.subjectId, s.trainingId)).map(s => s.subjectId))
  const durations = [...new Set([...subjects.flatMap(s => s.plans), ...packages.flatMap(p => p.plans)].map(p => p.months))].sort((a, b) => a - b)
  const duration = durations.includes(months) ? months : durations[0] ?? 6
  const { best, upgrade } = recommendJourney(selected, subjects, packages, duration, owned)
  const schedule = studySchedule(pages.data ?? [], best?.subjects ?? selected)
  const r = outcome.data?.result
  const sorted = r ? Object.entries(r.bySubject).filter(([, result]) => result.total > 0).sort((a, b) => a[1].percentage - b[1].percentage) : []
  const title = (code: string) => subjects.find(s => s.subjectId === code)?.title ?? curriculum.data?.courses.find(c => c.code === code)?.title ?? code
  const topics = r ? Object.entries(r.byTopic) : []
  const strengths = topics.filter(([, t]) => t.percentage >= 70).sort((a, b) => b[1].percentage - a[1].percentage).slice(0, 3)
  const weak = topics.filter(([, t]) => t.percentage < 60).sort((a, b) => a[1].percentage - b[1].percentage).slice(0, 4)
  function addOffer(offer: JourneyOffer) {
    // The existing cart checks subject and exam overlap for every constituent item.
    for (const item of offer.items) {
      const ids = item.isPackage ? offer.pack!.subjectIds : [item.id]
      add(item, item.isPackage ? offer.pack!.title : title(item.id), ids)
    }
    requestAnimationFrame(() => document.getElementById('dj-cart')?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }))
  }
  return <>
    <LoadState {...outcome} retry={outcome.reload}/>
    {r && <><section className="dj-card dj-hero"><ResultRing value={r.percentage}/><div><span className="dj-tag">گزارش آزمون تشخیص سطح · {new Date(r.createdAt).toLocaleDateString('fa-IR')}</span>
      <h1>سطح فعلی تو: {r.percentage < 40 ? 'مقدماتی' : r.percentage < 70 ? 'متوسط' : 'پیشرفته'}</h1>
      <p className="dj-sub">{fa(r.correct)} پاسخ صحیح از {fa(r.total)} سؤال. {weak.length ? `بیشترین فرصت پیشرفتت توی ${fa(weak.length)} مبحث مشخصه.` : 'برای قدم بعدی آماده‌ای.'}</p>
      <div className="dj-stats"><span><b>{fa(r.correct)}</b>صحیح</span><span><b>{fa(r.incorrect)}</b>نادرست</span><span><b>{fa(r.unanswered)}</b>بدون پاسخ</span></div>
      <p className="dj-fine">این سطح براساس همین آزمون است و معادل نمرهٔ رسمی نیست.</p></div></section>
      {!hasPassword && <JourneyProfile/>}
      <div className="dj-two">{[{ heading: 'نقاط قوت', rows: strengths, good: true }, { heading: 'نقاط نیازمند تقویت', rows: weak, good: false }].map(group => <section key={group.heading} className="dj-card"><h2>{group.heading}</h2><ul className={'dj-topics ' + (group.good ? 'dj-good' : 'dj-weak')}>
        {group.rows.map(([key, topic]) => <li key={key}><i aria-hidden="true">{group.good ? '✓' : '!'}</i><span>{title(topic.subject)} · <TopicLabel value={key.replace(topic.subject + ': ', '')} curriculum={curriculum.data}/></span></li>)}</ul>{!group.rows.length && <p className="dj-sub">در این آزمون موردی با این معیار ثبت نشده.</p>}</section>)}</div>
      <section className="dj-section"><h2>عملکرد تو در هر درس</h2><p className="dj-sub">از ضعیف‌ترین به قوی‌ترین؛ برنامه‌ات از همین‌جا شروع می‌شه.</p><div className="dj-card dj-bars">{sorted.map(([code, value]) => <div key={code}><div className="dj-row"><b>{title(code)}</b><span>{fa(value.percentage)}٪ <small>({fa(value.correct)} از {fa(value.total)})</small></span></div><progress className={value.percentage < 40 ? 'dj-low' : ''} value={value.percentage} max={100} aria-label={title(code)}/></div>)}</div></section>
      <section className="dj-section"><h2>برنامهٔ مطالعهٔ پیشنهادی تو</h2><LoadState {...pages} retry={pages.reload}/>
        {pages.data && <p className="dj-sub">{schedule.complete ? `روزی حدود ۱۵ صفحه، ۶ روز در هفته · تقریباً ${fa(schedule.weeks)} هفته برای ${fa(schedule.pages)} صفحهٔ باقی‌مونده` : 'تعداد صفحات بعضی دوره‌ها هنوز کامل نیست؛ برنامهٔ زمانی پس از تکمیل محتوا محاسبه می‌شه.'}</p>}
        <StudyPhases outcome={outcome.data!} subjects={best?.subjects ?? selected} pages={pages.data ?? []} title={title}/>
      </section>
    </>}
    <section className="dj-section" id="dj-offers"><h2>بهترین بسته برای تو</h2><p className="dj-sub">بر اساس درس‌هایی که برای آزمون انتخاب کردی؛ هر وقت خواستی عوضشون کن.</p>
      <LoadState {...catalog} retry={catalog.reload}/>
      {catalog.data && <><div className="dj-chips" role="group" aria-label="درس‌های لازم برای آزمون">{subjects.map(subject => <button type="button" key={subject.subjectId} aria-pressed={selected.includes(subject.subjectId)} aria-disabled={selected.length === 1 && selected.includes(subject.subjectId)}
        onClick={() => setSelected(ids => ids.includes(subject.subjectId) ? ids.length === 1 ? ids : ids.filter(code => code !== subject.subjectId) : [...ids, subject.subjectId])}><span className="dj-chip-state" aria-hidden="true">{selected.includes(subject.subjectId) ? <Check size={16}/> : '+'}</span>{subject.title}</button>)}</div>
        {!!durations.length && <label className="dj-duration">مدت دسترسی <select value={duration} onChange={e => setMonths(Number(e.target.value))}>{durations.map(n => <option key={n} value={n}>{durationLabel(n)}</option>)}</select></label>}
        <div className={'dj-offers ' + (!upgrade ? 'dj-one' : '')}>{best && <OfferCard offer={best} best subjects={subjects} reference={best} title={title} inCart={best.items.every(i => cart.some(c => cartKey(c) === cartKey(i)))} add={() => addOffer(best)}/>}
          {upgrade && <OfferCard offer={upgrade} subjects={subjects} reference={best ?? undefined} title={title} inCart={upgrade.items.every(i => cart.some(c => cartKey(c) === cartKey(i)))} add={() => addOffer(upgrade)}/>}</div>
        {!best && <Notice tone="info">{selected.every(id => owned.has(id)) ? 'به درس‌های انتخابی از قبل دسترسی داری. برنامه‌ات رو از کتابخانه ادامه بده.' : 'برای این انتخاب و مدت، پیشنهاد قابل خریدی موجود نیست. مدت یا درس‌ها رو تغییر بده.'}</Notice>}
        <JourneyCart subjects={subjects} packages={packages}/>
      </>}
    </section>
    <div className="dj-sticky"><span>رفتن به</span><Link className="button button-primary" to="/package" aria-label="رفتن به آموزش‌ها">آموزش‌ها</Link></div>
  </>
}

function StudyPhases({ outcome, subjects, pages, title }: { outcome: ExamOutcome; subjects: string[]; pages: { code: string; pages: number }[]; title: (code: string) => string }) {
  const sorted = [...new Set(subjects)].sort((a, b) => (outcome.result.bySubject[a as keyof typeof outcome.result.bySubject]?.percentage ?? 0) - (outcome.result.bySubject[b as keyof typeof outcome.result.bySubject]?.percentage ?? 0))
  return <div className="dj-plan">{sorted.map((code, index) => {
    const count = pages.find(p => p.code === code)?.pages ?? 0
    const preceding = sorted.slice(0, index).reduce((sum, id) => sum + (pages.find(p => p.code === id)?.pages ?? 0), 0)
    const start = Math.floor(preceding / 90) + 1
    const end = Math.max(start, Math.ceil((preceding + count) / 90))
    const topics = Object.entries(outcome.result.byTopic).filter(([, t]) => t.subject === code && t.percentage < 60).sort((a, b) => a[1].percentage - b[1].percentage).slice(0, 2).map(([key]) => key.replace(code + ': ', ''))
    return <article className={'dj-phase ' + (index === 0 ? 'dj-first' : '')} key={code}><span className="dj-phase-number">{fa(index + 1)}</span><div><h3>{count ? `هفته ${fa(start)}${end > start ? '–' + fa(end) : ''} · ` : ''}{title(code)}</h3><p className="dj-sub">{topics.length ? topics.join('، ') : 'مطالعهٔ مباحث، تمرین و مرور'}{count ? ` · ${fa(count)} صفحه` : ''}</p></div></article>
  })}</div>
}

function OfferCard({ offer, best, title, add, inCart, reference, subjects }: { offer: JourneyOffer; best?: boolean; title: (code: string) => string; add: () => void; inCart: boolean; reference?: JourneyOffer; subjects: Awaited<ReturnType<typeof subjectsApi.catalog>>['subjects'] }) {
  const extraSubjects = offer.subjects.filter(id => !reference?.subjects.includes(id))
  const step = offer.price - (reference?.price ?? offer.price)
  const separatePlans = (best ? offer.subjects : extraSubjects).map(id => subjects.find(s => s.subjectId === id)?.plans.find(p => p.months === offer.months))
  const separatePrice = separatePlans.every(p => p !== undefined) ? separatePlans.reduce((sum, p) => sum + payablePrice(p!), 0) : null
  const saving = separatePrice === null ? 0 : separatePrice - offer.price
  return <article className={'dj-card dj-offer ' + (best ? 'dj-best' : '')}>{best && <span className="dj-badge">پیشنهاد برای تو</span>}<h3>{offer.title}</h3>
    <p className="dj-sub">{durationLabel(offer.months)} دسترسی{offer.items.length > 1 ? ` · ${fa(offer.items.length)} مورد در سبد` : ''}</p>
    <div className="dj-price">{toman(offer.price)} {offer.list > offer.price && <del>{toman(offer.list)}</del>}</div>
    <p className="dj-why">{best ? !offer.pack ? 'فقط درس‌هایی که انتخاب کردی؛ بدون هزینهٔ اضافه.' : saving > 0 ? `از خرید جداگانهٔ درس‌های انتخابی‌ت ${toman(saving)} کمتره.` : 'بستهٔ آمادهٔ سایت برای درس‌های انتخابی تو؛ هم‌قیمت خرید جداگانه و با موارد کمتر در سبد.' : `${step > 0 ? `با ${toman(step)} بیشتر` : step < 0 ? `با ${toman(-step)} هزینهٔ کمتر` : 'با همان هزینه'}، ${extraSubjects.map(title).join('، ')} هم اضافه می‌شه${separatePrice !== null ? `؛ جداگانه ${toman(separatePrice)} می‌شد.` : '.'}`}</p>
    <ul>{offer.pack?.subjectIds.map(code => <li key={code}><Check size={15}/>{title(code)}</li>)}{offer.extras.map(subject => <li key={subject.subjectId}><Check size={15}/>{subject.title}<span className="dj-line-price">{toman(payablePrice(subject.plans.find(p => p.months === offer.months)!))}</span></li>)}{offer.pack?.examTitles?.map((t, i) => <li key={i}><Check size={15}/>{t}</li>)}</ul>
    <Button variant={best ? 'primary' : 'secondary'} fullWidth disabled={inCart} onClick={add}>{inCart ? '✓ در سبد خرید' : 'افزودن به سبد خرید'}</Button>
    {offer.subjects.includes('math') ? <a className="dj-link dj-sample" href={`${import.meta.env.BASE_URL}samples/Itatest_Math_Sample.pdf`} download><ArrowDownToLine size={16}/>نمونه رایگان ریاضی (PDF)</a> : <Link className="dj-link" to={'/courses/' + offer.subjects[0] + '?sample=first#free-sample'}>نمونه رایگان</Link>}
  </article>
}

function JourneyCart({ subjects, packages }: { subjects: Awaited<ReturnType<typeof subjectsApi.catalog>>['subjects']; packages: Awaited<ReturnType<typeof subjectsApi.catalog>>['packages'] }) {
  const cart = useCourseCart()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const rows = cart.map(selection => {
    const item = selection.isPackage ? packages.find(p => p.id === selection.id) : subjects.find(s => s.subjectId === selection.id)
    return { selection, title: item?.title ?? 'گزینهٔ قبلی', plan: item?.plans.find(p => p.months === selection.months) }
  })
  async function checkout() {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { const result = await subjectsApi.quote(cart); navigate('/checkout?quote=' + result.id) }
    catch (e) { setError(errorText(e)) } finally { lock.current = false; setBusy(false) }
  }
  if (!cart.length) return null
  return <section className="dj-cart" id="dj-cart" aria-label="سبد خرید تو"><h3><ShoppingBag size={20}/>سبد خرید تو</h3>
    {rows.map(row => <div className="dj-cart-row" key={cartKey(row.selection)}><span>{row.title} · {durationLabel(row.selection.months)}</span><strong>{row.plan ? toman(payablePrice(row.plan)) : 'نیاز به بررسی'}</strong>
      <button className="dj-link" disabled={busy} onClick={() => updateCourseCart(items => items.filter(i => cartKey(i) !== cartKey(row.selection)))}>حذف</button></div>)}
    <div className="dj-cart-total"><span>جمع</span><strong>{toman(rows.reduce((sum, row) => sum + (row.plan ? payablePrice(row.plan) : 0), 0))}</strong></div>
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
    <Button fullWidth loading={busy} onClick={() => { void checkout() }}>ادامه و پرداخت</Button>
  </section>
}
