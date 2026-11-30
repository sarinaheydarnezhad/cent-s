import { AdminRecordActions } from './AdminRecordActions'
import { AdminList, AdminPagination } from './AdminList'
import { AdminIconButton, AdminIconLink, AdminMetric, AdminPageHeader, AdminTable } from './AdminUI'
import { SubjectOffersAdmin } from './SubjectOffersAdmin'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useOutletContext } from 'react-router-dom'
import { ArrowLeft, Ban, BookOpen, CheckCircle2, Clock3, CreditCard, Plus, Search, ShieldCheck, ShieldUser, UserRoundX, Users } from 'lucide-react'
import { LoadState, useRemote } from '../../components/CentUI'
import { Dialog, ConfirmationDialog } from '../../components/Dialog'
import { Button, Notice } from '../../components/UI'
import { cent, centRequest, courseTitle, dateFa, toman, type CourseDirectory } from '../../services/cent'
import { admin, adminContact, adminRoles, permissionLabel, roleLabel, statusLabel, type AdminAccess, type AdminOrder, type AdminReport, type AdminSubscription, type AdminUser, type Paged } from '../../services/admin'
import { CentProductsAdmin } from './CentAdmin'

const number = (value: number) => value.toLocaleString('fa-IR')
function userSummary(data: Paged<AdminUser>, filtered: boolean) {
  const verified = data.items.filter(user => user.verifiedIdentity).length
  const administrators = data.items.filter(user => user.role !== 'STUDENT').length
  return <div className="admin-kpis" aria-label="خلاصه کاربران">
    <AdminMetric icon={<Users/>} label={filtered ? 'کاربران مطابق فیلتر' : 'کل کاربران'} value={number(data.total)}/>
    <AdminMetric icon={<ShieldCheck/>} label="تأییدشده در این صفحه" value={number(verified)}/>
    <AdminMetric icon={<ShieldUser/>} label="مدیران در این صفحه" value={number(administrators)}/>
    <AdminMetric icon={<UserRoundX/>} label="تأییدنشده در این صفحه" value={number(data.items.length - verified)}/>
  </div>
}
function Detail({ title, open, close, children }: { title: string; open: boolean; close: () => void; children: ReactNode }) {
  return <Dialog open={open} title={title} onClose={close}>{children}</Dialog>
}
export function AdminOverviewPage() {
  const remote = useRemote(admin.overview)
  const access = useOutletContext<AdminAccess>()
  return <><AdminPageHeader title="نمای کلی مدیریت" description="وضعیت ثبت‌شده کاربران، محتوای آموزشی و عملیات سامانه."/><LoadState {...remote} retry={remote.reload}/>{remote.data && <><p className="admin-asof">آخرین دریافت: {dateFa(remote.data.asOf)} <button className="button button-ghost button-small" onClick={remote.reload}>به‌روزرسانی</button></p><div className="admin-kpis"><AdminMetric icon={<Users/>} label="کاربران ثبت‌شده" value={number(remote.data.users)}/><AdminMetric icon={<BookOpen/>} label="منابع منتشرشده" value={`${number(remote.data.publishedResources)} از ${number(remote.data.resources)}`}/><AdminMetric icon={<CheckCircle2/>} label="نسخه‌های آزمون فعال" value={number(remote.data.availableAssessments)}/><AdminMetric icon={<Clock3/>} label="ارزیابی‌های ارسال‌شده" value={number(remote.data.submittedAttempts)}/></div>{remote.data.finance && <section className="admin-panel"><h2>وضعیت مالی</h2><div className="admin-kpis"><AdminMetric icon={<CreditCard/>} label="کل سفارش‌ها" value={number(remote.data.finance.orders)}/><AdminMetric icon={<CheckCircle2/>} label="پرداخت تأییدشده" value={number(remote.data.finance.paid)}/><AdminMetric icon={<Clock3/>} label="سفارش در انتظار" value={number(remote.data.finance.pending)}/><AdminMetric icon={<Users/>} label="اشتراک فعال" value={number(remote.data.finance.activeSubscriptions)}/></div><p>دریافتی تأییدشده درگاه اصلی: <strong>{toman(remote.data.finance.incomeRial)}</strong></p><p className="muted-text">پرداخت‌های آزمایشی و سندباکس در دریافتی اصلی محاسبه نمی‌شوند. سفارش در انتظار به‌معنای پرداخت ناموفق قطعی نیست.</p></section>}<div className="admin-shortcuts">{access.permissions.includes('content') && <Link to="/admin/resources"><BookOpen/>منابع و انتشار درس‌ها<ArrowLeft size={16}/></Link>}{access.permissions.includes('users') && <Link to="/admin/users"><Users/>بررسی حساب کاربران<ArrowLeft size={16}/></Link>}{access.permissions.includes('finance') && <Link to="/admin/orders"><CreditCard/>پیگیری سفارش‌ها<ArrowLeft size={16}/></Link>}</div></>}</>
}
interface UserDetail { user: AdminUser; orders: number; paidOrders: number; entitlements: AdminSubscription[] }
export function AdminUsersPage() {
  const [id, setId] = useState('')
  const access = useOutletContext<AdminAccess>()
  const load = useCallback(() => id ? admin.detail<UserDetail>('users', id) : Promise.resolve(null), [id]); const detail = useRemote(load)
  return <><AdminList<AdminUser> path="users" summary={userSummary} searchPlaceholder="نام، شماره موبایل یا ایمیل…" filters={["STUDENT", ...adminRoles].map(role => [role, roleLabel(role)])} title="کاربران" description="اطلاعات حساب، هویت تأییدشده و دسترسی‌های خریداری‌شده." columns={['کاربر', 'شماره موبایل یا ایمیل', 'نقش', 'هویت', 'عضویت', 'جزئیات']} row={(u, reload) => <tr key={u.id}><td><span className="admin-user-cell"><span className="admin-avatar" aria-hidden="true">{u.name.trim().slice(0, 1)}</span><span><strong>{u.name}</strong><small className="admin-user-role-mobile">{roleLabel(u.role)}{u.phone && <bdi className="admin-user-phone" dir="ltr">{u.phone}</bdi>}</small></span></span></td><td><bdi dir="ltr">{adminContact(u.email, u.phone)}</bdi></td><td><span className={`admin-status${u.role !== 'STUDENT' ? ' role-admin' : ''}`}>{roleLabel(u.role)}</span></td><td><span className={`admin-status${u.verifiedIdentity ? ' success' : ' warning'}`}>{u.verifiedIdentity && <CheckCircle2 aria-hidden="true" size={14}/>} {u.verifiedIdentity ? 'تأییدشده' : 'تأییدنشده'}</span></td><td>{dateFa(u.createdAt)}</td><td className="admin-action-cell"><div className="admin-row-actions"><AdminIconButton action="view" label="مشاهده حساب" onClick={() => setId(u.id)}/><AdminRecordActions label={u.name} path={`/admin/users/${u.id}`} fields={[{ name: 'name', label: 'نام کاربر', value: u.name, maxLength: 120 }]} deleteDescription="حساب و اطلاعات ورود آن حذف می‌شود. سوابق مرتبط می‌توانند مانع حذف شوند." afterChange={reload}/>{access?.permissions.includes('roles') && <AdminIconLink icon={ShieldUser} to={`/admin/roles?user=${encodeURIComponent(u.id)}`} label="تغییر نقش"/>}</div></td></tr>}/><Detail open={!!id} title="جزئیات حساب" close={() => setId('')}><LoadState {...detail} retry={detail.reload}/>{detail.data && <><h3>{detail.data.user.name}</h3><p>شناسه کاربر: <bdi className="admin-id">{detail.data.user.id}</bdi></p><p>نقش {roleLabel(detail.data.user.role)}</p><p>شماره موبایل <bdi dir="ltr">{detail.data.user.phone || '—'}</bdi></p>{adminContact(detail.data.user.email) !== '—' && <p>ایمیل <bdi dir="ltr">{detail.data.user.email}</bdi></p>}<p>عضویت {dateFa(detail.data.user.createdAt)} · {detail.data.user.verifiedIdentity ? 'هویت تأییدشده' : 'هویت تأییدنشده'}</p><p>سفارش‌ها: {number(detail.data.orders)} · پرداخت تأییدشده: {number(detail.data.paidOrders)}</p><h3>آخرین دسترسی‌ها (حداکثر ۵۰)</h3>{detail.data.entitlements.length ? detail.data.entitlements.map(e => <p key={e.id}>{e.startsAt && dateFa(e.startsAt)} تا {e.expiresAt ? dateFa(e.expiresAt) : 'دائمی'} · {e.revokedAt ? 'لغو دسترسی' : 'ثبت‌شده'}</p>) : <p>دسترسی خریداری‌شده‌ای ثبت نشده است.</p>}</>}</Detail></>
}
interface SubjectAccess { id: string; subjectId: string; startsAt: string; expiresAt: string | null; revokedAt: string | null }
export function AdminSubjectAccessView({ items, courses = null }: { items: SubjectAccess[]; courses?: CourseDirectory | null }) {
  return items.length > 0 && <section><h3>دسترسی درس‌های خریداری‌شده</h3>{items.map(item => <p key={item.id}>{courseTitle(courses, item.subjectId)} · {dateFa(item.startsAt)} {item.expiresAt ? 'تا ' + dateFa(item.expiresAt) : '· دائمی'} · {item.revokedAt ? 'لغوشده' : 'ثبت‌شده'}</p>)}</section>
}
interface OrderDetail { order: AdminOrder & { userId: string }; lines: { subjectId: string; subjectTitle?: string; payableRial: number }[]; subjectAccess: SubjectAccess[]; entitlements: { id: string; kind: string; startsAt: string; expiresAt: string | null; revokedAt: string | null }[]; events: { action: string; code: number; createdAt: string }[]; recovery: string }
export function AdminOrdersPage() {
  const courses = useRemote(cent.courses)
  const location = useLocation()
  const [id, setId] = useState(new URLSearchParams(location.search).get('order') || ''), [revokeId, setRevokeId] = useState(''), [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  const load = useCallback(() => id ? admin.detail<OrderDetail>('orders', id) : Promise.resolve(null), [id]); const detail = useRemote(load)
  async function revoke() { setBusy(true); setMessage(''); try { await centRequest(`/admin/entitlements/${revokeId}/revoke`, { method: 'POST' }); setRevokeId(''); detail.reload(); setMessage('دسترسی لغو شد؛ سوابق پرداخت حفظ شدند.') } catch { setMessage('لغو دسترسی انجام نشد؛ اطلاعات را به‌روز و دوباره بررسی کنید.') } finally { setBusy(false) } }
  return <><AdminList<AdminOrder> path="orders" title="سفارش‌ها و پرداخت‌ها" description="مبالغ و وضعیت تأییدشده سرور؛ جست‌وجو با عنوان، شماره موبایل، ایمیل یا شماره مرجع." filters={['PAID', 'PENDING', 'FAILED', 'CANCELLED'].map(s => [s, statusLabel(s)])} columns={['سفارش', 'خریدار', 'مبلغ', 'وضعیت', 'درگاه', 'تاریخ', 'جزئیات']} row={(o, reload) => <tr key={o.id}><td>{o.title}</td><td><bdi dir="ltr">{adminContact(o.userEmail, o.userPhone)}</bdi></td><td>{toman(o.provider === 'NO_PAYMENT' ? 0 : o.amountRial)}</td><td><span className={`admin-status ${o.status === 'PAID' ? 'success' : o.status === 'PENDING' ? 'warning' : ''}`}>{o.status === 'PAID' && o.provider === 'NO_PAYMENT' ? 'ثبت‌شده بدون پرداخت' : statusLabel(o.status)}</span></td><td><bdi>{o.provider}</bdi></td><td>{dateFa(o.createdAt)}</td><td className="admin-action-cell"><div className="admin-row-actions"><AdminIconButton action="view" label="مشاهده سفارش" onClick={() => { setId(o.id); setMessage('') }}/><AdminRecordActions label={o.title} path={`/admin/orders/${o.id}`} fields={[{ name: 'title', label: 'عنوان سفارش', value: o.title, maxLength: 200 }]} afterChange={reload}/></div></td></tr>}/><Detail open={!!id && !revokeId} title="جزئیات سفارش" close={() => setId('')}><LoadState {...detail} retry={detail.reload}/>{detail.data && <><h3>{detail.data.order.title}</h3><p>{toman(detail.data.order.provider === 'NO_PAYMENT' ? 0 : detail.data.order.amountRial)} · {statusLabel(detail.data.order.status)}</p><p>شناسه سفارش: <bdi className="admin-id">{detail.data.order.id}</bdi></p><p>اطلاعات تماس خریدار <bdi dir="ltr">{adminContact(detail.data.order.userEmail, detail.data.order.userPhone)}</bdi></p><p>مرجع تراکنش: <bdi>{detail.data.order.reference || '—'}</bdi></p><p>تأیید پرداخت: {detail.data.order.provider === 'NO_PAYMENT' ? 'بدون پرداخت' : detail.data.order.paidAt ? dateFa(detail.data.order.paidAt) : 'ثبت نشده'}</p>{detail.data.lines.map(l => <p key={l.subjectId}>{l.subjectTitle || l.subjectId} · {toman(l.payableRial)}</p>)}<h3>دسترسی‌های مرتبط</h3>{detail.data.entitlements.map(e => <div className="admin-detail-row" key={e.id}><span>{dateFa(e.startsAt)} تا {e.expiresAt ? dateFa(e.expiresAt) : 'دائمی'} · {e.revokedAt ? 'لغوشده' : 'ثبت‌شده'}</span>{!e.revokedAt && <AdminIconButton icon={Ban} action="delete" label="لغو دسترسی" onClick={() => setRevokeId(e.id)}/>}</div>)}<AdminSubjectAccessView items={detail.data.subjectAccess} courses={courses.data}/><h3>رویدادهای تأیید (حداکثر ۵۰)</h3>{detail.data.events.map((e, i) => <p key={i}><bdi>{e.action}</bdi> · کد {number(e.code)} · {dateFa(e.createdAt)}</p>)}<Notice>{detail.data.recovery}</Notice>{message && <p role="status">{message}</p>}</>}</Detail><ConfirmationDialog open={!!revokeId} title="لغو دسترسی خریداری‌شده" description="دسترسی آموزشی لغو می‌شود. این اقدام بازپرداخت نیست و سفارش و سابقه مالی را حفظ می‌کند." confirmLabel="تأیید لغو دسترسی" destructive busy={busy} onClose={() => setRevokeId('')} onConfirm={() => void revoke()}/></>
}
export function AdminSubscriptionsPage() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer) }, [])
  return <AdminList<AdminSubscription> path="subscriptions" title="اشتراک‌ها" description="بازه دسترسی اشتراک را ویرایش کنید یا برای بررسی خرید، سفارش مرتبط را باز کنید." filters={[[ 'active', 'فعال' ], ['expired', 'منقضی'], ['upcoming', 'آینده'], ['revoked', 'لغوشده']]} columns={['طرح', 'کاربر', 'شروع', 'پایان', 'وضعیت', 'سفارش و اقدامات']} row={(e, reload) => <tr key={e.id}><td>{e.title}</td><td><bdi dir="ltr">{adminContact(e.userEmail, e.userPhone)}</bdi></td><td>{dateFa(e.startsAt)}</td><td>{e.expiresAt ? dateFa(e.expiresAt) : '—'}</td><td>{e.revokedAt ? 'لغوشده' : e.expiresAt && Date.parse(e.expiresAt) <= now ? 'منقضی' : Date.parse(e.startsAt) > now ? 'آینده' : 'فعال'}</td><td className="admin-action-cell"><div className="admin-row-actions"><AdminIconLink to={`/admin/orders?order=${encodeURIComponent(e.orderId)}`} label="بررسی سفارش"/><AdminRecordActions label={e.title} path={`/admin/subscriptions/${e.id}`} fields={[{ name: 'startsAt', label: 'شروع (زمان محلی)', type: 'datetime-local', value: e.startsAt }, { name: 'expiresAt', label: 'پایان (زمان محلی)', type: 'datetime-local', value: e.expiresAt }]} afterChange={reload}/>{!e.revokedAt && <AdminRecordActions label="اشتراک" path={`/admin/entitlements/${e.id}/revoke`} removeMethod="POST" deleteLabel="لغو" deleteDescription="دسترسی اشتراک قطع می‌شود و سوابق خرید حفظ می‌شوند." afterChange={reload}/>}</div></td></tr>}/>
}
interface CurriculumInfo { courses: { code: string; title: string; englishTitle: string; sortOrder: number; active: boolean }[]; sources: number; chapters: number; topics: number; lessons: number; exercises: number; imports: { packageHash: string; importedAt: string; sourceCount: number; topicCount: number; questionCount: number }[] }
const loadCurriculum = () => centRequest<CurriculumInfo>('/admin/curriculum')
export function AdminContentPage() {
  const remote = useRemote(loadCurriculum)
  const [adding, setAdding] = useState(false)
  return <><AdminPageHeader title="نقشه محتوا" description="درس‌ها، منابع و تاریخچه بسته‌های واردشده." action={<Button onClick={() => setAdding(true)}><Plus size={16} aria-hidden="true"/>افزودن محتوای مادر</Button>}/>{adding && <CreateParentCourse close={() => setAdding(false)} saved={() => { setAdding(false); remote.reload() }}/>}<LoadState {...remote} retry={remote.reload}/>{remote.data && <><div className="admin-metric-strip">{[['منبع', remote.data.sources], ['فصل', remote.data.chapters], ['موضوع', remote.data.topics], ['درس', remote.data.lessons], ['تمرین', remote.data.exercises]].map(([label, count]) => <div key={label}><strong>{number(Number(count))}</strong><span>{label}</span></div>)}</div><section className="admin-panel"><h2>درس‌ها</h2>{remote.data.courses.map(c => <div className="admin-detail-row" key={c.code}><span>{c.title}</span><span>{c.active ? 'فعال' : 'غیرفعال'}</span><AdminRecordActions label={c.title} path={`/admin/curriculum/courses/${encodeURIComponent(c.code)}`} fields={[{ name: 'title', label: 'عنوان درس', value: c.title, maxLength: 256 }, { name: 'englishTitle', label: 'عنوان انگلیسی', value: c.englishTitle, maxLength: 256, required: false }, { name: 'sortOrder', label: 'ترتیب نمایش', value: c.sortOrder, type: 'number', min: -1, max: 10000 }, { name: 'active', label: 'درس فعال', value: c.active, type: 'checkbox' }]} afterChange={remote.reload}/></div>)}</section><section className="admin-panel"><h2>تاریخچه ورود بسته (۱۰ مورد اخیر)</h2>{remote.data.imports.map(i => <div className="admin-detail-row" key={i.packageHash}><span>{dateFa(i.importedAt)} · {number(i.sourceCount)} منبع · {number(i.questionCount)} سؤال</span><bdi className="admin-id">{i.packageHash.slice(0, 16)}</bdi></div>)}<Notice>تاریخچه ورود بسته‌های بازبینی‌شده.</Notice></section></>}</>
}
function CreateParentCourse({ close, saved }: { close: () => void; saved: () => void }) {
  const formId = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await centRequest('/admin/curriculum/courses', { method: 'POST', body: JSON.stringify({
        code: data.get('code'), title: data.get('title'), englishTitle: data.get('englishTitle'),
        sortOrder: Number(data.get('sortOrder')), active: data.has('active'),
      }) })
      saved()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیره محتوا انجام نشد.')
    } finally { setBusy(false) }
  }
  return <Dialog open title="افزودن محتوای مادر" onClose={close} dismissible={!busy} actions={<>
    <Button variant="secondary" onClick={close} disabled={busy}>انصراف</Button>
    <Button type="submit" form={formId} loading={busy}>ذخیره محتوا</Button>
  </>}>
    <form className="cent-form" id={formId} onSubmit={submit}>
      <label>عنوان<input name="title" required maxLength={256} data-dialog-initial/></label>
      <label>شناسه انگلیسی<input name="code" dir="ltr" required maxLength={24} pattern="[A-Za-z][A-Za-z0-9\-]*"/></label>
      <label>عنوان انگلیسی<input name="englishTitle" dir="ltr" maxLength={256}/></label>
      <label>ترتیب نمایش<input name="sortOrder" type="number" min={-1} max={10000} defaultValue={0} required/></label>
      <label className="cent-checkbox"><input type="checkbox" name="active" defaultChecked/>فعال</label>
      {error && <Notice tone="error" live="assertive">{error}</Notice>}
    </form>
  </Dialog>
}

