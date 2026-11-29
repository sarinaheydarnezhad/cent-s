import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronDown, ChevronLeft } from 'lucide-react'
import { useAppState } from '../state/AppState'
import { cent, dateFa, session } from '../services/cent'
import { subjectsApi, subjectState, toman, durationLabel, payablePrice, type CartSelection, type ContentCounts, type SalePlan, type SubjectQuote } from '../services/subjects'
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
function PlanPrice({ plan }: { plan: SalePlan }) {
  return <span className="commerce-plan-price">
    {plan.salePriceRial !== null && <del aria-label="قیمت اصلی">{toman(plan.priceRial)}</del>}
    <strong>{toman(payablePrice(plan))}</strong>
  </span>
}

function PurchaseOptions({ title, plans, onAdd, disabled }: {
  title: string; plans: SalePlan[]; onAdd: (months: number) => void; disabled: boolean
}) {
  const [months, setMonths] = useState(plans[0]?.months)
  const plan = plans.find(item => item.months === months) ?? plans[0]
  if (!plan) return null
  return <div className="commerce-plan-options">
    <label>مدت دسترسی
      <select aria-label={'مدت دسترسی ' + title} value={plan.months} onChange={event => setMonths(Number(event.target.value))}>
        {plans.map(item => <option key={item.months} value={item.months}>{durationLabel(item.months)} · {toman(payablePrice(item))}</option>)}
      </select>
    </label>
    <PlanPrice plan={plan}/>
    <Button disabled={disabled} onClick={() => onAdd(plan.months)}>افزودن به سبد خرید</Button>
  </div>
}

const cartStorageKey = 'itatest:course-cart'
const cartQuoteKey = 'itatest:course-cart-quote'
const cartKey = (item: CartSelection) => (item.isPackage ? 'package:' : 'course:') + item.id
function readCart(): CartSelection[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(cartStorageKey) ?? '[]')
    if (!Array.isArray(rows)) return []
    return rows.filter(row => row && typeof row.id === 'string' && typeof row.isPackage === 'boolean' &&
      Number.isInteger(row.months) && row.months >= 0 && row.months <= 12)
  } catch { return [] }
}

