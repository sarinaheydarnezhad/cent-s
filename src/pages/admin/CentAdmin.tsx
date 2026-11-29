import { AdminIconButton, AdminTable } from './AdminUI'
import { AdminRecordActions } from './AdminRecordActions'
import { useState, type FormEvent } from 'react'
import { Save } from 'lucide-react'
import { centRequest, toman, type StoreProduct, type Training } from '../../services/cent'
import { LoadState, useRemote } from '../../components/CentUI'

const fetchProductOptions = () => centRequest<{ trainings: Training[]; products: StoreProduct[] }>('/admin/product-options')
export function CentProductsAdmin() {
  const remote = useRemote(fetchProductOptions)
  const [product, setProduct] = useState<StoreProduct>({ id: crypto.randomUUID(), title: '', kind: 'TRAINING', trainingId: null, priceRial: 100000, durationDays: null, active: false })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!window.confirm('قیمت و وضعیت فروش محصول ثبت شود؟ مبلغ سفارش‌های قبلی تغییر نمی‌کند.')) return
    setBusy(true); setMessage('')
    try { await centRequest(`/admin/products/${product.id}`, { method: 'PUT', body: JSON.stringify(product) }); remote.reload(); setMessage('محصول ذخیره شد.') }
    catch (e) { setMessage(e instanceof Error ? e.message : 'ذخیره انجام نشد.') } finally { setBusy(false) }
  }
  return <><LoadState {...remote} retry={remote.reload}/><form className="card cent-admin-panel cent-form" onSubmit={save}><div className="cent-section-head"><h2>تعریف دسترسی</h2><button type="button" className="button button-secondary button-small" onClick={() => setProduct({ id: crypto.randomUUID(), title: '', kind: 'SUBSCRIPTION', trainingId: null, priceRial: 100000, durationDays: 30, active: false })}>محصول جدید</button></div><div className="form-grid"><label>عنوان<input value={product.title} required maxLength={200} onChange={e => setProduct({ ...product, title: e.target.value })}/></label><label>نوع<select value={product.kind} onChange={e => setProduct({ ...product, kind: e.target.value as StoreProduct['kind'], trainingId: null, durationDays: e.target.value === 'SUBSCRIPTION' ? 30 : null })}><option value="TRAINING">خرید دائمی آموزش</option><option value="SUBSCRIPTION">اشتراک مطالعه</option></select></label>{product.kind === 'TRAINING' ? <label>آموزش<select value={product.trainingId || ''} required onChange={e => setProduct({ ...product, trainingId: e.target.value })}><option value="">انتخاب آموزش</option>{remote.data?.trainings.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label> : <label>مدت (روز)<input type="number" min={1} max={366} value={product.durationDays || 30} onChange={e => setProduct({ ...product, durationDays: Number(e.target.value) })} required/></label>}<label>قیمت (ریال)<input type="number" min={1} step={1} max={1000000000000} value={product.priceRial} onChange={e => setProduct({ ...product, priceRial: Number(e.target.value) })} required/><small>{toman(product.priceRial)}</small></label></div><label className="cent-checkbox"><input type="checkbox" checked={product.active} onChange={e => setProduct({ ...product, active: e.target.checked })}/> فروش این محصول فعال باشد</label><button className="button button-primary" disabled={busy}><Save size={16}/> ذخیره محصول</button>{message && <p role="status">{message}</p>}</form><AdminTable label="فهرست محصولات"><thead><tr><th>محصول</th><th>دسترسی</th><th>قیمت</th><th>وضعیت</th><th className="admin-action-cell">اقدامات</th></tr></thead><tbody>{remote.data?.products.filter(p => ['TRAINING', 'SUBSCRIPTION'].includes(p.kind)).map(p => <tr key={p.id}><td>{p.title}</td><td>{p.kind === 'TRAINING' ? 'دائمی' : `${p.durationDays} روز`}</td><td>{toman(p.priceRial)}</td><td>{p.active ? 'فعال' : 'غیرفعال'}</td><td className="admin-action-cell"><div className="admin-row-actions"><AdminIconButton action="edit" label={`ویرایش ${p.title}`} disabled={busy} onClick={() => { setProduct(p); window.scrollTo({ top: 0, behavior: 'smooth' }) }}/><AdminRecordActions label={p.title} path={`/admin/products/${p.id}`} afterChange={() => { if (product.id === p.id) setProduct({ id: crypto.randomUUID(), title: '', kind: 'SUBSCRIPTION', trainingId: null, priceRial: 100000, durationDays: 30, active: false }); remote.reload() }}/></div></td></tr>)}</tbody></AdminTable></>
}