export function AdminReportsPage() {
  const [days, setDays] = useState(30), load = useCallback(() => admin.reports(days), [days]), remote = useRemote(load)
  return <><AdminPageHeader title="گزارش‌های عملیاتی" description="داده‌های ثبت‌شده در بازه تقویمی UTC؛ آمار بازه جاری تا لحظه دریافت است." action={<label className="admin-range">بازه گزارش<select value={days} onChange={e => setDays(Number(e.target.value))}><option value={7}>۷ روز</option><option value={30}>۳۰ روز</option><option value={90}>۹۰ روز</option></select></label>}/><LoadState {...remote} retry={remote.reload}/>{remote.data && <AdminReportView data={remote.data}/>}</>
}
export function AdminReportView({ data }: { data: AdminReport }) {
  const entries = [...data.registrations].sort((a,b) => a.year-b.year || a.month-b.month || a.day-b.day), max = Math.max(1,...entries.map(e => e.count))
  return <><p className="muted-text">{dateFa(data.start)} تا {dateFa(data.end)}</p><section className="admin-panel"><h2>ثبت‌نام کاربران</h2>{entries.length ? <div className="admin-chart" aria-label="تعداد ثبت‌نام روزانه؛ هر ردیف شامل تاریخ و تعداد است">{entries.map(e => <div key={`${e.year}-${e.month}-${e.day}`}><bdi>{e.year}/{e.month}/{e.day}</bdi><span className="admin-bar-track" aria-hidden="true"><span style={{ width: `${e.count/max*100}%` }}/></span><strong>{number(e.count)}</strong></div>)}</div> : <p>در این بازه ثبت‌نامی ثبت نشده است.</p>}</section><div className="admin-two-columns"><section className="admin-panel"><h2>وضعیت سفارش‌های ایجادشده</h2>{data.orders.length ? data.orders.map(o => <div className="admin-detail-row" key={o.status}><span>{statusLabel(o.status)}</span><strong>{number(o.count)}</strong></div>) : <p>سفارشی در بازه وجود ندارد.</p>}</section><section className="admin-panel"><h2>مشارکت در ارزیابی‌ها</h2>{data.attempts.length ? data.attempts.map(a => <div className="admin-detail-row" key={a.kind}><span>{a.kind === 'diagnostic' ? 'تعیین سطح' : a.kind === 'practice' ? 'تمرین' : 'آزمون'}</span><span>{number(a.started)} شروع · {number(a.submitted)} ارسال</span></div>) : <p>ارزیابی‌ای در بازه شروع نشده است.</p>}</section></div><Notice>روزهای بدون ثبت‌نام در نمودار ردیف ندارند. سفارش‌ها بر اساس تاریخ ایجاد و وضعیت فعلی شمرده می‌شوند. نمره و عملکرد علمی از قالب‌های نتیجه متفاوت، تجمیع نشده‌اند.</Notice></>
}
interface RoleData { roles: string[]; matrix: { role: string; permissions: string[] }[] }
const loadRoles = () => centRequest<RoleData>('/admin/roles')
export function AdminRolesPage() {
  const location = useLocation()
  const remote = useRemote(loadRoles)
  return <>
    <AdminPageHeader title="نقش‌ها و دسترسی" description="کاربر را پیدا کنید و نقش مدیریتی مناسب را به او بدهید. برای برداشتن دسترسی مدیریتی، نقش دانشجو را انتخاب کنید."/>
    <LoadState {...remote} retry={remote.reload}/>
    {remote.data && <AdminRoleAssignment key={location.search} linkedId={new URLSearchParams(location.search).get('user')} roleData={remote.data}/>}
  </>
}

