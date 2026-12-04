import { useState, type ComponentProps, type FormEvent } from 'react'
import { Eye, EyeOff, LockKeyhole, Smartphone } from 'lucide-react'
import { ApiError, type AuthSession } from '../services/cent'
import { latinDigits, normalizeIranPhone, signInWithPassword } from '../services/sms-auth'
import { InputField } from './Fields'
import { Button, Notice } from './UI'

export function PasswordSignIn({ disabled, begin, release, success }: {
  disabled: boolean
  begin: () => boolean
  release: () => void
  success: (session: AuthSession) => void
}) {
  const [error, setError] = useState('')
  const [phoneError, setPhoneError] = useState('')
  const [phoneErrorKey, setPhoneErrorKey] = useState(0)
  function reportPhoneError(message: string) {
    setPhoneError(message)
    setPhoneErrorKey(value => value + 1)
  }
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const phone = normalizeIranPhone(String(data.get('phone') ?? ''))
    if (!phone) { reportPhoneError('شماره موبایلت رو درست وارد کن؛ مثلاً ۰۹۱۲۳۴۵۶۷۸۹.'); return }
    setPhoneError('')
    if (!begin()) return
    setSubmitting(true)
    setError('')
    try {
      success(await signInWithPassword(phone, String(data.get('password') ?? '')))
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'ارتباط برقرار نشد. دوباره تلاش کن.')
    } finally {
      setSubmitting(false)
      release()
    }
  }

  const normalizeDigits: ComponentProps<'input'>['onChange'] = event => {
    event.currentTarget.value = latinDigits(event.currentTarget.value)
    if (normalizeIranPhone(event.currentTarget.value)) setPhoneError('')
  }
  return <form className="cent-form" onSubmit={submit} aria-busy={submitting}>
    <div className="login-phone-field" aria-live="polite">
      <InputField label="شماره موبایل" name="phone" type="tel" inputMode="tel" dir="ltr" autoComplete="username" maxLength={14} required disabled={disabled} error={phoneError} errorKey={phoneErrorKey} onChange={normalizeDigits} icon={<Smartphone/>} iconPosition="left"
        onInvalid={event => { event.preventDefault(); reportPhoneError('شماره موبایلت رو وارد کن.'); event.currentTarget.focus() }}/>
    </div>
    <div className="login-password-field">
      <InputField label="رمز عبور" name="password" type={showPassword ? 'text' : 'password'} dir="ltr" autoComplete="current-password" maxLength={128} required disabled={disabled} icon={<LockKeyhole/>} iconPosition="left"/>
      <button className="login-password-toggle" type="button" disabled={disabled}
        aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'} aria-pressed={showPassword}
        onClick={() => setShowPassword(value => !value)}>
        {showPassword ? <EyeOff aria-hidden="true"/> : <Eye aria-hidden="true"/>}
      </button>
    </div>
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
    <Button type="submit" fullWidth disabled={disabled} loading={submitting} loadingLabel="در حال بررسی…">ورود با رمز عبور</Button>
  </form>
}
