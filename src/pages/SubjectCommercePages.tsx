import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronDown, ChevronLeft } from 'lucide-react'
import { useAppState } from '../state/AppState'
import { cent, courseTitle, dateFa, session } from '../services/cent'
import { subjectsApi, subjectState, toman, durationLabel, type ContentCounts, type SubjectQuote } from '../services/subjects'
import { useRemote } from '../components/CentUI'
import { Badge, Button, Card, Notice, PageHeader, Skeleton } from '../components/UI'
import { CourseIcon } from '../components/CourseIcon'
import { hasCoursePurchase, numberFa } from '../services/commerce'
import { CommerceHero, CommerceLoading } from '../components/CommerceUI'
import { CoursePurchaseOptions, PlanPrice } from '../components/CoursePurchaseOptions'
import { cartHash, cartKey, cartQuoteKey, updateCourseCart, useAddToCourseCart, useCourseCart } from '../state/courseCart'
import { useCommerceAccess } from '../services/useCommerceAccess'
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
  const remote = useRemote(subjectsApi.catalog)
  const status = useRemote(cent.status)
  const trainingAccess = useCommerceAccess()
  const library = trainingAccess.library
  const checkingAccess = !!trainingAccess.user && !library
  const [params] = useSearchParams()
  const { hash } = useLocation()
  const cart = useCourseCart()
  const add = useAddToCourseCart(remote.data?.packages ?? [])
  const subjects = remote.data?.subjects ?? []
  const ownedCourses = new Set(subjects.filter(subject =>
    hasCoursePurchase(library, subject.subjectId, subject.trainingId, now)).map(subject => subject.subjectId))
  const trainingsForSale = remote.data?.products?.filter(product => product.kind === 'TRAINING' && product.active) ?? []
  const packages = (remote.data?.packages ?? []).filter(pack => pack.active).map(pack => ({
    ...pack,
    purchasable: pack.plans.length > 0 && pack.subjectIds.every(id => subjects.some(subject => subject.subjectId === id && subject.available)),
  }))
  const focus = params.get('subjects')
  useEffect(() => {
    if (remote.data && (hash === '#store-packages' || (focus && hash === '#shop-' + focus))) {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
    }
  }, [focus, hash, remote.data])
  return <div className="container commerce-page subject-catalog-page">
    <CommerceHero title="خرید دوره‌ها و بسته‌های CEnT-S" description="بسته یا درس را انتخاب کن و با مدت دسترسی دلخواه به سبد خرید اضافه کن."/>
    <CommerceLoading {...remote} retry={remote.reload}/>
    {trainingAccess.user && trainingAccess.error && <CommerceLoading {...trainingAccess} retry={trainingAccess.reload}/>}
    {status.data?.payments === 'DEVELOPMENT_MOCK' && <Notice tone="warning">این محیط برای خرید آزمایشی است؛ هیچ پولی جابه‌جا نمی‌شه.</Notice>}
    {packages.length > 0 && <section id="store-packages" tabIndex={-1} aria-labelledby="store-packages-title">
      <h2 id="store-packages-title">بسته‌های آموزشی</h2>
      <div className="subject-course-grid">{packages.map(pack => {
        const containsOwnedCourse = pack.subjectIds.some(id => ownedCourses.has(id))
        return <article className="subject-course-card" key={pack.id}>
          <header className="subject-course-heading"><h3>{pack.title}</h3></header>
          <div className="subject-course-content"><ul>{pack.subjectIds.map(id =>
            <li key={id}>{subjects.find(subject => subject.subjectId === id)?.title ?? id}</li>)}</ul></div>
          <footer className="subject-course-footer">
            {pack.plans.length > 0 && <CoursePurchaseOptions title={pack.title} plans={pack.plans} disabled={!pack.purchasable || containsOwnedCourse || checkingAccess}
              onAdd={months => add({ id: pack.id, months, isPackage: true }, pack.title, pack.subjectIds)}/>}
            {!pack.purchasable && <Badge tone="warning">{pack.plans.length ? 'فروش درس‌های بسته هنوز آماده نیست' : 'قیمت بسته هنوز تعیین نشده است'}</Badge>}
            {containsOwnedCourse && <Badge tone="warning">به یکی از درس‌های این بسته از قبل دسترسی داری.</Badge>}
          </footer>
        </article>
      })}</div>
    </section>}
    {!!remote.data && <section aria-labelledby="subject-catalog-title">
      <h2 id="subject-catalog-title">دوره‌های تکی</h2>
      <div className="subject-course-grid">{subjects.map(subject => {
        const directProducts = trainingsForSale.filter(product => product.trainingId === subject.trainingId)
        const alreadyOwned = ownedCourses.has(subject.subjectId)
        const owned = library?.subjectAccess?.filter(item => item.subjectId === subject.subjectId && !item.revokedAt) ?? []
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
              <p>منتشرنشده: <Counts value={subject.draft}/></p>
            </details>
            {permanent ? <p className="subject-course-access">دسترسی دائمی داری.</p> :
              accessEnd && <p className="subject-course-access">دسترسی ثبت‌شده تا {dateFa(accessEnd)}</p>}
          </div>
          <footer className="subject-course-footer">
            {alreadyOwned ? <Link className="button button-secondary" to="/student/content">دسترسی داری · کتابخانهٔ من</Link> : <>
              {!checkingAccess &&
              directProducts.map(product => <Link key={product.id} className="button button-primary" to={`/checkout?product=${product.id}`}>
                خرید دائمی {product.title} · {toman(product.priceRial)}
              </Link>)}
              {subject.available && subject.plans.length ? <CoursePurchaseOptions title={subject.title} plans={subject.plans} disabled={checkingAccess}
                onAdd={months => add({ id: subject.subjectId, months, isPackage: false }, subject.title, [subject.subjectId])}/> :
                directProducts.length === 0 && <Badge tone="warning">
                  {subject.available ? 'فروش تکی غیرفعال است' : 'فعلاً قابل خرید نیست'}
                </Badge>}
            </>}
            <Link className="text-link" to={'/courses/' + subject.subjectId}>فصل‌ها و درس‌نامه‌ها<ChevronLeft size={17} aria-hidden="true"/></Link>
          </footer>
        </article>
      })}</div>
    </section>}
  </div>
}
export function QuoteSummary({ quote, noPayment = false }: { quote: SubjectQuote; noPayment?: boolean }) {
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
      <div><dt>مبلغ پرداخت</dt><dd><strong>{toman(noPayment ? 0 : quote.payableRial)}</strong></dd></div></dl></>
}
export function SubjectCheckoutPage() {
  const now = useNow()
  const { user, loading } = useAppState()
  const [params] = useSearchParams(), id = params.get('quote') || '', orderId = params.get('order') || ''
  const fetcher = useCallback(async () => !user ? null : orderId ? subjectsApi.detail(orderId).then(d => d.quote) : id ? subjectsApi.readQuote(id) : null, [user, id, orderId])
  const remote = useRemote(fetcher)
  const status = useRemote(cent.status)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const submitting = useRef(false)
  const { waiting, respectRetryAfter } = usePaymentCooldown()
  const navigate = useNavigate()
  if (loading) return <Skeleton/>
  if (!user) return <Navigate to="/login" replace state={{ from: '/checkout?' + params.toString() }}/>
  const quote = remote.data
  const noPayment = !orderId && status.data?.payments === 'NO_PAYMENT'
  const expired = !!quote && Date.parse(quote.expiresAt) <= now
  const pay = async () => {
    if (submitting.current || !quote) return
    submitting.current = true; setBusy(true); setError(''); const token = session.get()
    try {
      const key = `itatest:subject-checkout:${user.id}:${quote.id}`
      let request = localStorage.getItem(key)
      if (!request) { request = crypto.randomUUID(); localStorage.setItem(key, request) }
      const response = orderId ? await subjectsApi.resume(orderId) : await subjectsApi.checkout(quote.id, request)
      if (session.get() !== token) return
      if (response.provider === 'NO_PAYMENT') {
        navigate(`/checkout/success?order=${response.id}`)
        return
      }
      const url = new URL(response.redirectUrl)
      if (url.origin === location.origin) navigate(url.pathname.replace(import.meta.env.BASE_URL.replace(/\/$/, ''), '') + url.search)
      else location.assign(url.href)
    } catch (e) { respectRetryAfter(e); setError(e instanceof Error ? e.message : 'نتیجهٔ درخواست مشخص نیست؛ همین خرید را دوباره بررسی کن.') }
    finally { submitting.current = false; setBusy(false) }
  }
  return <div className="container commerce-page"><PageHeader title="بررسی خرید"/><CommerceLoading {...remote} retry={remote.reload}/>
    {quote && <Card className="commerce-summary"><QuoteSummary quote={quote} noPayment={noPayment}/><p>{noPayment ? 'با ثبت سفارش، دسترسی برای مدت انتخابی بدون پرداخت فعال می‌شود.' : 'با تأیید پرداخت، دسترسی به منابع منتشرشدهٔ درس‌ها طبق مدت انتخابی فعال می‌شه.'}</p>
      <p>اعتبار پیش‌فاکتور: {dateFa(quote.expiresAt)}</p>{expired && !orderId && <Notice tone="warning">پیش‌فاکتور منقضی شده؛ از فهرست درس‌ها قیمت تازه دریافت کن.</Notice>}{error && <Notice tone="error">{error}</Notice>}
      <Button onClick={pay} disabled={busy || waiting || (!orderId && expired)}>{busy ? 'در حال ثبت…' : orderId ? 'ادامهٔ همین سفارش' : noPayment ? 'ثبت سفارش بدون پرداخت' : 'ثبت سفارش و رفتن به درگاه'}</Button></Card>}
    <Link className="button button-secondary" to={'/package' + cartHash}>بازگشت به سبد خرید</Link><Link className="text-link" to="/student/profile">سوابق خرید</Link></div>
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
  const courses = useRemote(cent.courses)
  return <section className="commerce-subscription"><h2>دسترسی درس‌های من</h2><CommerceLoading {...remote} retry={remote.reload}/>{!remote.busy && !remote.data?.length && <p>هنوز دسترسی درسی ثبت نشده.</p>}
    <ul className="commerce-intervals">{remote.data?.map(a => <li key={a.id}><strong>{courseTitle(courses.data, a.subjectId)}</strong><Badge>{subjectState(a, now)}</Badge><span>{dateFa(a.startsAt)} {a.expiresAt ? 'تا ' + dateFa(a.expiresAt) : '· دسترسی دائمی'}</span></li>)}</ul><Link className="button button-secondary" to="/package">انتخاب درس یا تمدید</Link></section>
}
export function SubjectOrderDetails({ id }: { id: string }) {
  const fetcher = useCallback(() => subjectsApi.detail(id), [id])
  const remote = useRemote(fetcher)
  useEffect(() => {
    const quote = remote.data?.quote
    if (remote.data?.order.status !== 'PAID' || !quote?.items || localStorage.getItem(cartQuoteKey) !== quote.id) return
    const purchased = quote.items.map(item => item.selection)
    updateCourseCart(items => items.filter(item =>
      !purchased.some(selection => cartKey(selection) === cartKey(item) && selection.months === item.months)))
    localStorage.removeItem(cartQuoteKey)
  }, [remote.data])
  return <><CommerceLoading {...remote} retry={remote.reload}/>{remote.data?.quote && <QuoteSummary quote={remote.data.quote} noPayment={remote.data.order.provider === 'NO_PAYMENT'}/>}<Link className="button button-secondary" to="/student/content">کتابخانهٔ من</Link></>
}
