import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { BookOpen, BriefcaseBusiness, CalendarDays, CheckCircle2, ChevronLeft, CreditCard, Info, Layers, PillBottle, Settings, ShoppingCart, Tag } from 'lucide-react'
import { useAppState } from '../state/AppState'
import { cent, courseTitle, dateFa, session } from '../services/cent'
import { subjectsApi, subjectState, toman, durationLabel, priceLabel, type SubjectQuote } from '../services/subjects'
import { useRemote } from '../components/CentUI'
import { Badge, Button, Card, Notice, Skeleton } from '../components/UI'
import { PanelPageHeader } from '../components/PanelPageHeader'
import { CourseIcon } from '../components/CourseIcon'
import { DiscountCodeForm } from '../components/DiscountCodeForm'
import { hasCoursePurchase, openPaymentPage } from '../services/commerce'
import { CommerceLoading } from '../components/CommerceUI'
import { CoursePurchaseOptions, PlanPrice } from '../components/CoursePurchaseOptions'
import { cartHash, cartKey, useAddToCourseCart, useCourseCart } from '../state/courseCart'
import { useCommerceAccess } from '../services/useCommerceAccess'
import { usePaymentCooldown } from '../services/usePaymentCooldown'
import '../subject-checkout.css'

function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const tick = window.setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(tick) }, [])
  return now
}

function packageIcon(title: string) {
  if (title.includes('مهندسی')) return Settings
  if (title.includes('دارو')) return PillBottle
  if (title.includes('اقتصاد') || title.includes('مدیریت')) return BriefcaseBusiness
  return Layers
}

export function CheckoutPage() {
  const [params] = useSearchParams()
  const legacyOrder = params.get('order')
  if (params.has('product')) return <Navigate to={legacyOrder ?
    '/checkout/success?' + new URLSearchParams({ order: legacyOrder }) : '/package'} replace/>
  return <SubjectCheckoutPage/>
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
  const packages = (remote.data?.packages ?? []).filter(pack => pack.active).map(pack => ({
    ...pack,
    purchasable: pack.plans.length > 0 && pack.examsAvailable !== false && pack.subjectIds.every(id => subjects.some(subject => subject.subjectId === id && subject.available)),
  }))
  const focus = params.get('subjects')
  useEffect(() => {
    if (remote.data && (hash === '#store-packages' || (focus && hash === '#shop-' + focus))) {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
    }
  }, [focus, hash, remote.data])
  return <div className="container commerce-page subject-catalog-page">
    <PanelPageHeader icon={BookOpen} artwork title="مسیر یادگیریت رو انتخاب کن"/>
    <CommerceLoading {...remote} retry={remote.reload}/>
    {trainingAccess.user && trainingAccess.error && <CommerceLoading {...trainingAccess} retry={trainingAccess.reload}/>}
    {status.data?.payments === 'DEVELOPMENT_MOCK' && <Notice tone="warning">این محیط برای خرید آزمایشی است؛ هیچ پولی جابه‌جا نمی‌شه.</Notice>}
    {packages.length > 0 && <section id="store-packages" className="subject-packages" tabIndex={-1} aria-labelledby="store-packages-title">
      <h2 id="store-packages-title"><span><Layers aria-hidden="true"/></span>بسته‌های آموزشی</h2>
      <div className="subject-course-grid">{packages.map(pack => {
        const containsOwnedCourse = pack.subjectIds.some(id => ownedCourses.has(id))
        const Icon = packageIcon(pack.title)
        return <article className="subject-course-card subject-package-card" key={pack.id}>
          <header className="subject-course-heading"><Icon aria-hidden="true"/><h3 dir="auto">{pack.title}</h3></header>
          <div className="subject-course-content">
            <ul className="subject-package-inclusions">{pack.subjectIds.map(id =>
              <li key={id}><bdi>{subjects.find(subject => subject.subjectId === id)?.title ?? id}</bdi></li>)}
              {pack.examTitles?.map((title, index) => <li key={pack.examVersionIds?.[index] ?? index}><bdi>{title}</bdi></li>)}
            </ul>
            {!pack.purchasable && <Badge tone="warning">{pack.plans.length ? 'محتوای بسته هنوز آماده نیست' : 'قیمت بسته هنوز تعیین نشده است'}</Badge>}
            {containsOwnedCourse && <Badge tone="warning">به یکی از درس‌های این بسته از قبل دسترسی داری.</Badge>}
          </div>
          {pack.plans.length > 0 && <footer className="subject-course-footer">
            <CoursePurchaseOptions variant="package" title={pack.title} plans={pack.plans} disabled={!pack.purchasable || containsOwnedCourse || checkingAccess}
              onAdd={months => add({ id: pack.id, months, isPackage: true }, pack.title, pack.subjectIds)}/>
          </footer>}
        </article>
      })}</div>
    </section>}
    {!!remote.data && <section aria-labelledby="subject-catalog-title">
      <h2 id="subject-catalog-title">دوره‌های تکی</h2>
      <div className="subject-course-grid">{subjects.map(subject => {
        const alreadyOwned = ownedCourses.has(subject.subjectId)
        const owned = library?.subjectAccess?.filter(item => item.subjectId === subject.subjectId && !item.revokedAt) ?? []
        const permanent = owned.some(item => item.expiresAt === null && Date.parse(item.startsAt) <= now)
        const accessEnd = owned.map(item => item.expiresAt).filter((end): end is string => !!end && Date.parse(end) > now).sort().at(-1)
        return <article className="subject-course-card" id={'shop-' + subject.subjectId} data-subject={subject.subjectId}
          data-selected={focus === subject.subjectId || cart.some(item => !item.isPackage && item.id === subject.subjectId)} key={subject.subjectId}>
          <header className="subject-course-heading"><CourseIcon code={subject.subjectId}/>
            <div><h3>{subject.title}</h3><p lang="en"><bdi>{subject.englishTitle}</bdi></p></div>
          </header>
          {(permanent || accessEnd) && <div className="subject-course-content">
            {permanent ? <p className="subject-course-access">دسترسی دائمی داری.</p> :
              accessEnd && <p className="subject-course-access">دسترسی ثبت‌شده تا {dateFa(accessEnd)}</p>}
          </div>}
          <footer className="subject-course-footer">
            {alreadyOwned ? <Link className="button button-secondary" to="/student/content">دسترسی داری · کتابخانهٔ من</Link> : <>
              {subject.available && subject.plans.length ? <CoursePurchaseOptions title={subject.title} plans={subject.plans} disabled={checkingAccess}
                onAdd={months => add({ id: subject.subjectId, months, isPackage: false }, subject.title, [subject.subjectId])}/> :
                <Badge tone="warning">
                  {subject.available ? 'فروش تکی غیرفعال است' : 'فعلاً قابل خرید نیست'}
                </Badge>}
            </>}
            <Link className="text-link" to={'/courses/' + subject.subjectId + '?sample=first#free-sample'}>نمونه رایگان<ChevronLeft size={17} aria-hidden="true"/></Link>
          </footer>
        </article>
      })}</div>
    </section>}
  </div>
}
function QuoteItemTitle({ title, code }: { title: string; code?: string }) {
  return code === undefined ? <strong>{title}</strong> : <span className="subject-checkout-item-title">
    <CourseIcon code={code}/><strong>{title}</strong>
  </span>
}