export function SubjectCatalogPage() {
  const now = useNow()
  const { user } = useAppState()
  const remote = useRemote(subjectsApi.catalog)
  const status = useRemote(cent.status)
  const fetchAccess = useCallback(() => user ? subjectsApi.access() : Promise.resolve([]), [user])
  const access = useRemote(fetchAccess)
  const [params] = useSearchParams()
  const { hash } = useLocation()
  const [cart, setCart] = useState(readCart)
  const [cartError, setCartError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const navigate = useNavigate()
  const packages = remote.data?.packages ?? []
  const subjects = remote.data?.subjects ?? []
  const focus = params.get('subjects')
  useEffect(() => {
    if (hash === '#shopping-cart' || (focus && hash === '#shop-' + focus && remote.data)) {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
    }
  }, [focus, hash, remote.data])
  const rows = cart.map(selection => {
    const course = selection.isPackage ? null : subjects.find(item => item.subjectId === selection.id && item.available)
    const pack = selection.isPackage ? packages.find(item => item.id === selection.id) : null
    const item = course ?? pack
    return { selection, title: item?.title, plan: item?.plans.find(p => p.months === selection.months),
      subjectIds: course ? [course.subjectId] : pack?.subjectIds ?? [] }
  })
  const available = rows.every(row => row.plan)
  const total = rows.reduce((sum, row) => sum + (row.plan ? payablePrice(row.plan) : 0), 0)

  function changeCart(next: CartSelection[]) {
    setCart(next)
    localStorage.setItem(cartStorageKey, JSON.stringify(next))
  }
  function add(selection: CartSelection, title: string, subjectIds: string[]) {
    const key = cartKey(selection)
    setNotice('')
    setCartError('')
    if (rows.some(row => cartKey(row.selection) !== key && row.subjectIds.some(id => subjectIds.includes(id)))) {
      setNotice('یکی از درس‌های این گزینه در سبد خرید است. ابتدا گزینهٔ قبلی را حذف کن.')
      return
    }
    changeCart([...cart.filter(item => cartKey(item) !== key), selection])
    setNotice(title + ' · ' + durationLabel(selection.months) + ' در سبد خرید ثبت شد.')
  }
  async function quote() {
    if (!cart.length || !available || submitting.current) return
    submitting.current = true
    setBusy(true)
    setCartError('')
    const token = session.get()
    try {
      const q = await subjectsApi.quote(cart)
      if (session.get() === token) {
        localStorage.setItem(cartQuoteKey, q.id)
        navigate('/checkout?quote=' + q.id)
      }
    } catch (e) { setCartError(e instanceof Error ? e.message : 'دریافت پیش‌فاکتور ممکن نشد.') }
    finally { submitting.current = false; setBusy(false) }
  }

  return <div className="container commerce-page subject-catalog-page">
    <CommerceHero title="خرید دوره‌ها و بسته‌های CEnT-S" description="بسته یا درس را انتخاب کن و با مدت دسترسی دلخواه به سبد خرید اضافه کن."/>
    <CommerceLoading {...remote} retry={remote.reload}/>
    {status.data?.payments === 'DEVELOPMENT_MOCK' && <Notice tone="warning">این محیط برای خرید آزمایشی است؛ هیچ پولی جابه‌جا نمی‌شه.</Notice>}
    <div className="subject-catalog-heading">
      <a href="#shopping-cart" className="button button-secondary">سبد خرید ({numberFa(cart.length)})<ChevronDown size={18} aria-hidden="true"/></a>
      <span role="status">{notice}</span>
    </div>
    {packages.length > 0 && <section aria-labelledby="store-packages-title">
      <h2 id="store-packages-title">بسته‌های آموزشی</h2>
      <div className="subject-course-grid">{packages.map(pack => <article className="subject-course-card" key={pack.id}>
        <header className="subject-course-heading"><h3>{pack.title}</h3></header>
        <div className="subject-course-content"><ul>{pack.subjectIds.map(id =>
          <li key={id}>{subjects.find(subject => subject.subjectId === id)?.title}</li>)}</ul></div>
        <footer className="subject-course-footer"><PurchaseOptions title={pack.title} plans={pack.plans} disabled={busy}
          onAdd={months => add({ id: pack.id, months, isPackage: true }, pack.title, pack.subjectIds)}/></footer>
      </article>)}</div>
    </section>}
    {!!remote.data && <section aria-labelledby="subject-catalog-title">
      <h2 id="subject-catalog-title">دوره‌های تکی</h2>
      <div className="subject-course-grid">{subjects.map(subject => {
        const owned = access.data?.filter(item => item.subjectId === subject.subjectId && !item.revokedAt) ?? []
        const permanent = owned.some(item => item.expiresAt === null && Date.parse(item.startsAt) <= now)
        const accessEnd = owned.map(item => item.expiresAt).filter((end): end is string => !!end && Date.parse(end) > now).sort().at(-1)
        return <article className="subject-course-card" id={'shop-' + subject.subjectId} data-subject={subject.subjectId}
          data-selected={focus === subject.subjectId || cart.some(item => !item.isPackage && item.id === subject.subjectId)} key={subject.subjectId}>
          <header className="subject-course-heading"><CourseIcon code={subject.subjectId}/>
            <div><h3>{subject.title}</h3><p lang="en"><bdi>{subject.englishTitle}</bdi></p></div>
          </header>
          <div className="subject-course-content">
            <dl className="subject-course-stats" aria-label="محتوای منتشرشده">
              <div><dt>فصل</dt><dd>{numberFa(subject.published.chapters)}</dd></div>
              <div><dt>مبحث</dt><dd>{numberFa(subject.published.topics)}</dd></div>
              <div><dt>درس</dt><dd>{numberFa(subject.published.lessons)}</dd></div>
            </dl>
            <details className="subject-course-details"><summary>جزئیات محتوا<ChevronDown size={16} aria-hidden="true"/></summary>
              <p>{subject.description}</p><p>منتشرشده: <Counts value={subject.published}/></p>
              <p>بازبینی اولیه: <Counts value={subject.reviewed}/></p><p>منتشرنشده: <Counts value={subject.draft}/></p>
            </details>
            {permanent ? <p className="subject-course-access">دسترسی دائمی داری.</p> :
              accessEnd && <p className="subject-course-access">دسترسی ثبت‌شده تا {dateFa(accessEnd)}</p>}
          </div>
          <footer className="subject-course-footer">
            {subject.available && subject.plans.length ? <PurchaseOptions title={subject.title} plans={subject.plans} disabled={busy || permanent}
              onAdd={months => add({ id: subject.subjectId, months, isPackage: false }, subject.title, [subject.subjectId])}/> :
              <Badge tone="warning">{subject.available ? 'فروش تکی غیرفعال است' : 'فعلاً قابل خرید نیست'}</Badge>}
            <Link className="text-link" to={'/courses/' + subject.subjectId}>فصل‌ها و درس‌نامه‌ها<ChevronLeft size={17} aria-hidden="true"/></Link>
          </footer>
        </article>
      })}</div>
    </section>}
    <section id="shopping-cart" className="card commerce-summary subject-selection" tabIndex={-1}>
      <h2>سبد خرید ({numberFa(cart.length)})</h2>
      {!cart.length && <p>سبد خرید خالی است.</p>}
      {cart.length > 0 && <ul className="commerce-intervals">{rows.map(({ selection, title, plan }) =>
        <li key={cartKey(selection)}><strong>{title ?? 'گزینهٔ قبلی'}</strong>
          <span>{durationLabel(selection.months)}</span>
          {plan ? <PlanPrice plan={plan}/> : <span>فعلاً قابل خرید نیست</span>}
          <Button variant="secondary" disabled={busy} onClick={() => {
            changeCart(cart.filter(item => cartKey(item) !== cartKey(selection)))
            setCartError('')
          }}>حذف از سبد</Button>
        </li>)}</ul>}
      {cart.length > 0 && available && <p><strong>جمع سبد خرید · {toman(total)}</strong></p>}
      {cartError && <Notice tone="error">{cartError}</Notice>}
      {cart.length > 0 && available && (user ?
        <Button loading={busy} onClick={quote}>ادامه به پرداخت<ArrowLeft size={18} aria-hidden="true"/></Button> :
        <Link className="button button-primary" to="/login" state={{ from: '/package#shopping-cart' }}>ورود برای ادامهٔ خرید<ArrowLeft size={18} aria-hidden="true"/></Link>)}
      <OnlineAccessNotice/>
    </section>
  </div>
}
export function QuoteSummary({ quote }: { quote: SubjectQuote }) {
  return <><ul className="commerce-intervals">{quote.items ? quote.items.map(item => <li key={cartKey(item.selection)}>
    <strong>{item.title}</strong><span>{durationLabel(item.plan.months)}</span><PlanPrice plan={item.plan}/>
    {item.selection.isPackage && <span>{quote.lines.filter(line => item.subjectIds.includes(line.subjectId)).map(line => line.title).join('، ')}</span>}
  </li>) : quote.lines.map(line => <li key={line.subjectId}>
    <strong>{line.title}</strong><span>{durationLabel(line.months ?? 12)}</span><span>{toman(line.payableRial)}</span>
  </li>)}</ul>
    {quote.lines.filter(line => line.currentAccessEnd).map(line => <p key={line.subjectId}>
      تمدید {line.title} پس از پایان دسترسی فعلی در {dateFa(line.currentAccessEnd!)}
    </p>)}
    <dl className="commerce-order-facts"><div><dt>جمع قیمت اصلی</dt><dd>{toman(quote.subtotalRial)}</dd></div>
      {quote.discountRial > 0 && <div><dt>تخفیف</dt><dd>{toman(quote.discountRial)}</dd></div>}
      <div><dt>مبلغ پرداخت</dt><dd><strong>{toman(quote.payableRial)}</strong></dd></div></dl></>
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
  return <div className="container commerce-page"><PageHeader title="بررسی خرید"/><CommerceLoading {...remote} retry={remote.reload}/>
    {quote && <Card className="commerce-summary"><QuoteSummary quote={quote}/><p>با تأیید پرداخت، دسترسی به منابع منتشرشده و بازبینی‌شدهٔ درس‌ها طبق مدت انتخابی فعال می‌شه. دورهٔ تمدیدی از پایان دسترسی فعلی شروع می‌شه.</p>
      {needsRenewal && !orderId && <label><input type="checkbox" checked={renewal} onChange={e => setRenewal(e.target.checked)}/> تمدید درس‌های فعال برای مدت انتخابی را تأیید می‌کنم.</label>}
      <p>اعتبار پیش‌فاکتور: {dateFa(quote.expiresAt)}</p>{expired && !orderId && <Notice tone="warning">پیش‌فاکتور منقضی شده؛ از فهرست درس‌ها قیمت تازه دریافت کن.</Notice>}{error && <Notice tone="error">{error}</Notice>}
      <Button onClick={pay} disabled={busy || waiting || (!orderId && (expired || (needsRenewal && !renewal)))}>{busy ? 'در حال اتصال…' : orderId ? 'ادامهٔ همین سفارش' : 'ثبت سفارش و رفتن به درگاه'}</Button></Card>}
    <Link className="button button-secondary" to="/package#shopping-cart">بازگشت به سبد خرید</Link><Link className="text-link" to="/student/profile">سوابق خرید</Link></div>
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
    <ul className="commerce-intervals">{remote.data?.map(a => <li key={a.id}><strong>{catalog.data?.subjects.find(s => s.subjectId === a.subjectId)?.title || a.subjectId}</strong><Badge>{subjectState(a, now)}</Badge><span>{dateFa(a.startsAt)} {a.expiresAt ? 'تا ' + dateFa(a.expiresAt) : '· دسترسی دائمی'}</span></li>)}</ul><Link className="button button-secondary" to="/package">انتخاب درس یا تمدید</Link></section>
}
export function SubjectOrderDetails({ id }: { id: string }) {
  const fetcher = useCallback(() => subjectsApi.detail(id), [id])
  const remote = useRemote(fetcher)
  useEffect(() => {
    const quote = remote.data?.quote
    if (remote.data?.order.status !== 'PAID' || !quote?.items || localStorage.getItem(cartQuoteKey) !== quote.id) return
    const purchased = quote.items.map(item => item.selection)
    localStorage.setItem(cartStorageKey, JSON.stringify(readCart().filter(item =>
      !purchased.some(selection => cartKey(selection) === cartKey(item) && selection.months === item.months))))
    localStorage.removeItem(cartQuoteKey)
  }, [remote.data])
  return <><CommerceLoading {...remote} retry={remote.reload}/>{remote.data?.quote && <QuoteSummary quote={remote.data.quote}/>}<Link className="button button-secondary" to="/student/content">کتابخانهٔ من</Link></>
}
