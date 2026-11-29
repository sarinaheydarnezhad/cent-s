import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronDown, ChevronLeft } from 'lucide-react'
import { useAppState } from '../state/AppState'
import { cent, dateFa, session } from '../services/cent'
import { subjectsApi, subjectState, toman, type ContentCounts, type SubjectQuote } from '../services/subjects'
import { useRemote } from '../components/CentUI'
import { Badge, Button, Card, Notice, PageHeader, Skeleton } from '../components/UI'
import { CourseIcon } from '../components/CourseIcon'
import { numberFa } from '../services/commerce'
import { CommerceHero, CommerceLoading, OnlineAccessNotice } from '../components/CommerceUI'
import { usePaymentCooldown } from '../services/usePaymentCooldown'
import { CentCheckoutPage } from './CommercePages'

function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const tick = window.setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(tick) }, [])
  return now
}

export function CheckoutPage() {
  const [params] = useSearchParams()
  return params.has('product') ? <CentCheckoutPage/> : <SubjectCheckoutPage/>
}

function Counts({ value }: { value: ContentCounts }) {
  return <span>{numberFa(value.chapters)} فصل · {numberFa(value.topics)} مبحث · {numberFa(value.lessons)} درس · {numberFa(value.exercises)} تمرین · {numberFa(value.questions)} سؤال</span>
}
export function SubjectCatalogPage() {
  const now = useNow()
  const { user } = useAppState()
  const remote = useRemote(subjectsApi.catalog)
  const status = useRemote(cent.status)
  const fetchAccess = useCallback(() => user ? subjectsApi.access() : Promise.resolve([]), [user])
  const access = useRemote(fetchAccess)
  const [params] = useSearchParams()
  const [selection, setSelection] = useState<string[]>(() => (params.get('subjects') || '').split(',').filter(Boolean))
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const selectedSubjects = remote.data?.subjects.filter(subject => subject.available && selection.includes(subject.subjectId)) ?? []
  const selectedIds = selectedSubjects.map(subject => subject.subjectId)
  const quote = async () => {
    if (!selectedIds.length || busy) return
    setBusy(true); setError(''); const token = session.get()
    try { const q = await subjectsApi.quote(selectedIds); if (session.get() === token) navigate('/checkout?quote=' + q.id) }
    catch (e) { setError(e instanceof Error ? e.message : 'دریافت قیمت ممکن نشد؛ دوباره تلاش کن.') }
    finally { setBusy(false) }
  }
  return <div className="container commerce-page subject-catalog-page"><CommerceHero title="درس‌های CEnT-S رو انتخاب کن" description="هر درس با خرید یک‌باره، ۱۲ ماه در دسترسته. با انتخاب دو تا شش درس، ۵٪ تا ۲۵٪ تخفیف پلکانی می‌گیری."/>
    <CommerceLoading {...remote} retry={remote.reload}/>
    {status.data?.payments === 'DEVELOPMENT_MOCK' && <Notice tone="warning">این محیط برای خرید آزمایشی است؛ هیچ پولی جابه‌جا نمی‌شه و آماده بودن خرید در اینجا به معنی تأیید نهایی علمی یا فروش واقعی نیست.</Notice>}
    {remote.data && <section aria-labelledby="subject-catalog-title">
      <div className="subject-catalog-heading">
        <div><h2 id="subject-catalog-title">درس‌ها و منابع آموزشی</h2><p>تمدید فقط با انتخاب دوبارهٔ خودته.</p></div>
        <a href="#subject-selection" className="text-link">انتخاب‌های تو ({numberFa(selectedIds.length)})<ChevronDown size={18} aria-hidden="true"/></a>
      </div>
      <div className="subject-course-grid">{remote.data.subjects.map(subject => {
        const selected = selectedIds.includes(subject.subjectId)
        const accessEnd = access.data?.filter(item => item.subjectId === subject.subjectId && !item.revokedAt && Date.parse(item.expiresAt) > now)
          .map(item => item.expiresAt).sort().at(-1)
        return <article className="subject-course-card" data-subject={subject.subjectId} data-selected={selected} key={subject.subjectId}>
          <header className="subject-course-heading">
            <CourseIcon code={subject.subjectId}/>
            <div><h3>{subject.title}</h3><p lang="en"><bdi>{subject.englishTitle}</bdi></p></div>
          </header>
          <div className="subject-course-content">
            <Badge tone={subject.available ? 'success' : 'warning'}>{subject.available ? 'آمادهٔ خرید' : 'در انتظار بازبینی نهایی'}</Badge>
            <dl className="subject-course-stats" aria-label="محتوای منتشرشده">
              <div><dt>فصل</dt><dd>{numberFa(subject.published.chapters)}</dd></div>
              <div><dt>مبحث</dt><dd>{numberFa(subject.published.topics)}</dd></div>
              <div><dt>درس</dt><dd>{numberFa(subject.published.lessons)}</dd></div>
            </dl>
            <details className="subject-course-details">
              <summary>جزئیات محتوا<ChevronDown size={16} aria-hidden="true"/></summary>
              {subject.description && <p>{subject.description}</p>}
              <p>منتشرشده: <Counts value={subject.published}/></p>
              <p>بازبینی اولیه: <Counts value={subject.reviewed}/></p>
              <p>منتشرنشده: <Counts value={subject.draft}/></p>
              <p>بازبینی اولیه به معنی تأیید مستقل علمی یا پوشش کامل آزمون نیست.</p>
            </details>
            {accessEnd && <p className="subject-course-access">دسترسی ثبت‌شده تا {dateFa(accessEnd)}</p>}
          </div>
          <footer className="subject-course-footer">
            <div className="subject-course-price"><strong>{toman(subject.priceRial)}</strong><span>۱۲ ماه دسترسی</span></div>
            <label className="subject-course-choice" data-available={subject.available}>
              <input type="checkbox" aria-label={'انتخاب ' + subject.title} checked={selected} disabled={!subject.available || busy}
                onChange={event => {
                  const checked = event.target.checked
                  setSelection(old => checked ? [...new Set([...old, subject.subjectId])] : old.filter(id => id !== subject.subjectId))
                }}/>
              {selected ? 'انتخاب شده' : !subject.available ? 'فعلاً قابل انتخاب نیست' : accessEnd ? 'انتخاب برای تمدید ۱۲ماهه' : 'انتخاب درس'}
            </label>
            <Link className="text-link" to={'/courses/' + subject.subjectId}>فصل‌ها و درس‌نامه‌ها<ChevronLeft size={17} aria-hidden="true"/></Link>
          </footer>
        </article>
      })}</div>
    </section>}
    {!!remote.data?.bundles.length && <section className="card commerce-summary"><h2>بسته‌های پیشنهادی قابل تغییر</h2>{remote.data.bundles.map(bundle => <div key={bundle.id}><h3>{bundle.title}</h3><p>{bundle.rationale}</p><Button variant="secondary" onClick={() => setSelection(bundle.subjectIds.filter(id => remote.data!.subjects.some(subject => subject.subjectId === id && subject.available)))}>انتخاب درس‌های آمادهٔ این بسته</Button></div>)}</section>}
    <section id="subject-selection" className="card commerce-summary subject-selection" tabIndex={-1}>
      <h2>انتخاب‌های تو · {numberFa(selectedIds.length)} درس</h2>
      {selectedSubjects.length > 0 && <ul>{selectedSubjects.map(subject => <li key={subject.subjectId}>{subject.title}</li>)}</ul>}
      <p>قیمت نهایی و تخفیف را در پیش‌فاکتور می‌بینی.</p>{error && <Notice tone="error">{error}</Notice>}
      {user ? <Button disabled={!selectedIds.length} loading={busy} onClick={quote}>دریافت پیش‌فاکتور و ادامهٔ خرید<ArrowLeft size={18} aria-hidden="true"/></Button> :
        <Link className="button button-primary" to="/login" state={{ from: '/package?subjects=' + selectedIds.join(',') }}>ورود برای ادامهٔ خرید<ArrowLeft size={18} aria-hidden="true"/></Link>}
      <OnlineAccessNotice/>
    </section>
  </div>
}
export function QuoteSummary({ quote }: { quote: SubjectQuote }) {
  return <><ul className="commerce-intervals">{quote.lines.map(l => <li key={l.subjectId}><strong>{l.title}</strong><span>{toman(l.payableRial)}</span>{l.currentAccessEnd && <span>تمدید پس از پایان دسترسی فعلی: {dateFa(l.currentAccessEnd)}</span>}</li>)}</ul>
    <dl className="commerce-order-facts"><div><dt>جمع قیمت درس‌ها</dt><dd>{toman(quote.subtotalRial)}</dd></div><div><dt>تخفیف {quote.discountPercent}٪</dt><dd>{toman(quote.discountRial)}</dd></div><div><dt>مبلغ پرداخت</dt><dd><strong>{toman(quote.payableRial)}</strong></dd></div></dl></>
}
export function SubjectCheckoutPage() {
  const now = useNow()
  const { user, loading } = useAppState()
  const [params] = useSearchParams(), id = params.get('quote') || '', orderId = params.get('order') || ''
  const fetcher = useCallback(async () => !user ? null : orderId ? subjectsApi.detail(orderId).then(d => d.quote) : id ? subjectsApi.readQuote(id) : null, [user, id, orderId])
  const remote = useRemote(fetcher)
  const [renewal, setRenewal] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const submitting = useRef(false)
  const { waiting, respectRetryAfter } = usePaymentCooldown()
  const navigate = useNavigate()
  if (loading) return <Skeleton/>
  if (!user) return <Navigate to="/login" replace state={{ from: '/checkout?' + params.toString() }}/>
  const quote = remote.data
  const expired = !!quote && Date.parse(quote.expiresAt) <= now
  const needsRenewal = !!quote?.lines.some(l => l.currentAccessEnd && Date.parse(l.currentAccessEnd) > now)
  const pay = async () => {
    if (submitting.current || !quote) return
    submitting.current = true; setBusy(true); setError(''); const token = session.get()
    try {
      const key = `itatest:subject-checkout:${user.id}:${quote.id}`
      let request = localStorage.getItem(key)
      if (!request) { request = crypto.randomUUID(); localStorage.setItem(key, request) }
      const response = orderId ? await subjectsApi.resume(orderId) : await subjectsApi.checkout(quote.id, request, renewal)
      if (session.get() !== token) return
      const url = new URL(response.redirectUrl)
      if (url.origin === location.origin) navigate(url.pathname.replace(import.meta.env.BASE_URL.replace(/\/$/, ''), '') + url.search)
      else location.assign(url.href)
    } catch (e) { respectRetryAfter(e); setError(e instanceof Error ? e.message : 'نتیجهٔ درخواست مشخص نیست؛ همین خرید را دوباره بررسی کن.') }
    finally { submitting.current = false; setBusy(false) }
  }
  return <div className="container commerce-page"><PageHeader title="بررسی خرید" description="پرداخت یک‌باره و دسترسی جداگانهٔ ۱۲ماهه برای هر درس"/><CommerceLoading {...remote} retry={remote.reload}/>
    {quote && <Card className="commerce-summary"><QuoteSummary quote={quote}/><p>دسترسی هر درس از زمان تأیید سرور آغاز می‌شه و ۱۲ ماه تقویمی به وقت UTC اعتبار داره. برای تمدید، دورهٔ جدید پس از پایان دسترسی پیوستهٔ فعلی شروع می‌شه؛ زمان باقی‌مونده از بین نمی‌ره.</p><p>دسترسی شامل منابع منتشرشده و بازبینی‌شدهٔ همان درس است. امکان شروع آزمون کامل جداگانه بررسی می‌شه.</p>
      {needsRenewal && <label><input type="checkbox" checked={renewal} onChange={e => setRenewal(e.target.checked)}/> می‌دونم درس‌های فعال دوباره خریداری می‌شن و یک دورهٔ ۱۲ماهه به پایان دسترسی‌شون اضافه می‌شه.</label>}
      <p>اعتبار پیش‌فاکتور: {dateFa(quote.expiresAt)}</p>{expired && !orderId && <Notice tone="warning">پیش‌فاکتور منقضی شده؛ از فهرست درس‌ها قیمت تازه دریافت کن.</Notice>}{error && <Notice tone="error">{error}</Notice>}
      <Button onClick={pay} disabled={busy || waiting || (expired && !orderId) || (needsRenewal && !renewal)}>{busy ? 'در حال اتصال…' : orderId ? 'ادامهٔ همین سفارش' : 'ثبت سفارش و رفتن به درگاه'}</Button></Card>}
    <Link className="button button-secondary" to="/package">بازگشت به انتخاب درس‌ها</Link><Link className="text-link" to="/student/profile">سوابق خرید</Link></div>
}
export function DevelopmentPaymentPage() {
  const [params] = useSearchParams(), id = params.get('order') || ''
  const { user, loading } = useAppState()
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const navigate = useNavigate()
  const fetcher = useCallback(() => user && id ? subjectsApi.detail(id) : Promise.resolve(null), [user, id])
  const remote = useRemote(fetcher)
  if (loading) return <Skeleton/>
  if (!user) return <Navigate to="/login" state={{ from: '/checkout/development?order=' + id }}/>
  const finish = async (outcome: string) => {
    setBusy(true); setError(''); const token = session.get()
    try { await subjectsApi.developmentPayment(id, outcome); if (session.get() === token) navigate('/checkout/success?order=' + id) }
    catch (e) { setError(e instanceof Error ? e.message : 'بررسی پرداخت ممکن نشد.') }
    finally { setBusy(false) }
  }
  return <div className="container commerce-page"><PageHeader title="درگاه آزمایشی محلی" description="هیچ پولی جابه‌جا نمی‌شه. این مسیر فقط در محیط توسعه فعال است."/><CommerceLoading {...remote} retry={remote.reload}/>
    {remote.data?.order.provider === 'MOCK' && <Card>{remote.data.quote && <QuoteSummary quote={remote.data.quote}/>}<div className="commerce-actions"><Button disabled={busy} onClick={() => finish('success')}>پرداخت موفق آزمایشی</Button><Button variant="secondary" disabled={busy} onClick={() => finish('failed')}>پرداخت ناموفق آزمایشی</Button><Button variant="secondary" disabled={busy} onClick={() => finish('cancelled')}>انصراف از پرداخت</Button></div></Card>}{error && <Notice tone="error">{error}</Notice>}</div>
}
export function SubjectAccessList() {
  const now = useNow()
  const remote = useRemote(subjectsApi.access)
  const catalog = useRemote(subjectsApi.catalog)
  return <section className="commerce-subscription"><h2>دسترسی درس‌های من</h2><CommerceLoading {...remote} retry={remote.reload}/>{!remote.busy && !remote.data?.length && <p>هنوز دسترسی درسی ثبت نشده.</p>}
    <ul className="commerce-intervals">{remote.data?.map(a => <li key={a.id}><strong>{catalog.data?.subjects.find(s => s.subjectId === a.subjectId)?.title || a.subjectId}</strong><Badge>{subjectState(a, now)}</Badge><span>{dateFa(a.startsAt)} تا {dateFa(a.expiresAt)}؛ از زمان پایان، دسترسی این دوره بسته می‌شه.</span></li>)}</ul><Link className="button button-secondary" to="/package">انتخاب درس یا تمدید</Link></section>
}
export function SubjectOrderDetails({ id }: { id: string }) {
  const fetcher = useCallback(() => subjectsApi.detail(id), [id])
  const remote = useRemote(fetcher)
  return <><CommerceLoading {...remote} retry={remote.reload}/>{remote.data?.quote && <QuoteSummary quote={remote.data.quote}/>}<Link className="button button-secondary" to="/student/content">کتابخانهٔ من</Link></>
}