function QuoteItems({ quote, showIcons = false }: { quote: SubjectQuote; showIcons?: boolean }) {
  return <>
    <ul className="commerce-intervals">
      {quote.items ? quote.items.map(item => <li key={cartKey(item.selection)}>
        <QuoteItemTitle title={item.title} code={showIcons ? item.selection.isPackage ? 'package' : item.selection.id : undefined}/>
        <span>{durationLabel(item.plan.months)}</span>
        <PlanPrice plan={item.plan}/>
        {item.selection.isPackage && item.subjectIds.length > 0 && <span className="subject-checkout-package-courses">
          {quote.lines.filter(line => item.subjectIds.includes(line.subjectId)).map(line => line.title).join('، ')}
        </span>}
      </li>) : quote.lines.map(line => <li key={line.subjectId}>
        <QuoteItemTitle title={line.title} code={showIcons ? line.subjectId : undefined}/>
        <span>{durationLabel(line.months ?? 12)}</span>
        <strong className="subject-checkout-legacy-price">{toman(line.payableRial)}</strong>
      </li>)}
    </ul>
    {quote.lines.filter(line => line.currentAccessEnd).map(line => <p key={line.subjectId}>
      تمدید {line.title} پس از پایان دسترسی فعلی در {dateFa(line.currentAccessEnd!)}
    </p>)}
  </>
}

