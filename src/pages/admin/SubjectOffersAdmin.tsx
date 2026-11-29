import { AdminIconButton, AdminTable } from './AdminUI'
import { Ban, Check } from 'lucide-react'
import { AdminRecordActions } from './AdminRecordActions'
import { useEffect, useRef, useState } from 'react'
import { centRequest, dateFa } from '../../services/cent'
import { durationLabel, payablePrice, toman, type SalePlan } from '../../services/subjects'
import { LoadState, useRemote } from '../../components/CentUI'
import { ConfirmationDialog } from '../../components/Dialog'
import { Notice } from '../../components/UI'
import { PricingPlansEditor, StorePackagesAdmin } from './StorePricingAdmin'

interface Offer { subjectId: string; title: string; contentReleaseId: string; available: boolean; reviewedAt: string | null; plans: SalePlan[] }
const loadOffers = () => centRequest<Offer[]>('/admin/subject-offers')
export function SubjectOffersAdmin() {
  const remote = useRemote(loadOffers), [selected, setSelected] = useState<Offer | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  const [draft, setDraft] = useState<Offer | null>(null)
  const pricingHeading = useRef<HTMLHeadingElement>(null)
  const editingSubject = draft?.subjectId
  useEffect(() => {
    if (editingSubject) pricingHeading.current?.focus()
  }, [editingSubject])
  async function prepareCourses() {
    if (busy) return
    setBusy(true); setMessage('')
    try {
      const courses = await centRequest<{ trainingId: string | null }[]>('/admin/subject-offers/prepare', { method: 'POST' })
      setMessage(courses.some(course => course.trainingId) ? 'دوره‌ها برای قیمت‌گذاری آماده شدند.' : 'هنوز دوره‌ای با آموزش مرتبط برای قیمت‌گذاری وجود ندارد.')
      remote.reload()
    } catch (error) { setMessage(error instanceof Error ? error.message : 'آماده‌سازی دوره‌ها انجام نشد.') }
    finally { setBusy(false) }
  }
  async function savePricing() {
    if (!draft || busy) return
    setBusy(true); setMessage('')
    try {
      await centRequest(`/admin/subject-offers/${encodeURIComponent(draft.subjectId)}/pricing`, {
        method: 'PUT', body: JSON.stringify({ plans: draft.plans })
      })
      setDraft(null)
      setMessage('قیمت‌های درس ثبت شد.')
      remote.reload()
    } catch (error) { setMessage(error instanceof Error ? error.message : 'قیمت‌ها ذخیره نشد.') }
    finally { setBusy(false) }
  }
  async function submit() {
    if (!selected) return
    setBusy(true); setMessage('')
    try { await centRequest(`/admin/subject-offers/${selected.subjectId}`, { method: 'PUT', body: JSON.stringify({ contentReleaseId: selected.contentReleaseId, available: !selected.available, confirmReviewedContent: !selected.available }) }); setSelected(null); setMessage('وضعیت فروش درس ثبت شد.'); remote.reload() }
    catch (error) { setSelected(null); setMessage(error instanceof Error ? error.message : 'تغییر ثبت نشد.') }
    finally { setBusy(false) }
  }
  return <>
    <StorePackagesAdmin courses={remote.data ?? []}/>
    <section className="admin-panel">
      <div className="cent-section-head">
        <h2>قیمت و مدت دسترسی دوره‌های تکی</h2>
        <button type="button" className="button button-secondary button-small" disabled={busy || remote.busy || !remote.data}
          onClick={() => void prepareCourses()}>آماده‌سازی دوره‌ها برای قیمت‌گذاری</button>
      </div>
      <LoadState {...remote} retry={remote.reload}/>
      {draft && <form className="cent-form" onSubmit={event => { event.preventDefault(); void savePricing() }}>
        <h3 ref={pricingHeading} tabIndex={-1}>ویرایش قیمت {draft.title}</h3>
        <PricingPlansEditor plans={draft.plans} onChange={plans => setDraft({ ...draft, plans })}/>
        <div className="admin-row-actions">
          <button type="submit" className="button button-primary" disabled={busy}>ذخیره قیمت‌ها</button>
          <button type="button" className="button button-secondary" disabled={busy} onClick={() => { setDraft(null); setMessage('') }}>انصراف</button>
        </div>
      </form>}
      {remote.data && (remote.data.length ? <AdminTable label="پیشنهادهای فروش درس">
        <thead><tr><th>درس</th><th>مدت و قیمت</th><th>نسخه محتوا</th><th>فروش</th><th>بازبینی</th><th className="admin-action-cell">اقدامات</th></tr></thead>
        <tbody>{remote.data.map(o => <tr key={o.subjectId}>
          <td>{o.title}</td>
          <td>{o.plans.length ? o.plans.map(plan => <div key={plan.months}>{durationLabel(plan.months)} · {toman(payablePrice(plan))}</div>) : 'فروش تکی غیرفعال'}</td>
          <td><bdi>{o.contentReleaseId}</bdi></td><td>{o.available ? 'فعال' : 'بسته'}</td>
          <td>{o.reviewedAt ? dateFa(o.reviewedAt) : 'تأیید نشده'}</td>
          <td className="admin-action-cell"><div className="admin-row-actions">
            <button type="button" className="button button-secondary button-small" aria-label={`ویرایش قیمت ${o.title}`}
              disabled={busy} onClick={() => { setDraft(o); setMessage('') }}>ویرایش قیمت</button>
            <AdminIconButton icon={o.available ? Ban : Check} label={o.available ? 'توقف فروش' : 'تأیید و فعال‌سازی'} disabled={busy} onClick={() => setSelected(o)}/>
            <AdminRecordActions label={o.title} path={`/admin/subject-offers/${encodeURIComponent(o.subjectId)}`} afterChange={remote.reload}/>
          </div></td>
        </tr>)}</tbody>
      </AdminTable> : <Notice>برای نمایش دکمهٔ ویرایش قیمت، دوره‌های موجود را برای قیمت‌گذاری آماده کنید.</Notice>)}
      {message && <p role="status">{message}</p>}
      <ConfirmationDialog open={!!selected} title={selected?.available ? 'توقف فروش درس' : 'تأیید بازبینی و فروش درس'}
        description={selected?.available ? 'فروش جدید این درس، از جمله در بسته‌ها، متوقف می‌شود. دسترسی‌های قبلی حفظ می‌شوند.' : 'با تأیید، مسئولیت بازبینی محتوای همین نسخه و مناسب‌بودن آن برای فروش را می‌پذیرید.'}
        confirmLabel="تأیید و ثبت" busy={busy} onClose={() => setSelected(null)} onConfirm={() => void submit()}/>
    </section>
  </>
}
