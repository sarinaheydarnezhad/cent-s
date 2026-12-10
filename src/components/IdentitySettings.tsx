import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Check, ShieldCheck, Smartphone, UserRound, X } from 'lucide-react'
import { useAppState } from '../state/AppState'
import { ApiError, type AuthSession } from '../services/cent'
import { InputField } from './Fields'
import { SmsSignIn } from './SmsSignIn'
import { Button, Notice } from './UI'

export function IdentitySettings() {
  const { user, authenticated, updateName } = useAppState()
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [method, setMethod] = useState<'phone'>()
  const [linked, setLinked] = useState(false)
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const [nameStatus, setNameStatus] = useState<{ error: boolean; message: string }>()
  useEffect(() => {
    if (!nameStatus || nameStatus.error) return
    const timer = window.setTimeout(() => setNameStatus(undefined), 5000)
    return () => window.clearTimeout(timer)
  }, [nameStatus])
  const begin = useCallback(() => {
    if (lock.current) return false
    lock.current = true
    setBusy(true)
    return true
  }, [])
  const release = useCallback(() => { lock.current = false; setBusy(false) }, [])
  const success = useCallback((session: AuthSession) => {
    authenticated(session.user, session.token, session.expiresAt)
    setMethod(undefined)
    setLinked(true)
  }, [authenticated])
  if (!user) return null

  const { phone } = user
  const mobileDescription = phone === null ? 'شماره‌ای متصل نشده است.' : 'شماره موبایل در اطلاعات حساب نمایش داده نمی‌شود.'

  function toggleMethod(option: 'phone') {
    setLinked(false)
    setMethod(method === option ? undefined : option)
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim()
    if (!name) {
      setNameStatus({ error: true, message: 'نام خود را وارد کنید.' })
      return
    }
    if (!begin()) return
    setNameStatus(undefined)
    try {
      await updateName(name)
      setNameDraft(null)
      setNameStatus({ error: false, message: 'نامت ذخیره شد.' })
    } catch (error) {
      setNameStatus({ error: true, message: error instanceof ApiError ? error.message : 'ذخیره نام ممکن نشد. دوباره تلاش کنید.' })
    } finally {
      release()
    }
  }

  return <div className="account-settings">
    <div className="profile-save-toast" role="status" aria-live="polite" aria-atomic="true">
      {nameStatus && !nameStatus.error && <div className="profile-save-toast-content"><Check size={20} aria-hidden="true"/><span>{nameStatus.message}</span><button type="button" className="icon-button" aria-label="بستن پیام" onClick={() => setNameStatus(undefined)}><X size={18} aria-hidden="true"/></button></div>}
    </div>
    <section className="student-profile-panel account-settings-card" aria-labelledby="personal-details-title">
      <header className="student-profile-section-heading">
        <span className="student-profile-icon"><UserRound size={22} aria-hidden="true"/></span>
        <h2 id="personal-details-title">اطلاعات شخصی</h2>
      </header>
      <form className="cent-form" onSubmit={saveName}>
        <InputField label="نام و نام خانوادگی" name="name" value={nameDraft ?? user.name} onChange={event => setNameDraft(event.target.value)} autoComplete="name" maxLength={120} required disabled={busy}/>
        <Button type="submit" disabled={busy || !(nameDraft ?? user.name).trim() || (nameDraft ?? user.name).trim() === user.name}>ذخیره نام</Button>
        {nameStatus?.error && <Notice tone="error" live="assertive">{nameStatus.message}</Notice>}
      </form>
    </section>
    <section className="student-profile-panel account-settings-card" aria-labelledby="login-methods-title">
      <header className="student-profile-section-heading">
        <span className="student-profile-icon" data-color="clay"><ShieldCheck size={22} aria-hidden="true"/></span>
        <h2 id="login-methods-title">روش‌های ورود</h2>
      </header>
      {linked && <Notice tone="success" live="polite">روش ورود به حساب شما اضافه شد.</Notice>}
      <div className="account-method">
        <span className="account-method-icon"><Smartphone size={20} aria-hidden="true"/></span>
        <div>
          <h3>شماره موبایل</h3>
          {phone ? <bdi dir="ltr">{phone}</bdi> : <p>{mobileDescription}</p>}
        </div>
        {phone && <span className="account-method-status"><Check size={16} aria-hidden="true"/>متصل</span>}
        {phone === null &&
          <Button variant="secondary" disabled={busy} aria-expanded={method === 'phone'} onClick={() => toggleMethod('phone')}>{method === 'phone' ? 'بستن' : 'افزودن شماره'}</Button>}
      </div>
      {phone && user.hasPassword === false && <Link className="text-link" to="/login" state={{ recovery: true, from: '/student/profile' }}>تنظیم رمز عبور برای ورود با موبایل</Link>}
      {phone === null && method === 'phone' && <SmsSignIn mode="link" disabled={busy} begin={begin} release={release} success={success}/>}
    </section>
  </div>
}
