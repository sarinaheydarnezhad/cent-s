import { useState, type FormEvent } from 'react'
import { centRequest } from '../../services/cent'
import { durationLabel, payablePrice, toman, type SalePlan, type StorePackage } from '../../services/subjects'
import { LoadState, useRemote } from '../../components/CentUI'
import { AdminIconButton, AdminTable } from './AdminUI'
import { Button, Notice } from '../../components/UI'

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
export interface SimulatorProduct { id: string; title: string; revision: number; priceRial: number; discountPriceRial: number | null; packageOnly: boolean; available: boolean }
export const loadSimulatorProducts = () => centRequest<SimulatorProduct[]>('/admin/simulator-products')

export function SimulatorProductsAdmin({ remote }: { remote: ReturnType<typeof useRemote<SimulatorProduct[]>> }) {
  const [draft, setDraft] = useState<SimulatorProduct | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft || busy) return
    setBusy(true); setError(''); setSaved('')
    try {
      await centRequest(`/admin/simulator-products/${encodeURIComponent(draft.id)}/pricing`, {
        method: 'PUT', body: JSON.stringify({ revision: draft.revision, priceRial: draft.priceRial,
          discountPriceRial: draft.discountPriceRial, packageOnly: draft.packageOnly }),
      })
      setDraft(null)
      setSaved('قیمت و دسترسی آزمون ذخیره شد.')
      remote.reload()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'قیمت آزمون ذخیره نشد.')
    } finally { setBusy(false) }
  }

  return <section className="admin-panel">
    <h2>تست‌های شبیه‌ساز</h2>
    <LoadState {...remote} retry={remote.reload}/>
    {draft && <form className="cent-form" onSubmit={save}>
      <h3>{draft.title}</h3>
      <label className="cent-checkbox"><input type="checkbox" checked={draft.packageOnly} disabled={busy} onChange={event => {
        const packageOnly = event.target.checked
        setDraft({ ...draft, packageOnly, priceRial: packageOnly ? 0 : draft.priceRial, discountPriceRial: packageOnly ? null : draft.discountPriceRial })
      }}/> فقط در بسته‌های آموزشی</label>
      {!draft.packageOnly && <div className="form-grid">
        <label>قیمت تک‌آزمون (تومان)<input type="number" required min={0} max={200000000} step={0.1} disabled={busy}
          value={draft.priceRial / 10} onChange={event => {
            const priceRial = rial(event.target.value)
            setDraft({ ...draft, priceRial, discountPriceRial: (draft.discountPriceRial ?? 0) < priceRial ? draft.discountPriceRial : null })
          }}/><small>قیمت صفر یعنی آزمون رایگان است.</small></label>
        {draft.priceRial > 1 && <label>قیمت با تخفیف (تومان، اختیاری)<input type="number" disabled={busy} min={0.1}
          max={(draft.priceRial - 1) / 10} step={0.1} value={draft.discountPriceRial === null ? '' : draft.discountPriceRial / 10}
          onChange={event => setDraft({ ...draft, discountPriceRial: event.target.value ? rial(event.target.value) : null })}/></label>}
      </div>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="admin-actions">
        <Button type="submit" loading={busy}>ذخیره</Button>
        <Button variant="secondary" disabled={busy} onClick={() => { setDraft(null); setError('') }}>انصراف</Button>
      </div>
    </form>}
    {saved && <p role="status">{saved}</p>}
    {remote.data?.length ? <AdminTable label="تست‌های شبیه‌ساز">
      <thead><tr><th>آزمون</th><th>فروش و دسترسی</th><th>اقدامات</th></tr></thead>
      <tbody>{remote.data.map(exam => <tr key={exam.id}>
        <td>{exam.title}</td>
        <td>{!exam.available ? 'غیرفعال' : exam.packageOnly ? 'فقط در بسته' : exam.priceRial ? toman(exam.discountPriceRial ?? exam.priceRial) : 'رایگان'}</td>
        <td><AdminIconButton action="edit" label={`قیمت‌گذاری ${exam.title}`} disabled={!exam.available || busy || remote.busy}
          onClick={() => { setDraft(exam); setError(''); setSaved('') }}/></td>
      </tr>)}</tbody>
    </AdminTable> : remote.data && <p>آزمون شبیه‌ساز منتشرشده‌ای برای فروش ثبت نشده است.</p>}
  </section>
}