function AdminRoleAssignment({ linkedId, roleData }: { linkedId: string | null; roleData: RoleData }) {
  const [lookupId, setLookupId] = useState(linkedId)
  const loadLinkedUser = useCallback(() => lookupId ? admin.detail<{ user: AdminUser }>('users', lookupId) : Promise.resolve(null), [lookupId])
  const linked = useRemote(loadLinkedUser)
  const [selected, setSelected] = useState<AdminUser | null>(null)
  const target = selected ?? (linked.data?.user.id === lookupId ? linked.data.user : null)
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const loadUsers = useCallback(() => search ? admin.list<AdminUser>('users', page, search, '', 10) : Promise.resolve(null), [page, search])
  const users = useRemote(loadUsers)
  const [role, setRole] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [auditRevision, setAuditRevision] = useState(0)
  const canChange = !!target && !!role && role !== target.role && (role === 'STUDENT' || target.verifiedIdentity)
  const roleFormId = useId()
  const roleSelect = useRef<HTMLSelectElement>(null)

  function choose(user: AdminUser | null) {
    setLookupId(null)
    setSelected(user)
    setRole('')
    setConfirm(false)
    setMessage('')
    setError('')
  }

  function closeEditor() {
    if (confirm) setConfirm(false)
    else choose(null)
  }

  async function save() {
    if (!target || !canChange || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await centRequest(`/admin/users/${encodeURIComponent(target.id)}/role`, {
        method: 'PUT', body: JSON.stringify({ role, confirm: true }),
      })
      choose(null)
      users.reload()
      setAuditRevision(value => value + 1)
      setMessage('نقش ثبت و رویداد ممیزی ذخیره شد.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تغییر نقش انجام نشد.')
    } finally {
      setConfirm(false)
      setBusy(false)
    }
  }

  return <>
    <section className="admin-panel" aria-labelledby="role-user-search">
      <h2 id="role-user-search">پیدا کردن کاربر</h2>
      <form className="admin-filters" role="search" onSubmit={event => {
        event.preventDefault()
        const next = query.trim()
        if (!next) return
        choose(null)
        if (next === search && page === 1) users.reload()
        setSearch(next)
        setPage(1)
      }}>
        <label className="admin-search"><span className="sr-only">نام، ایمیل یا شماره موبایل</span>
          <Search aria-hidden="true" size={18}/>
          <input type="search" maxLength={120} required dir="auto" placeholder="نام، ایمیل یا شماره موبایل…" value={query} onChange={event => setQuery(event.target.value)}/>
        </label>
        <Button type="submit" disabled={!query.trim()}>جست‌وجو</Button>
      </form>
      {search && <LoadState {...users} retry={users.reload}/>}
      {users.data && (users.data.items.length ? <AdminTable label="نتایج جست‌وجوی کاربران" footer={<AdminPagination data={users.data} setPage={setPage}/>}>
        <thead><tr><th>نام</th><th>ایمیل و شماره موبایل</th><th>نقش فعلی</th><th>انتخاب</th></tr></thead>
        <tbody>{users.data.items.map(user => <tr key={user.id}>
          <td><strong>{user.name}</strong></td><td><RoleUserContact user={user}/></td><td>{roleLabel(user.role)}</td>
          <td><Button variant="secondary" aria-haspopup="dialog" aria-label={`انتخاب ${user.name}`} onClick={() => choose(user)}>
            انتخاب کاربر
          </Button></td>
        </tr>)}</tbody>
      </AdminTable> : <p role="status">کاربری با این نام، ایمیل یا شماره موبایل پیدا نشد.</p>)}
      {lookupId && <LoadState {...linked} retry={linked.reload}/>}
      {message && <Notice tone="success" live="polite">{message}</Notice>}
    </section>
    <Dialog open={!!target} title={confirm ? 'تأیید تغییر نقش کاربر' : `تغییر نقش ${target?.name ?? ''}`}
      initialFocusRef={roleSelect} dismissible={!busy} onClose={closeEditor}
      actions={<>
        <Button variant="secondary" disabled={busy} onClick={closeEditor}>{confirm ? 'بازگشت' : 'انصراف'}</Button>
        <Button type="submit" form={roleFormId} disabled={!canChange} loading={busy}>{confirm ? 'ثبت نقش' : 'بررسی و تأیید تغییر'}</Button>
      </>}>
      {target && <form id={roleFormId} className="cent-form" onSubmit={event => {
        event.preventDefault()
        if (!canChange || busy) return
        if (confirm) void save()
        else setConfirm(true)
      }}>
        <RoleUserContact user={target}/>
        {confirm ? <p>نقش «{target.name}» از «{roleLabel(target.role)}» به «{roleLabel(role)}» تغییر می‌کند و در ممیزی ثبت می‌شود.</p> : <>
          <p>نقش فعلی <strong>{roleLabel(target.role)}</strong></p>
          <label>نقش جدید<select ref={roleSelect} required value={role} onChange={event => { setRole(event.target.value); setError('') }}>
            <option value="">انتخاب نقش</option>
            {roleData.roles.map(value => <option value={value} key={value} disabled={value === target.role || (value !== 'STUDENT' && !target.verifiedIdentity)}>{roleLabel(value)}</option>)}
          </select></label>
          {!target.verifiedIdentity && <Notice>برای دادن نقش مدیریتی، کاربر باید هویت خود را تأیید کند.</Notice>}
          {error && <Notice tone="error" live="assertive">{error}</Notice>}
        </>}
      </form>}
    </Dialog>
    <AdminTable label="نقش‌ها و مجوزها"><thead><tr><th>نقش</th><th>مجوزها</th></tr></thead>
      <tbody>{roleData.matrix.map(row => <tr key={row.role}><td>{roleLabel(row.role)}</td><td>{row.permissions.map(permissionLabel).join('، ')}</td></tr>)}</tbody>
    </AdminTable>
    <AdminAudit key={auditRevision}/>
  </>
}