function QuoteTotals({ quote, noPayment = false, showDiscountIcon = false }: {
  quote: SubjectQuote; noPayment?: boolean; showDiscountIcon?: boolean
}) {
  return <dl className="commerce-order-facts">
    <div><dt>جمع قیمت اصلی</dt><dd>{toman(quote.subtotalRial)}</dd></div>
    {quote.discountRial > (quote.codeDiscount?.amountRial ?? 0) && <div className="subject-checkout-discount">
      <dt>{showDiscountIcon && <Tag size={16} aria-hidden="true"/>}تخفیف</dt>
      <dd>{toman((quote.discountRial - (quote.codeDiscount?.amountRial ?? 0)) * (showDiscountIcon ? -1 : 1))}</dd>
    </div>}
    {quote.codeDiscount && <div className="subject-checkout-discount">
      <dt>{showDiscountIcon && <Tag size={16} aria-hidden="true"/>}تخفیف با کد</dt>
      <dd>{toman(-quote.codeDiscount.amountRial)}</dd>
    </div>}
    <div className="subject-checkout-total">
      <dt>مبلغ پرداخت</dt><dd><strong>{priceLabel(noPayment ? 0 : quote.payableRial)}</strong></dd>
    </div>
  </dl>
}

export function QuoteSummary({ quote, noPayment = false }: { quote: SubjectQuote; noPayment?: boolean }) {
  return <><QuoteItems quote={quote}/><QuoteTotals quote={quote} noPayment={noPayment}/></>
}
export function SubjectCheckoutPage() {
  const now = useNow()
  const { user, loading } = useAppState()
  const [params] = useSearchParams(), id = params.get('quote') || '', orderId = params.get('order') || ''
  const fetcher = useCallback(async () => !user ? null : orderId ? subjectsApi.detail(orderId).then(d => d.quote) : id ? subjectsApi.readQuote(id) : null, [user, id, orderId])
  const remote = useRemote(fetcher)
  const status = useRemote(cent.status)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [discountBusy, setDiscountBusy] = useState(false)
  const [discounted, setDiscounted] = useState<{ baseId: string; userId: string; quote: SubjectQuote } | null>(null)
  const submitting = useRef(false)
  const { waiting, respectRetryAfter } = usePaymentCooldown()
  const navigate = useNavigate()
  if (loading) return <Skeleton/>
  if (!user) return <Navigate to="/login" replace state={{ from: '/checkout?' + params.toString() }}/>
  const baseQuote = remote.data
  const quote = discounted?.baseId === baseQuote?.id && discounted?.userId === user.id ? discounted.quote : baseQuote
  const noPayment = !orderId && status.data?.payments === 'NO_PAYMENT'
  const free = noPayment || quote?.payableRial === 0
  const expired = !!quote && Date.parse(quote.expiresAt) <= now
  const applyDiscount = async (code: string) => {
    if (!baseQuote || submitting.current) return
    const token = session.get()
    submitting.current = true; setDiscountBusy(true); setError('')
    try {
      const applied = await subjectsApi.applyDiscount(baseQuote.id, code)
      if (session.get() === token) setDiscounted({ baseId: baseQuote.id, userId: user.id, quote: applied })
    } finally { submitting.current = false; setDiscountBusy(false) }
  }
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
      else openPaymentPage(url)
    } catch (e) { respectRetryAfter(e); setError(e instanceof Error ? e.message : 'نتیجهٔ درخواست مشخص نیست؛ همین خرید را دوباره بررسی کن.') }
    finally { submitting.current = false; setBusy(false) }
  }
  return <div className="subject-checkout" dir="rtl">
    <div className="subject-checkout-inner">
      <PanelPageHeader className="subject-checkout-header" title="بررسی خرید" icon={ShoppingCart}
        description="جزئیات سفارش خود را بررسی و ثبت نهایی کنید."
        action={<Link className="button button-secondary subject-checkout-back" to={'/package' + cartHash}>
          بازگشت به سبد خرید<ChevronLeft size={18} aria-hidden="true"/>
        </Link>}/>
      <CommerceLoading {...remote} retry={remote.reload}/>
      {quote && <div className="subject-checkout-grid">
        <section className="subject-checkout-panel subject-checkout-items" aria-labelledby="checkout-items-title">
          <h2 id="checkout-items-title"><Layers aria-hidden="true"/>سرفصل‌های انتخابی</h2>
          <QuoteItems quote={quote} showIcons/>
        </section>
        <section className="subject-checkout-panel subject-checkout-payment" aria-labelledby="checkout-payment-title">
          <h2 id="checkout-payment-title"><CreditCard aria-hidden="true"/>جمع‌بندی پرداخت</h2>
          {!orderId && !expired && (baseQuote?.payableRial ?? 0) > 0 && <DiscountCodeForm key={`${user.id}:${id}`} appliedCode={quote.codeDiscount?.code}
            disabled={busy} apply={applyDiscount} remove={() => { setDiscounted(null); setError('') }}/>}
          <QuoteTotals quote={quote} noPayment={noPayment} showDiscountIcon/>
          <p className="subject-checkout-validity"><CalendarDays size={20} aria-hidden="true"/>
            <span>اعتبار پیش‌فاکتور تا <time dateTime={quote.expiresAt}>{dateFa(quote.expiresAt)}</time></span>
          </p>
          <p className="subject-checkout-note"><Info size={20} aria-hidden="true"/>
            <span>{free ? 'با ثبت سفارش، دسترسی برای مدت انتخابی بدون پرداخت فعال می‌شود.' : 'با تأیید پرداخت، دسترسی به منابع منتشرشدهٔ درس‌ها طبق مدت انتخابی فعال می‌شود.'}</span>
          </p>
          {expired && !orderId && <Notice tone="warning">پیش‌فاکتور منقضی شده؛ از فهرست درس‌ها قیمت تازه دریافت کن.</Notice>}
          {error && <Notice tone="error" live="assertive">{error}</Notice>}
          <Button className="subject-checkout-pay" fullWidth loading={busy} loadingLabel="در حال ثبت…"
            onClick={pay} disabled={discountBusy || waiting || (!orderId && expired)}>
            <CreditCard size={21} aria-hidden="true"/>
            {orderId ? 'ادامهٔ همین سفارش' : free ? 'ثبت سفارش بدون پرداخت' : 'ثبت سفارش و رفتن به درگاه'}
          </Button>
        </section>
      </div>}
      <Link className="text-link subject-checkout-history" to="/student/profile">سوابق خرید</Link>
    </div>
  </div>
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
  return <div className="container commerce-page"><PanelPageHeader title="درگاه آزمایشی محلی" icon={CreditCard} description="هیچ پولی جابه‌جا نمی‌شه. این مسیر فقط در محیط توسعه فعال است."/><CommerceLoading {...remote} retry={remote.reload}/>
    {remote.data?.order.provider === 'MOCK' && <Card>{remote.data.quote && <QuoteSummary quote={remote.data.quote}/>}<div className="commerce-actions"><Button disabled={busy} onClick={() => finish('success')}>پرداخت موفق آزمایشی</Button><Button variant="secondary" disabled={busy} onClick={() => finish('failed')}>پرداخت ناموفق آزمایشی</Button><Button variant="secondary" disabled={busy} onClick={() => finish('cancelled')}>انصراف از پرداخت</Button></div></Card>}{error && <Notice tone="error">{error}</Notice>}</div>
}
export function SubjectAccessList() {
  const now = useNow()
  const remote = useRemote(subjectsApi.access)
  const courses = useRemote(cent.courses)
  return <section className="student-profile-panel" aria-labelledby="student-course-access">
    <header className="student-profile-section-heading">
      <span className="student-profile-icon"><BookOpen size={22} aria-hidden="true"/></span>
      <h2 id="student-course-access">دسترسی درس‌های من</h2>
      <Link className="button button-secondary" to="/package">انتخاب درس یا تمدید<ChevronLeft size={17} aria-hidden="true"/></Link>
    </header>
    <CommerceLoading {...remote} retry={remote.reload}/>
    {!remote.busy && !remote.error && !!remote.data?.length && <div className="student-profile-access-summary">
      <CheckCircle2 size={19} aria-hidden="true"/>
      <span>{new Set(remote.data.filter(item => subjectState(item, now) === 'فعال').map(item => item.subjectId)).size.toLocaleString('fa-IR')} درس با دسترسی فعال داری؛ اعتبار هر درس رو در فهرست زیر ببین.</span>
    </div>}
    {!remote.busy && !remote.error && !remote.data?.length && <p className="student-profile-empty">هنوز دسترسی درسی ثبت نشده.</p>}
    {!!remote.data?.length && <ul className="commerce-intervals student-profile-access">
      {remote.data.map(a => {
        const status = subjectState(a, now)
        return <li key={a.id}>
          <div className="student-profile-course-title"><strong><CourseIcon code={a.subjectId}/>{courseTitle(courses.data, a.subjectId)}</strong><Badge tone={status === 'فعال' ? 'success' : 'neutral'}>{status}</Badge></div>
          <span className="student-profile-course-dates">{dateFa(a.startsAt)} {a.expiresAt ? 'تا ' + dateFa(a.expiresAt) : '· دسترسی دائمی'}</span>
        </li>
      })}
    </ul>}
  </section>
}
