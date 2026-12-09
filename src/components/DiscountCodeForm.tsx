import { useId, useRef, useState, type FormEvent } from 'react'
import { Button, Notice } from './UI'
import { usePaymentCooldown } from '../services/usePaymentCooldown'

export function DiscountCodeForm({ appliedCode, disabled, apply, remove }: {
  appliedCode?: string
  disabled?: boolean
  apply: (code: string) => Promise<void>
  remove: () => void
}) {
  const fieldId = useId()
  const submitting = useRef(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { waiting, respectRetryAfter } = usePaymentCooldown()

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!code.trim() || disabled || waiting || submitting.current) return
    submitting.current = true
    setBusy(true); setError('')
    try { await apply(code.trim()) }
    catch (cause) {
      respectRetryAfter(cause)
      setError(cause instanceof Error ? cause.message : 'بررسی کد تخفیف ممکن نشد.')
    } finally { submitting.current = false; setBusy(false) }
  }

  if (appliedCode) return <div className="discount-code-actions">
    <span role="status">کد اعمال شد <bdi dir="ltr">{appliedCode}</bdi></span>
    <Button variant="secondary" size="small" disabled={disabled} onClick={remove}>حذف کد</Button>
  </div>
  return <form className="cent-form discount-code-form" onSubmit={submit}>
    <label htmlFor={fieldId}>کد تخفیف</label>
    <div className="discount-code-actions">
      <input id={fieldId} dir="ltr" autoComplete="off" autoCapitalize="characters" spellCheck={false}
        maxLength={64} disabled={disabled || busy || waiting} value={code} onChange={event => {
          setCode(event.target.value)
          setError('')
        }}/>
      <Button type="submit" variant="secondary" loading={busy} disabled={disabled || waiting || !code.trim()}>اعمال کد</Button>
    </div>
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
  </form>
}