const loadPackages = () => centRequest<StorePackage[]>('/admin/store-packages')
const newPackage = (): StorePackage => ({ id: crypto.randomUUID(), title: '', subjectIds: [], examVersionIds: [], plans: [emptyPlan(1)], active: false })

export function StorePackagesAdmin({ courses, exams }: { courses: PackageCourse[]; exams: SimulatorProduct[] }) {
  const remote = useRemote(loadPackages)
  const [draft, setDraft] = useState<StorePackage | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const selectedExams = draft?.examVersionIds ?? []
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
      <fieldset disabled={busy}><legend>درس‌های بسته</legend>
        {courses.map(course => <label className="cent-checkbox" key={course.subjectId}>
          <input type="checkbox" checked={draft.subjectIds.includes(course.subjectId)} onChange={event => setDraft({
            ...draft, subjectIds: event.target.checked ? [...draft.subjectIds, course.subjectId] : draft.subjectIds.filter(id => id !== course.subjectId)
          })}/>
          {course.title}{course.available ? '' : ' · فروش درس تأیید نشده'}
        </label>)}
      </fieldset>
      {(exams.length > 0 || selectedExams.length > 0) && <fieldset disabled={busy}><legend>تست‌های شبیه‌ساز بسته</legend>
        <p>هر آزمون شامل یک بار شرکت در مدت اعتبار بسته است.</p>
        {[...exams, ...selectedExams.filter(id => !exams.some(exam => exam.id === id)).map(id => ({
          id, title: 'آزمون غیرفعال', available: false,
        }))].map(exam => <label className="cent-checkbox" key={exam.id}>
          <input type="checkbox" checked={selectedExams.includes(exam.id)} disabled={!exam.available && !selectedExams.includes(exam.id)}
            onChange={event => setDraft({ ...draft, examVersionIds: event.target.checked ? [...selectedExams, exam.id] : selectedExams.filter(id => id !== exam.id) })}/>
          {exam.title}{exam.available ? '' : ' · غیرفعال'}
        </label>)}
      </fieldset>}
      <PricingPlansEditor plans={draft.plans} onChange={plans => setDraft({ ...draft, plans })}/>
      <label className="cent-checkbox"><input type="checkbox" checked={draft.active} onChange={event => setDraft({ ...draft, active: event.target.checked })}/> فروش بسته فعال باشد</label>
      <div className="admin-row-actions">
        <button type="submit" className="button button-primary" disabled={busy || !draft.subjectIds.length || draft.subjectIds.length + selectedExams.length < 2 || !draft.plans.length}>ذخیره بسته</button>
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => { setDraft(null); setMessage('') }}>انصراف</button>
      </div>
    </form>}
    {message && <p role="status">{message}</p>}
    {remote.data && <AdminTable label="بسته‌های آموزشی">
      <thead><tr><th>بسته</th><th>درس‌ها</th><th>آزمون‌ها</th><th>قیمت‌ها</th><th>وضعیت</th><th>اقدامات</th></tr></thead>
      <tbody>{remote.data.map(pack => <tr key={pack.id}><td>{pack.title}</td>
        <td>{pack.subjectIds.map(id => courses.find(course => course.subjectId === id)?.title ?? id).join('، ')}</td>
        <td>{pack.examTitles?.join('، ') || '—'}</td>
        <td>{pack.plans.map(plan => <div key={plan.months}>{durationLabel(plan.months)} · {toman(payablePrice(plan))}</div>)}</td>
        <td>{!pack.active ? 'غیرفعال' : pack.examsAvailable !== false && pack.subjectIds.every(id => courses.some(course => course.subjectId === id && course.available)) ? 'فعال' : 'محتوای بسته در دسترس نیست'}</td>
        <td><AdminIconButton action="edit" label={`ویرایش بستهٔ ${pack.title}`} disabled={busy} onClick={() => { setDraft(pack); setMessage('') }}/></td>
      </tr>)}</tbody>
    </AdminTable>}
  </section>
}
