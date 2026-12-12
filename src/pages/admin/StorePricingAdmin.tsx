import { useState, type FormEvent } from 'react'
import { centRequest } from '../../services/cent'
import { durationLabel, payablePrice, priceLabel, type SalePlan, type StorePackage } from '../../services/subjects'
import { LoadState, useRemote } from '../../components/CentUI'
import { AdminIconButton, AdminTable } from './AdminUI'

const terms = [...Array.from({ length: 12 }, (_, index) => index + 1), 0]
const emptyPlan = (months: number): SalePlan => ({ months, priceRial: Number.NaN, salePriceRial: null })
const rial = (value: string) => Math.round(Number(value) * 10)

export function PricingPlansEditor({ plans, onChange, disabled, allowFree = false }: {
  plans: SalePlan[]; onChange: (plans: SalePlan[]) => void; disabled?: boolean; allowFree?: boolean
}) {
  const remaining = terms.filter(term => plans.every(plan => plan.months !== term))
  const minimum = allowFree ? 0 : 0.1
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
      <label>قیمت اصلی (تومان)<input type="number" required min={minimum} max={100000000000} step={0.1}
        value={Number.isFinite(plan.priceRial) ? plan.priceRial / 10 : ''} onChange={event => {
          const priceRial = event.target.value === '' ? Number.NaN : rial(event.target.value)
          update(index, { ...plan, priceRial, salePriceRial: allowFree && priceRial === 0 ? null : plan.salePriceRial })
        }}/>{allowFree && <small>قیمت صفر یعنی بسته رایگان است.</small>}</label>
      <label>قیمت با تخفیف (تومان، اختیاری)<input type="number" min={minimum} max={Math.max(minimum, (plan.priceRial - 1) / 10 || 0)} step={0.1}
        disabled={allowFree && !(plan.priceRial > 0)}
        value={plan.salePriceRial === null ? '' : plan.salePriceRial / 10}
        onChange={event => update(index, { ...plan, salePriceRial: event.target.value === '' ? null : rial(event.target.value) })}/></label>
      <button type="button" className="button button-secondary button-small" onClick={() => onChange(plans.filter((_, i) => i !== index))}>حذف مدت</button>
    </div>)}
    {remaining.length > 0 && <button type="button" className="button button-secondary button-small" onClick={() => onChange([...plans, emptyPlan(remaining[0])])}>افزودن مدت</button>}
  </fieldset>
}

interface PackageCourse { subjectId: string; title: string; available: boolean }
interface SimulatorProduct { id: string; title: string; available: boolean }
const loadSimulatorProducts = () => centRequest<SimulatorProduct[]>('/admin/simulator-products')

const loadPackages = () => centRequest<StorePackage[]>('/admin/store-packages')
const newPackage = (): StorePackage => ({ id: crypto.randomUUID(), title: '', subjectIds: [], examVersionIds: [], plans: [emptyPlan(1)], active: false })

export function StorePackagesAdmin({ courses }: { courses: PackageCourse[] }) {
  const remote = useRemote(loadPackages)
  const simulators = useRemote(loadSimulatorProducts)
  const exams = simulators.data ?? []
  const [draft, setDraft] = useState<StorePackage | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const selectedExams = draft?.examVersionIds ?? []
  const canSave = draft && draft.plans.length > 0 && (draft.subjectIds.length === 0
    ? selectedExams.length > 0 : draft.subjectIds.length + selectedExams.length >= 2)
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft || !canSave || busy) return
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
      <fieldset disabled={busy}><legend>درس‌های بسته (اختیاری برای بسته آزمون)</legend>
        {courses.map(course => <label className="cent-checkbox" key={course.subjectId}>
          <input type="checkbox" checked={draft.subjectIds.includes(course.subjectId)} onChange={event => setDraft({
            ...draft, subjectIds: event.target.checked ? [...draft.subjectIds, course.subjectId] : draft.subjectIds.filter(id => id !== course.subjectId)
          })}/>
          {course.title}{course.available ? '' : ' · فروش درس تأیید نشده'}
        </label>)}
      </fieldset>
      <fieldset disabled={busy}><legend>تست‌های شبیه‌ساز بسته</legend>
        <LoadState {...simulators} retry={simulators.reload}/>
        {simulators.data && exams.length === 0 && <p>آزمون شبیه‌ساز قابل فروش پیدا نشد.</p>}
        <p>در مدت اعتبار بسته، شرکت دوباره در آزمون‌ها نامحدود است.</p>
        {[...exams, ...selectedExams.filter(id => !exams.some(exam => exam.id === id)).map(id => ({
          id, title: 'آزمون غیرفعال', available: false,
        }))].map(exam => <label className="cent-checkbox" key={exam.id}>
          <input type="checkbox" checked={selectedExams.includes(exam.id)} disabled={!exam.available && !selectedExams.includes(exam.id)}
            onChange={event => setDraft({ ...draft, examVersionIds: event.target.checked ? [...selectedExams, exam.id] : selectedExams.filter(id => id !== exam.id) })}/>
          {exam.title}{exam.available ? '' : ' · غیرفعال'}
        </label>)}
      </fieldset>
      <PricingPlansEditor allowFree plans={draft.plans} onChange={plans => setDraft({ ...draft, plans })}/>
      <label className="cent-checkbox"><input type="checkbox" checked={draft.active} onChange={event => setDraft({ ...draft, active: event.target.checked })}/> فروش بسته فعال باشد</label>
      <div className="admin-row-actions">
        <button type="submit" className="button button-primary" disabled={busy || !canSave}>ذخیره بسته</button>
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => { setDraft(null); setMessage('') }}>انصراف</button>
      </div>
    </form>}
    {message && <p role="status">{message}</p>}
    {remote.data && <AdminTable label="بسته‌های آموزشی">
      <thead><tr><th>بسته</th><th>درس‌ها</th><th>آزمون‌ها</th><th>قیمت‌ها</th><th>وضعیت</th><th>اقدامات</th></tr></thead>
      <tbody>{remote.data.map(pack => <tr key={pack.id}><td>{pack.title}</td>
        <td>{pack.subjectIds.map(id => courses.find(course => course.subjectId === id)?.title ?? id).join('، ')}</td>
        <td>{pack.examTitles?.join('، ') || '—'}</td>
        <td>{pack.plans.map(plan => <div key={plan.months}>{durationLabel(plan.months)} · {priceLabel(payablePrice(plan))}</div>)}</td>
        <td>{!pack.active ? 'غیرفعال' : pack.examsAvailable !== false && pack.subjectIds.every(id => courses.some(course => course.subjectId === id && course.available)) ? 'فعال' : 'محتوای بسته در دسترس نیست'}</td>
        <td><AdminIconButton action="edit" label={`ویرایش بستهٔ ${pack.title}`} disabled={busy} onClick={() => { setDraft(pack); setMessage('') }}/></td>
      </tr>)}</tbody>
    </AdminTable>}
  </section>
}
