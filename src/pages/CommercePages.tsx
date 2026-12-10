import { IdentitySettings } from '../components/IdentitySettings'
import { AppearanceControl } from '../components/AppearanceControl'
import { useCallback, useEffect, useId, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { BookOpen, Bookmark, CalendarDays, CheckCircle2, ChevronDown, ChevronLeft, CircleX, ClipboardList, Clock3, ReceiptText, ShoppingCart, Tag } from 'lucide-react'
import { cent, dateFa, session, type Library, type PurchaseOrder } from '../services/cent'
import { checkPayment, paymentFeedback, zibalCallbackUrl } from '../services/commerce'
import { useAppState } from '../state/AppState'
import { useRemote } from '../components/CentUI'
import { Badge, Button, EmptyState, Notice, Skeleton } from '../components/UI'
import { ProfileStudyGoal } from '../components/ProfileStudyGoal'
import { PanelPageHeader } from '../components/PanelPageHeader'
import { CommerceLoading, OrderSummary, SubscriptionSummary, OrderHistory } from '../components/CommerceUI'
import { useCommerceAccess } from '../services/useCommerceAccess'
import { usePaymentCooldown } from '../services/usePaymentCooldown'
import { SubjectAccessList } from './SubjectCommercePages'
import { durationLabel, subjectsApi, subjectState, toman } from '../services/subjects'
import { cartKey, cartQuoteKey, updateCourseCart } from '../state/courseCart'

export { LibraryPage, NotesPage } from './ReadingLibrary'

export function ZibalCallbackPage() {
  const [query] = useSearchParams()
  const callback = zibalCallbackUrl(query, window.location.origin)?.href
  useEffect(() => { if (callback) window.location.replace(callback) }, [callback])
  return <main className="commerce-result-page" dir="rtl">
    {callback ? <Notice live="polite">در حال بررسی پرداخت زیبال…</Notice> :
      <Notice tone="error" action={<Link to="/student/profile">سوابق خرید</Link>}>اطلاعات بازگشت از درگاه ناقص است.</Notice>}
  </main>
}

function OrderReceipt({ order, library, failure, accessFailed }: {
  order: PurchaseOrder; library: Library | null; failure: unknown; accessFailed: boolean
}) {
  const isCourseOrder = order.kind === 'SUBJECT_ORDER'
  const isExam = order.kind === 'EXAM_ATTEMPT'
  const isSubscription = order.kind === 'SUBSCRIPTION'
  const paid = order.status === 'PAID'
  const noPayment = paid && order.provider === 'NO_PAYMENT'
  const failed = order.status === 'FAILED' || order.status === 'CANCELLED'
  const readable = !!order.trainingId && library?.readableTrainingIds.includes(order.trainingId)
  const fetchDetails = useCallback(() => isCourseOrder ? subjectsApi.detail(order.id) : Promise.resolve(null), [isCourseOrder, order.id])
  const details = useRemote(fetchDetails)
  const quote = details.data?.quote
  const [showInfo, setShowInfo] = useState(false)
  const infoId = useId()

  useEffect(() => {
    const saved = details.data?.quote
    if (details.data?.order.status !== 'PAID' || !saved?.items) return
    try {
      if (localStorage.getItem(cartQuoteKey) !== saved.id) return
      const purchased = saved.items.map(item => item.selection)
      updateCourseCart(items => items.filter(item =>
        !purchased.some(selection => cartKey(selection) === cartKey(item) && selection.months === item.months)))
      localStorage.removeItem(cartQuoteKey)
    } catch { /* Order details are still available when browser storage is blocked. */ }
  }, [details.data])

  const Icon = paid ? CheckCircle2 : failed ? CircleX : Clock3
  const status = paid ? (noPayment ? 'سفارش ثبت شد' : 'پرداختت تأیید شد') :
    order.status === 'FAILED' ? 'پرداخت ناموفق بود' : order.status === 'CANCELLED' ? 'از پرداخت انصراف داده شد' : 'هنوز تأیید پرداخت نرسیده'
  const statusNote = noPayment ? 'این سفارش بدون پرداخت ثبت شده است.' :
    paid ? (isExam ? 'یک بار شرکت در آزمون به حساب شما اضافه شد.' : 'پرداخت این سفارش تأیید شده است.') :
    failed ? 'اگر مبلغی کسر شده، همین سفارش را دوباره بررسی کنید.' : 'اگر پرداخت رو انجام داده‌ای، ابتدا همین سفارش رو دوباره بررسی کن.'
  const itemLabel = isExam ? 'یک بار شرکت در آزمون' : isSubscription ? 'اشتراک مطالعه' : 'دورهٔ آموزشی'
  const lines = quote?.items?.length ? quote.items.map(item => ({
    key: cartKey(item.selection), title: item.title, amount: item.plan.salePriceRial ?? item.plan.priceRial,
    description: (item.selection.isPackage ? 'بستهٔ آموزشی' : itemLabel) + ' · ' + durationLabel(item.plan.months),
    members: item.selection.isPackage ? quote.lines.filter(line => item.subjectIds.includes(line.subjectId)).map(line => line.title).join('، ') : '',
    package: item.selection.isPackage,
  })) : quote?.lines.length ? quote.lines.map(line => ({
    key: line.subjectId, title: line.title, amount: line.payableRial,
    description: itemLabel + ' · ' + durationLabel(line.months ?? 12), members: '', package: false,
  })) : [{ key: order.id, title: order.title, amount: order.amountRial, description: itemLabel, members: '', package: false }]

  return <section className="card commerce-result-card">
    <div className="commerce-result-status" data-status={paid ? 'paid' : failed ? 'failed' : 'pending'}>
      <Icon className="commerce-result-symbol" aria-hidden="true"/>
      <div><h2>{status}</h2><p>{statusNote}</p></div>
      <Badge tone={paid ? 'success' : failed ? 'error' : 'warning'}>
        {paid ? (noPayment ? 'بدون پرداخت' : 'پرداخت تأییدشده') : failed ? (order.status === 'CANCELLED' ? 'انصراف' : 'ناموفق') : 'در انتظار تأیید'}
      </Badge>
    </div>
    {!!failure && <Notice tone="warning" title="بررسی کامل نشد">{paymentFeedback(failure)}</Notice>}
    {paid && !accessFailed && order.kind === 'TRAINING' && !readable && <Notice>این آموزش الان برای مطالعه در دسترس نیست. وضعیت فعلی را در کتابخانه بررسی کنید.</Notice>}
    <div className="commerce-result-grid">
      <section className="commerce-receipt-panel" aria-label="جزئیات سفارش">
        <h2><ReceiptText size={23} aria-hidden="true"/>جزئیات سفارش</h2>
        {isCourseOrder && <CommerceLoading {...details} retry={details.reload}/>}
        {(!isCourseOrder || !details.busy) && <ul className="commerce-receipt-items">
          {lines.map(line => <li key={line.key}>
            <span className="commerce-receipt-item-icon">{line.package ? <Tag size={22} aria-hidden="true"/> : <BookOpen size={22} aria-hidden="true"/>}</span>
            <div className="commerce-receipt-item-copy"><strong>{line.title}</strong><span>{line.description}</span>{line.members && <span>{line.members}</span>}</div>
            <span className="commerce-receipt-amount">{toman(line.amount)}</span>
          </li>)}
        </ul>}
        <p className="commerce-receipt-date"><CalendarDays size={21} aria-hidden="true"/>تاریخ ثبت سفارش <time dateTime={order.createdAt}>{dateFa(order.createdAt)}</time></p>
      </section>
      <div className="commerce-receipt-sidebar">
        <section className="commerce-receipt-panel commerce-receipt-price" aria-label="جمع‌بندی قیمت">
          <h2>جمع‌بندی قیمت</h2>
          <dl>
            <div><dt>جمع قیمت اصلی</dt><dd>{quote ? toman(quote.subtotalRial) : '—'}</dd></div>
            <div><dt>تخفیف</dt><dd>{quote ? toman(quote.discountRial) : '—'}</dd></div>
            <div className="commerce-receipt-total"><dt>{paid ? 'مبلغ پرداخت‌شده' : 'مبلغ سفارش'}</dt><dd>{toman(noPayment ? 0 : order.amountRial)}</dd></div>
          </dl>
        </section>
        {(isCourseOrder || readable) && <Link className="button button-secondary" to="/student/content"><Bookmark size={20} aria-hidden="true"/>کتابخانهٔ من</Link>}
        {(isExam || (paid && isSubscription)) && <Link className="button button-secondary" to="/student/mock-exams">{isSubscription ? 'مشاهده آزمون‌های اشتراک' : 'بازگشت به آزمون‌ها'}</Link>}
      </div>
    </div>
    {paid && library && isSubscription && <SubscriptionSummary library={library}/>}
    <div className="commerce-actions commerce-result-actions">
      <Button variant="secondary" aria-expanded={showInfo} aria-controls={infoId} onClick={() => setShowInfo(value => !value)}>
        اطلاعات سفارش<ChevronDown size={18} aria-hidden="true"/>
      </Button>
      {isCourseOrder && order.status === 'PENDING' && <Link className="button button-secondary" to={'/checkout?order=' + order.id}>ادامهٔ همین سفارش</Link>}
      <Link className="text-link" to="/student/profile">سوابق خرید</Link>
    </div>
    <div id={infoId} hidden={!showInfo}><OrderSummary order={order}/></div>
  </section>
}

export function CentCheckoutResult() {
  const [params] = useSearchParams()
  const id = params.get('order') || ''
  const { user, loading, refresh } = useAppState()
  const accountId = user?.id
  const { waiting: cooldown, respectRetryAfter } = usePaymentCooldown()
  const fetcher = useCallback(async () => {
    if (!accountId || !id) return null
    const token = session.get()
    const result = await checkPayment(id).catch(error => { respectRetryAfter(error); throw new Error(paymentFeedback(error)) })
    respectRetryAfter(result.verificationError)
    respectRetryAfter(result.accessError)
    if (session.get() !== token) return null
    return { ...result, accountId }
  }, [accountId, id, respectRetryAfter])
  const remote = useRemote(fetcher)
  const result = remote.data && remote.data.accountId === accountId && remote.data.order.id === id ? remote.data : null
  const failure = result?.verificationError || result?.accessError
  const retry = () => { if (!cooldown) { remote.reload(); void refresh().catch(() => {}) } }
  if (loading) return <Skeleton/>
  if (!user) return <Navigate to="/login" replace state={{ from: '/checkout/success?order=' + id }}/>
  const order = result?.order
  return <div className="container commerce-page commerce-result">
    <PanelPageHeader className="commerce-result-header" title="وضعیت سفارش" icon={ShoppingCart} artwork
      eyebrow={<><ChevronLeft size={16} aria-hidden="true"/>پیگیری خرید</>}
      description="جزئیات سفارش و وضعیت پرداخت خود را مشاهده کنید."/>
    {!id ? <EmptyState kind="unavailable" title="سفارشی برای بررسی مشخص نشده" description="از سوابق خرید، سفارش موردنظرت رو انتخاب کن." action={<Link className="button button-primary" to="/student/profile">سوابق خرید</Link>}/> : <>
      <CommerceLoading busy={remote.busy} error={remote.error ? 'بررسی سفارش ممکن نشد' : ''} retry={retry} retryDisabled={cooldown}/>
      {!remote.busy && !remote.error && order && <OrderReceipt key={user.id + ':' + order.id} order={order}
        library={result?.library ?? null} failure={failure} accessFailed={!!result?.accessError}/>}
    </>}
  </div>
}

export function AccountPage() {
  const { user } = useAppState()
  const access = useCommerceAccess()
  const remote = useRemote(cent.orders)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const activeAccess = access.library?.subjectAccess?.filter(grant => subjectState({ ...grant, id: '', orderId: '' }, now) === 'فعال')
  const activeCount = new Set(activeAccess?.map(grant => grant.subjectId)).size
  const expiresAt = activeAccess?.flatMap(grant => grant.expiresAt ? [grant.expiresAt] : []).sort()[0]
  return <div className="commerce-account student-profile">
    <header className="student-profile-hero">
      <div className="student-profile-avatar" aria-hidden="true">{user?.name?.trim().slice(0, 1) || 'م'}</div>
      <div className="student-profile-intro">
        <span className="eyebrow">حساب کاربری من</span>
        <h1>{user?.name || 'پروفایل من'}</h1>
        {user?.phone && <p><bdi dir="ltr">{user.phone}</bdi></p>}
        {!access.busy && !access.error && access.library && <div className="student-profile-meta">
          <Badge tone="learning">{activeCount.toLocaleString('fa-IR')} درس فعال</Badge>
          {!!activeCount && <Badge tone="neutral">{expiresAt ? 'اولین پایان اعتبار: ' + dateFa(expiresAt) : 'دسترسی دائمی'}</Badge>}
        </div>}
      </div>
      <div className="student-profile-hero-actions">
        <Link className="button button-secondary" to="/student/mock-exams"><ClipboardList size={18} aria-hidden="true"/>آزمون‌های من</Link>
        <Link className="button button-secondary" to="/student/content"><BookOpen size={18} aria-hidden="true"/>کتابخانهٔ من</Link>
        <AppearanceControl/>
      </div>
    </header>
    <div className="student-profile-columns">
      <div className="student-profile-main-column">
        {user && <ProfileStudyGoal key={user.id} library={access.busy || access.error ? null : access.library}/>}
        <SubjectAccessList/>
        <CommerceLoading {...access} retry={access.reload}/>
        {access.library?.entitlements.some(e => e.kind === 'SUBSCRIPTION') && <SubscriptionSummary library={access.library}/>}
      </div>
      <div className="student-profile-side-column">
      <IdentitySettings/>
      <section className="student-profile-panel" aria-labelledby="student-order-history">
        <header className="student-profile-section-heading">
          <span className="student-profile-icon" data-color="clay"><ReceiptText size={22} aria-hidden="true"/></span>
          <h2 id="student-order-history">سوابق خرید</h2>
        </header>
        <CommerceLoading {...remote} retry={remote.reload}/>
        {remote.data && !remote.busy && !remote.error && <OrderHistory orders={remote.data} library={access.error || access.busy ? null : access.library}/>}
      </section>
      </div>
    </div>
  </div>
}
