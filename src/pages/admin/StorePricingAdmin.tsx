import { useState, type FormEvent } from 'react'
import { centRequest } from '../../services/cent'
import { durationLabel, payablePrice, toman, type SalePlan, type StorePackage } from '../../services/subjects'
import { LoadState, useRemote } from '../../components/CentUI'
import { AdminIconButton, AdminTable } from './AdminUI'

const terms = [...Array.from({ length: 12 }, (_, index) => index + 1), 0]
const emptyPlan = (months: number): SalePlan => ({ months, priceRial: 0, salePriceRial: null })
const rial = (value: string) => Math.round(Number(value) * 10)

export function PricingPlansEditor({ plans, onChange, disabled }: { plans: SalePlan[]; onChange: (plans: SalePlan[]) => void; disabled?: boolean }) {
  const remaining = terms.filter(term => plans.every(plan => plan.months !== term))
  function update(index: number, plan: SalePlan) {
    onChange(plans.map((current, i) => i === index ? plan : current))
  }
  return <fieldset className="admin-pricing-plans" disabled={disabled}>
    <legend>مدت و قیمت دسترسی</legend>
    {plans.map((plan, index) => <div className="form-grid admin-pricing-plan" key={index}>
      <label>مدت<select aria-label="مدت" value={plan.months} onChange={event => update(index, { ...plan, months: Number(event.target.value) })}>
        {terms.filter(term => term === plan.months || remaining.includes(term)).map(term =>
          <option key={term} value={term}>{durationLabel(term)}</option>)}
      </select></label>
      <label>قیمت اصلی (تومان)<input type="number" required min={0.1} max={100000000000} step={0.1}
        value={plan.priceRial ? plan.priceRial / 10 : ''} onChange={event => update(index, { ...plan, priceRial: rial(event.target.value) })}/></label>
      <label>قیمت با تخفیف (تومان، اختیاری)<input type="number" min={0.1} max={Math.max(0.1, (plan.priceRial - 1) / 10)} step={0.1}
        value={plan.salePriceRial === null ? '' : plan.salePriceRial / 10}
        onChange={event => update(index, { ...plan, salePriceRial: event.target.value === '' ? null : rial(event.target.value) })}/></label>
      <button type="button" className="button button-secondary button-small" onClick={() => onChange(plans.filter((_, i) => i !== index))}>حذف مدت</button>
    </div>)}
    {remaining.length > 0 && <button type="button" className="button button-secondary button-small" onClick={() => onChange([...plans, emptyPlan(remaining[0])])}>افزودن مدت</button>}
  </fieldset>
}

interface PackageCourse { subjectId: string; title: string; available: boolean }
const loadPackages = () => centRequest<StorePackage[]>('/admin/store-packages')
const newPackage = (): StorePackage => ({ id: crypto.randomUUID(), title: '', subjectIds: [], plans: [emptyPlan(1)], active: false })

export function StorePackagesAdmin({ courses }: { courses: PackageCourse[] }) {
  const remote = useRemote(loadPackages)
  const [draft, setDraft] = useState<StorePackage | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft || busy) return
    setBusy(true)
    setMessage('')
    try {
      await centRequest('/admin/store-packages/' + draft.id, { method: 'PUT', body: JSON.stringify(draft) })
      setDraft(null)
      setMessage('بسته ذخیره شد.')
      remote.reload()
    } catch (error) { setMessage(error instanceof Error ? error.message : 'بسته ذخیره نشد.') }
    finally { setBusy(false) }
  }
  return <section className="admin-panel">
    <div className="cent-section-head"><h2>بسته‌های آموزشی</h2>
      <button type="button" className="button button-secondary button-small" disabled={busy} onClick={() => { setDraft(newPackage()); setMessage('') }}>بستهٔ جدید</button>
    </div>
    <LoadState {...remote} retry={remote.reload}/>
    {draft && <form className="cent-form" onSubmit={save}>
      <label>عنوان بسته<input value={draft.title} required maxLength={200} onChange={event => setDraft({ ...draft, title: event.target.value })}/></label>
      <fieldset><legend>درس‌های بسته (حداقل دو درس)</legend>
        {courses.map(course => <label className="cent-checkbox" key={course.subjectId}>
          <input type="checkbox" checked={draft.subjectIds.includes(course.subjectId)} onChange={event => setDraft({
            ...draft, subjectIds: event.target.checked ? [...draft.subjectIds, course.subjectId] : draft.subjectIds.filter(id => id !== course.subjectId)
          })}/>
          {course.title}{course.available ? '' : ' · فروش درس تأیید نشده'}
        </label>)}
      </fieldset>
      <PricingPlansEditor plans={draft.plans} onChange={plans => setDraft({ ...draft, plans })}/>
      <label className="cent-checkbox"><input type="checkbox" checked={draft.active} onChange={event => setDraft({ ...draft, active: event.target.checked })}/> فروش بسته فعال باشد</label>
      <div className="admin-row-actions">
        <button type="submit" className="button button-primary" disabled={busy || draft.subjectIds.length < 2 || draft.plans.length === 0}>ذخیره بسته</button>
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => { setDraft(null); setMessage('') }}>انصراف</button>
      </div>
    </form>}
    {message && <p role="status">{message}</p>}
    {remote.data && <AdminTable label="بسته‌های آموزشی">
      <thead><tr><th>بسته</th><th>درس‌ها</th><th>قیمت‌ها</th><th>وضعیت</th><th>اقدامات</th></tr></thead>
      <tbody>{remote.data.map(pack => <tr key={pack.id}><td>{pack.title}</td>
        <td>{pack.subjectIds.map(id => courses.find(course => course.subjectId === id)?.title ?? id).join('، ')}</td>
        <td>{pack.plans.map(plan => <div key={plan.months}>{durationLabel(plan.months)} · {toman(payablePrice(plan))}</div>)}</td>
        <td>{!pack.active ? 'غیرفعال' : pack.subjectIds.every(id => courses.some(course => course.subjectId === id && course.available)) ? 'فعال' : 'در انتظار تأیید درس‌ها'}</td>
        <td><AdminIconButton action="edit" label={`ویرایش بستهٔ ${pack.title}`} disabled={busy} onClick={() => { setDraft(pack); setMessage('') }}/></td>
      </tr>)}</tbody>
    </AdminTable>}
  </section>
}
