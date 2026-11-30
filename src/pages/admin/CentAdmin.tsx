import { useId, useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { LoadState, useRemote } from '../../components/CentUI'
import { Dialog } from '../../components/Dialog'
import { Button, Notice } from '../../components/UI'
import { centRequest, toman, type StoreProduct } from '../../services/cent'
import { AdminRecordActions } from './AdminRecordActions'
import { AdminIconButton, AdminTable } from './AdminUI'

const fetchProductOptions = () => centRequest<{
  trainings: { id: string; title: string; published?: boolean; courseTitle?: string | null; courseActive?: boolean }[]
  products: StoreProduct[]
}>('/admin/product-options')
type ProductDraft = { mode: 'create' | 'edit'; product: StoreProduct }

export function CentProductsAdmin() {
  const remote = useRemote(fetchProductOptions, { retainOnReload: true })
  const [draft, setDraft] = useState<ProductDraft | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const formId = useId()
  const product = draft?.product
  const products = remote.data?.products.filter(p => p.kind === 'TRAINING' || p.kind === 'SUBSCRIPTION') ?? []
  const trainings = remote.data?.trainings ?? []

  function open(product?: StoreProduct) {
    setDraft({
      mode: product ? 'edit' : 'create',
      product: product ?? { id: crypto.randomUUID(), title: '', kind: 'SUBSCRIPTION',
        trainingId: null, priceRial: 100000, durationDays: 30, active: false },
    })
    setError('')
    setMessage('')
  }

  function updateProduct(changes: Partial<StoreProduct>) {
    setDraft(current => current && { ...current, product: { ...current.product, ...changes } })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!product || busy) return
    setBusy(true)
    setError('')
    try {
      await centRequest(`/admin/products/${encodeURIComponent(product.id)}`, {
        method: 'PUT',
        body: JSON.stringify(product),
      })
      setDraft(null)
      remote.reload()
      setMessage('محصول ذخیره شد.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیره انجام نشد.')
    } finally {
      setBusy(false)
    }
  }

  function saleStatus(product: StoreProduct) {
    if (!product.active) return 'فروش غیرفعال'
    if (product.kind === 'SUBSCRIPTION') return 'فعال'
    const training = trainings.find(item => item.id === product.trainingId)
    if (!training?.courseTitle) return 'محتوای مادر تعیین نشده'
    if (training.courseActive === false) return 'محتوای مادر غیرفعال است'
    if (training.published === false) return 'آموزش منتشر نشده'
    return 'قابل نمایش در فروشگاه'
  }

  return <section className="admin-panel">
    <div className="cent-section-head">
      <h2>تعریف دسترسی</h2>
      <Button variant="secondary" size="small" onClick={() => open()}>
        <Plus size={16} aria-hidden="true"/>افزودن محصول
      </Button>
    </div>
    <LoadState {...remote} retry={remote.reload}/>
    {remote.data && <AdminTable label="فهرست محصولات">
      <thead><tr><th>محصول</th><th>دسترسی</th><th>قیمت</th><th>وضعیت</th><th className="admin-action-cell">اقدامات</th></tr></thead>
      <tbody>{products.map(p => <tr key={p.id}>
        <td>{p.title}</td>
        <td>{p.kind === 'TRAINING' ? 'دائمی' : `${p.durationDays} روز`}</td>
        <td>{toman(p.priceRial)}</td>
        <td>{saleStatus(p)}</td>
        <td className="admin-action-cell"><div className="admin-row-actions">
          <AdminIconButton action="edit" label={`ویرایش ${p.title}`} disabled={busy} onClick={() => open(p)}/>
          <AdminRecordActions label={p.title} path={`/admin/products/${p.id}`} afterChange={remote.reload}/>
        </div></td>
      </tr>)}</tbody>
    </AdminTable>}
    {message && <p role="status">{message}</p>}
    {draft && product && <Dialog open title={draft.mode === 'create' ? 'افزودن محصول' : 'ویرایش محصول'}
      onClose={() => setDraft(null)} dismissible={!busy} actions={<>
        <Button variant="secondary" disabled={busy} onClick={() => setDraft(null)}>انصراف</Button>
        <Button type="submit" form={formId} loading={busy}>ذخیره محصول</Button>
      </>}>
      <form id={formId} className="cent-form" onSubmit={save}>
        <label>عنوان<input data-dialog-initial disabled={busy} value={product.title} required maxLength={200}
          onChange={event => updateProduct({ title: event.target.value })}/></label>
        <label>نوع<select aria-label="نوع" disabled={busy} value={product.kind} onChange={event => {
          const kind = event.target.value === 'SUBSCRIPTION' ? 'SUBSCRIPTION' : 'TRAINING'
          updateProduct({ kind, trainingId: null, durationDays: kind === 'SUBSCRIPTION' ? 30 : null })
        }}>
          <option value="TRAINING">خرید دائمی آموزش</option>
          <option value="SUBSCRIPTION">اشتراک مطالعه</option>
        </select></label>
        {product.kind === 'TRAINING' ? <label>آموزش<select aria-label="آموزش" disabled={busy} value={product.trainingId ?? ''} required
          onChange={event => updateProduct({ trainingId: event.target.value || null })}>
          <option value="">انتخاب آموزش</option>
          {trainings.map(training => <option key={training.id} value={training.id}>
            {training.title} · {training.courseTitle ?? 'بدون محتوای مادر'}
          </option>)}
        </select></label> : <label>مدت (روز)<input type="number" min={1} max={366} required disabled={busy}
          value={product.durationDays ?? ''} onChange={event => updateProduct({ durationDays: event.target.valueAsNumber || null })}/></label>}
        <label>قیمت (ریال)<input type="number" min={1} step={1} max={1000000000000} required disabled={busy} value={product.priceRial || ''}
          onChange={event => updateProduct({ priceRial: Number(event.target.value) })}/><small>{toman(product.priceRial)}</small></label>
        <label className="cent-checkbox"><input type="checkbox" disabled={busy} checked={product.active}
          onChange={event => updateProduct({ active: event.target.checked })}/> فروش این محصول فعال باشد</label>
        {error && <Notice tone="error" live="assertive">{error}</Notice>}
      </form>
    </Dialog>}
  </section>
}