function RoleUserContact({ user }: { user: AdminUser }) {
  const email = adminContact(user.email)
  return <span className="admin-role-user-contact">
    {email !== '—' && <bdi dir="ltr">{email}</bdi>}
    {user.phone ? <bdi dir="ltr">{user.phone}</bdi> : email === '—' && '—'}
  </span>
}
interface AdminAuditEvent {
  id: string
  actorId: string
  actorName: string | null
  actorPhone: string | null
  action: string
  entityId: string
  createdAt: string
}

function AdminAudit() {
  const [page, setPage] = useState(1)
  const load = useCallback(() => centRequest<Paged<AdminAuditEvent>>(`/admin/audit?page=${page}`), [page])
  const remote = useRemote(load)
  return <section className="admin-panel">
    <h2>رویدادهای ممیزی</h2>
    <LoadState {...remote} retry={remote.reload}/>
    {remote.data && <AdminTable label="رویدادهای ممیزی" footer={<AdminPagination data={remote.data} setPage={setPage}/>}>
      <thead><tr><th>اقدام ثبت‌شده</th><th>عامل</th><th>هدف</th><th>زمان</th></tr></thead>
      <tbody>{remote.data.items.map(event => <tr key={event.id}>
        <td><bdi>{event.action}</bdi></td>
        <td><div>
          <strong>{event.actorName || (event.actorId === '00000000-0000-0000-0000-000000000000' ? 'سامانه' : 'عامل نامشخص')}</strong>
          {event.actorPhone ? <div><bdi dir="ltr">{event.actorPhone}</bdi></div> :
            event.actorName && <div className="muted-text">شماره ثبت نشده</div>}
        </div></td>
        <td><bdi className="admin-id">{event.entityId}</bdi></td>
        <td>{dateFa(event.createdAt)}</td>
      </tr>)}</tbody>
    </AdminTable>}
  </section>
}
interface Settings { examsEnabled: boolean; googleEnabled: boolean; subjectMockAdmissionConfigured: boolean; maxContentStorageBytes: number; storageOverridden: boolean; roleModel: string }
const loadSettings = () => centRequest<Settings>('/admin/settings')
export function AdminSettingsPage() {
  const remote = useRemote(loadSettings)
  const data = remote.data
  return <>
    <AdminPageHeader title="تنظیمات" description="سقف فضای محتوای تصویری و وضعیت قابلیت‌های سرور."/>
    <LoadState {...remote} retry={remote.reload}/>
    {data && <div className="admin-two-columns">
      <section className="admin-panel">
        <h2>فضای محتوای تصویری</h2>
        <div className="admin-detail-row">
          <div className="admin-setting-value">
            <strong>{number(data.maxContentStorageBytes / 1048576)} مگابایت</strong>
            <span>{data.storageOverridden ? 'سقف سفارشی' : 'سقف پیش‌فرض سرور'}</span>
          </div>
          <div className="admin-row-actions">
            <AdminRecordActions label="سقف فضای محتوا" path="/admin/settings/content-storage"
              deletePath={data.storageOverridden ? '/admin/settings/content-storage' : ''}
              deleteLabel="بازنشانی" deleteDescription="مقدار سفارشی حذف می‌شود و سقف پیش‌فرض سرور اعمال خواهد شد."
              fields={[{ name: 'maxContentStorageBytes', label: 'سقف ذخیره (مگابایت)', value: data.maxContentStorageBytes / 1048576, type: 'number', min: 1, max: 1048576, step: 'any', multiplier: 1048576 }]}
              afterChange={remote.reload}/>
          </div>
        </div>
      </section>
      <section className="admin-panel">
        <h2>قابلیت‌های سرور</h2>
        {([['موتور آزمون', data.examsEnabled], ['ورود گوگل', data.googleEnabled], ['سیاست پذیرش آزمون موضوعی', data.subjectMockAdmissionConfigured]] as const).map(([label, enabled]) =>
          <div className="admin-detail-row" key={label}><span>{label}</span><span className={`admin-status${enabled ? ' success' : ''}`}>{enabled ? 'فعال' : 'غیرفعال'}</span></div>)}
      </section>
    </div>}
  </>
}
export function AdminProductsPage() { return <><AdminPageHeader title="محصولات" description="محصولات، اشتراک‌ها و پیشنهادهای فروش درس‌ها را مدیریت کنید."/><SubjectOffersAdmin/><CentProductsAdmin/></> }
