import { ArrowLeft, CreditCard, Layers3, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { dateFa, type Library, type PurchaseOrder } from '../services/cent'
import { numberFa, ownsTraining, rial, subscriptionIntervals } from '../services/commerce'
import { Badge, Button, EmptyState, Notice, Skeleton } from './UI'
import { toman } from '../services/subjects'

export function CommerceLoading({ error, busy, retry, retryDisabled }: { error: string; busy: boolean; retry: () => void; retryDisabled?: boolean }) {
  if (error) return <Notice tone="error" live="assertive" action={<Button variant="secondary" onClick={retry} disabled={retryDisabled}>دوباره تلاش کن</Button>}>نتونستیم اطلاعات رو دریافت کنیم. {error}</Notice>
  return busy ? <Skeleton label="داریم اطلاعات منابع و خرید رو دریافت می‌کنیم…" lines={4}/> : null
}
export function AccessLabel({ library, trainingId }: { library: Library | null; trainingId?: string | null }) {
  if (ownsTraining(library, trainingId)) return <Badge tone="learning">خرید تکی · دائمی</Badge>
  if (trainingId && library?.readableTrainingIds.includes(trainingId)) return <Badge tone="learning">دسترسی فعلی به مطالعه</Badge>
  return null
}
export function SubscriptionSummary({ library }: { library: Library }) {
  const intervals = subscriptionIntervals(library)
  return <section className="commerce-subscription" aria-label="وضعیت اشتراک"><div className="commerce-section-title"><div><span className="eyebrow">اشتراک مطالعه</span><h2>{library.hasSubscription ? 'اشتراکت فعاله' : intervals.some(e => e.state === 'expired') ? 'اعتبار اشتراک قبلی پایان یافته' : 'اشتراک فعال نداری'}</h2></div><Layers3 aria-hidden="true"/></div>
    <p>اشتراک، دسترسی مدت‌دار به آموزش‌های مشمول و آزمون‌های مشمول اشتراک می‌ده. خریدهای تکی دائمی، جدا از اشتراک باقی می‌مونن.</p>
    {intervals.length > 0 && <ul className="commerce-intervals">{intervals.map(e => <li key={e.id}><Badge tone={e.state === 'current' ? 'learning' : 'neutral'}>{e.state === 'current' ? 'دوره جاری' : e.state === 'upcoming' ? 'دوره بعدی' : 'پایان‌یافته'}</Badge><span>{dateFa(e.startsAt)} تا {dateFa(e.expiresAt!)}</span></li>)}</ul>}
  </section>
}
export function OrderSummary({ order }: { order: PurchaseOrder }) {
  return <dl className="commerce-order-facts"><div><dt>نوع خرید</dt><dd>{order.kind === 'TRAINING' ? 'آموزش تکی' : order.kind === 'SUBSCRIPTION' ? 'اشتراک مطالعه' : order.kind === 'EXAM_ATTEMPT' ? 'یک بار شرکت در آزمون' : 'خرید آموزشی'}{order.durationDays ? ` · ${numberFa(order.durationDays)} روز` : ''}</dd></div><div><dt>مبلغ سفارش</dt><dd>{rial(order.provider === 'NO_PAYMENT' ? 0 : order.amountRial)}</dd></div><div><dt>تاریخ سفارش</dt><dd>{dateFa(order.createdAt)}</dd></div><div><dt>روش پرداخت</dt><dd>{order.provider === 'NO_PAYMENT' ? 'بدون پرداخت' : order.provider === 'MOCK' ? 'پرداخت آزمایشی' : order.provider === 'SANDBOX' ? 'زرین‌پال · محیط آزمایشی' : order.provider === 'ZARINPAL' ? 'زرین‌پال' : 'اطلاعات روش پرداخت در دسترس نیست'}</dd></div><div><dt>شناسه سفارش</dt><dd><bdi className="commerce-reference">{order.id}</bdi></dd></div>{order.reference && <div><dt>کد پیگیری پرداخت</dt><dd><bdi className="commerce-reference">{order.reference}</bdi></dd></div>}</dl>
}
export function OrderHistory({ orders, library }: { orders: PurchaseOrder[]; library: Library | null }) {
  if (!orders.length) return <EmptyState title="هنوز خریدی ثبت نکرده‌ای" description="سفارش‌ها و وضعیت پرداختت اینجا نمایش داده می‌شن." action={<Link className="button button-secondary" to="/package">دیدن منابع آموزشی</Link>}/>
  return <div className="commerce-order-list">{orders.map(order => <article key={order.id} className="commerce-order card"><div className="commerce-order-heading"><span className="commerce-order-icon" aria-hidden="true"><CreditCard/></span><div><h3>{order.title}</h3><p>{dateFa(order.createdAt)}{order.kind !== 'SUBJECT_ORDER' && <> · {order.kind === 'TRAINING' ? 'خرید تکی' : order.kind === 'EXAM_ATTEMPT' ? 'یک بار شرکت در آزمون' : 'اشتراک مطالعه'}</>}</p></div><Badge tone={order.status === 'PAID' ? 'success' : 'warning'}>{order.status === 'PAID' ? order.provider === 'NO_PAYMENT' ? 'ثبت‌شده بدون پرداخت' : 'پرداخت تأییدشده' : order.status === 'PENDING' ? 'پرداخت تأیید نشده' : order.status === 'FAILED' ? 'پرداخت ناموفق' : order.status === 'CANCELLED' ? 'انصراف از پرداخت' : 'وضعیت نیازمند بررسی'}</Badge></div><div className="commerce-order-bottom"><strong>{order.provider === 'NO_PAYMENT' ? rial(0) : order.kind === 'SUBJECT_ORDER' ? toman(order.amountRial) : rial(order.amountRial)}</strong>{order.kind !== 'EXAM_ATTEMPT' && <AccessLabel library={library} trainingId={order.trainingId}/>}<Link className="button button-secondary" to={`/checkout/success?order=${order.id}`}>جزئیات و بررسی سفارش<ArrowLeft size={18}/></Link></div><details><summary>اطلاعات سفارش</summary><OrderSummary order={order}/></details></article>)}</div>
}
export function OnlineAccessNotice() {
  return <p className="commerce-access-note"><ShieldCheck size={20} aria-hidden="true"/>مطالعه داخل حساب ایتاتست انجام می‌شه؛ فایل PDF برای دانلود ارائه نمی‌شه.</p>
}
