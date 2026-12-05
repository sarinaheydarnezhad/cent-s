import { AdminIconButton, AdminTable } from './AdminUI'
import { Ban, Check } from 'lucide-react'
import { AdminRecordActions } from './AdminRecordActions'
import { useId, useState } from 'react'
import { centRequest } from '../../services/cent'
import { durationLabel, payablePrice, toman, type SalePlan } from '../../services/subjects'
import { LoadState, useRemote } from '../../components/CentUI'
import { ConfirmationDialog, Dialog } from '../../components/Dialog'
import { Button, Notice } from '../../components/UI'
import { loadSimulatorProducts, PricingPlansEditor, SimulatorProductsAdmin, StorePackagesAdmin } from './StorePricingAdmin'

interface Offer { subjectId: string; title: string; available: boolean; saleReady?: boolean; plans: SalePlan[] }
const loadOffers = () => centRequest<Offer[]>('/admin/subject-offers')
export function SubjectOffersAdmin() {
  const remote = useRemote(loadOffers, { retainOnReload: true }), [selected, setSelected] = useState<Offer | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  const [draft, setDraft] = useState<Offer | null>(null)
  const [pricingError, setPricingError] = useState('')
  const pricingFormId = useId()
  const simulators = useRemote(loadSimulatorProducts)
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
    setBusy(true); setPricingError('')
    try {
      await centRequest(`/admin/subject-offers/${encodeURIComponent(draft.subjectId)}/pricing`, {
        method: 'PUT', body: JSON.stringify({ plans: draft.plans })
      })
      setDraft(null)
      setMessage('قیمت‌های درس ثبت شد.')
      remote.reload()
    } catch (error) { setPricingError(error instanceof Error ? error.message : 'قیمت‌ها ذخیره نشد.') }
    finally { setBusy(false) }
  }
  async function submit() {
    if (!selected) return
    setBusy(true); setMessage('')
    try { await centRequest(`/admin/subject-offers/${selected.subjectId}`, { method: 'PUT', body: JSON.stringify({ available: !selected.available }) }); setSelected(null); setMessage('وضعیت فروش درس ثبت شد.'); remote.reload() }
    catch (error) { setSelected(null); setMessage(error instanceof Error ? error.message : 'تغییر ثبت نشد.') }
    finally { setBusy(false) }
  }
  return <>
    <SimulatorProductsAdmin remote={simulators}/>
    <StorePackagesAdmin exams={simulators.data ?? []} courses={(remote.data ?? []).map(offer => ({ ...offer, available: offer.saleReady ?? offer.available }))}/>
    <section className="admin-panel">
      <div className="cent-section-head">
        <h2>قیمت و مدت دسترسی دوره‌های تکی</h2>
        <button type="button" className="button button-secondary button-small" disabled={busy || remote.busy || !remote.data}
          onClick={() => void prepareCourses()}>آماده‌سازی دوره‌ها برای قیمت‌گذاری</button>
      </div>
      <LoadState {...remote} retry={remote.reload}/>
      {remote.data && (remote.data.length ? <AdminTable label="پیشنهادهای فروش درس">
        <thead><tr><th>درس</th><th>مدت و قیمت</th><th>فروش</th><th className="admin-action-cell">اقدامات</th></tr></thead>
        <tbody>{remote.data.map(o => <tr key={o.subjectId}>
          <td>{o.title}</td>
          <td>{o.plans.length ? o.plans.map(plan => <div key={plan.months}>{durationLabel(plan.months)} · {toman(payablePrice(plan))}</div>) : 'فروش تکی غیرفعال'}</td>
          <td>{!o.available ? 'غیرفعال' : o.saleReady === false ? 'فعال · در انتظار انتشار منابع آموزشی' : 'فعال'}</td>
          <td className="admin-action-cell"><div className="admin-row-actions">
            <button type="button" className="button button-secondary button-small" aria-label={`ویرایش قیمت ${o.title}`}
              disabled={busy} onClick={() => { setDraft(o); setPricingError(''); setMessage('') }}>ویرایش قیمت</button>
            <AdminIconButton icon={o.available ? Ban : Check} label={o.available ? 'توقف فروش' : 'فعال‌سازی فروش'} disabled={busy} onClick={() => setSelected(o)}/>
            <AdminRecordActions label={o.title} path={`/admin/subject-offers/${encodeURIComponent(o.subjectId)}`} afterChange={remote.reload}/>
          </div></td>
        </tr>)}</tbody>
      </AdminTable> : <Notice>برای نمایش دکمهٔ ویرایش قیمت، دوره‌های موجود را برای قیمت‌گذاری آماده کنید.</Notice>)}
      {message && <p role="status">{message}</p>}
      {draft && <Dialog open title={`ویرایش قیمت ${draft.title}`} onClose={() => setDraft(null)} dismissible={!busy}
        actions={<>
          <Button variant="secondary" disabled={busy} onClick={() => setDraft(null)}>انصراف</Button>
          <Button type="submit" form={pricingFormId} loading={busy}>ذخیره قیمت‌ها</Button>
        </>}>
        <form id={pricingFormId} className="cent-form" onSubmit={event => { event.preventDefault(); void savePricing() }}>
          <PricingPlansEditor disabled={busy} plans={draft.plans} onChange={plans => setDraft({ ...draft, plans })}/>
          {pricingError && <Notice tone="error" live="assertive">{pricingError}</Notice>}
        </form>
      </Dialog>}
      <ConfirmationDialog open={!!selected} title={selected?.available ? 'توقف فروش درس' : 'فعال‌سازی فروش درس'}
        description={selected?.available ? 'فروش جدید این درس، از جمله در بسته‌ها، متوقف می‌شود. دسترسی‌های قبلی حفظ می‌شوند.' : 'پس از انتشار منابع آموزشی، دوره با قیمت‌ها و مدت‌های ثبت‌شده در فروشگاه قابل خرید است.'}
        confirmLabel="تأیید و ثبت" busy={busy} onClose={() => setSelected(null)} onConfirm={() => void submit()}/>
    </section>
  </>
}
