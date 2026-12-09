import { useState, type FormEvent } from 'react'
import { LoadState, useRemote } from '../../components/CentUI'
import { Button, Notice } from '../../components/UI'
import { centRequest } from '../../services/cent'
import { numberFa } from '../../services/commerce'
import { toman } from '../../services/subjects'
import { AdminPageHeader, AdminTable } from './AdminUI'

interface Discount {
  id: string
  code: string
  value: number
  percentage: boolean
  userLimit: number | null
  used: number
  expiresAt: string | null
}

const endpoint = '/admin/discounts'
const loadDiscounts = () => centRequest<Discount[]>(endpoint)
const formatExpiry = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })

export function AdminDiscountsPage() {
  const remote = useRemote(loadDiscounts)
  const [percentage, setPercentage] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [created, setCreated] = useState('')
  const [deactivated, setDeactivated] = useState(false)

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const limit = data.get('userLimit')
    const expiry = data.get('expiresAt')
    const value = Number(data.get('value'))
    setBusy('create')
    setError(''); setCreated(''); setDeactivated(false)
    try {
      const { code } = await centRequest<{ code: string }>(endpoint, { method: 'POST', body: JSON.stringify({
        percentage, value: percentage ? value : Math.round(value * 10),
        userLimit: limit ? Number(limit) : null,
        expiresAt: expiry ? new Date(String(expiry)).toISOString() : null,
      }) })
      setCreated(code)
      form.reset()
      setPercentage(false)
      remote.reload()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'کد تخفیف ساخته نشد.')
    } finally { setBusy(null) }
  }

  async function deactivate(id: string) {
    if (busy) return
    setBusy(id)
    setError(''); setCreated(''); setDeactivated(false)
    try {
      await centRequest(`${endpoint}/${id}/deactivate`, { method: 'POST' })
      setDeactivated(true)
      remote.reload()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'کد تخفیف غیرفعال نشد.')
    } finally { setBusy(null) }
  }

  return <>
    <AdminPageHeader title="کدهای تخفیف"/>
    <section className="admin-panel">
      <h2>ساخت کد تخفیف</h2>
      <form className="cent-form admin-discount-form" onSubmit={create}>
        <fieldset className="form-grid" disabled={busy !== null}>
          <label>نوع تخفیف
            <select value={percentage ? 'percentage' : 'fixed'} onChange={event => setPercentage(event.target.value === 'percentage')}>
              <option value="fixed">مبلغ ثابت</option>
              <option value="percentage">درصدی</option>
            </select>
          </label>
          <label>{percentage ? 'درصد تخفیف' : 'مبلغ تخفیف (تومان)'}
            <input key={String(percentage)} name="value" type="number" required min={percentage ? 1 : 0.1}
              max={percentage ? 100 : 200_000_000} step={percentage ? 1 : 0.1}/>
          </label>
          <label>سقف تعداد کاربران
            <input name="userLimit" type="number" min={1} max={2_147_483_647} placeholder="نامحدود"/>
          </label>
          <label>پایان اعتبار (زمان محلی)
            <input name="expiresAt" type="datetime-local"/>
            <small>برای اعتبار بدون تاریخ پایان، این فیلد را خالی بگذارید.</small>
          </label>
        </fieldset>
        <div><Button type="submit" loading={busy === 'create'} disabled={busy !== null}>ساخت کد</Button></div>
      </form>
      {created && <Notice tone="success" live="polite">کد ساخته شد <bdi dir="ltr">{created}</bdi></Notice>}
      {deactivated && <Notice tone="success" live="polite">کد تخفیف غیرفعال شد.</Notice>}
      {error && <Notice tone="error" live="assertive">{error}</Notice>}
    </section>
    <section className="admin-panel">
      <div className="cent-section-head"><h2>کدهای معتبر</h2>
        <Button size="small" variant="secondary" disabled={busy !== null || remote.busy} onClick={remote.reload}>به‌روزرسانی</Button>
      </div>
      <LoadState {...remote} retry={remote.reload}/>
      {remote.data?.length ? <AdminTable label="کدهای معتبر">
        <thead><tr><th>کد</th><th>تخفیف</th><th>تعداد کاربران</th><th>پایان اعتبار</th><th>اقدامات</th></tr></thead>
        <tbody>{remote.data.map(discount => <tr key={discount.id}>
          <td><bdi dir="ltr">{discount.code}</bdi></td>
          <td>{discount.percentage ? `${numberFa(discount.value)}٪` : toman(discount.value)}</td>
          <td>{numberFa(discount.used)} از {discount.userLimit === null ? 'نامحدود' : numberFa(discount.userLimit)}</td>
          <td>{discount.expiresAt ? formatExpiry.format(new Date(discount.expiresAt)) : 'بدون تاریخ پایان'}</td>
          <td><Button variant="secondary" disabled={busy !== null || remote.busy}
            aria-label={`غیرفعال کردن ${discount.code}`} onClick={() => void deactivate(discount.id)}>غیرفعال کردن</Button></td>
        </tr>)}</tbody>
      </AdminTable> : remote.data && <p>کد تخفیف معتبری وجود ندارد.</p>}
    </section>
  </>
}
