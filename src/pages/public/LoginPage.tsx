import { useCallback, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChartNoAxesColumnIncreasing, Layers, Play, ShieldCheck, UserRoundPlus } from 'lucide-react'
import { isAdminRole } from '../../services/admin'
import { useAppState } from '../../state/AppState'
import type { AuthSession } from '../../services/cent'
import { safeReturnTo } from '../../services/auth-navigation'
import { SmsSignIn } from '../../components/SmsSignIn'
import { PasswordSignIn } from '../../components/PasswordSignIn'
import { Notice } from '../../components/UI'
import './login-page.css'

const authModes = {
  password: 'ورود به حساب',
  register: 'ساخت حساب کاربری',
  recovery: 'بازیابی رمز عبور',
} as const

export function LoginPage() {
  const [busy, setBusy] = useState(false)
  const [passwordReset, setPasswordReset] = useState(false)
  const submitting = useRef(false)
  const { authenticated } = useAppState()
  const navigate = useNavigate()
  const location = useLocation()
  const loginState = location.state as { from?: string; recovery?: boolean } | null
  const [mode, setMode] = useState<keyof typeof authModes>(loginState?.recovery ? 'recovery' : 'password')
  const next = safeReturnTo(loginState?.from)
  const success = useCallback((result: AuthSession) => {
    authenticated(result.user, result.token, result.expiresAt)
    navigate(next || (isAdminRole(result.user.role) ? '/admin' : '/student'), { replace: true })
  }, [authenticated, navigate, next])
  const begin = useCallback(() => {
    if (submitting.current) return false
    submitting.current = true; setBusy(true); return true
  }, [])
  const release = useCallback(() => { submitting.current = false; setBusy(false) }, [])
  function selectMode(option: keyof typeof authModes) {
    setPasswordReset(false)
    setMode(option)
  }
  return <div className="auth-page public-auth ita-login">
    <aside className="auth-visual"><div className="auth-visual-content">
      <h2>مسیر یادگیریت رو<br/><span>ادامه بده</span></h2>
      <p>درس‌ها، یادداشت‌ها و نتیجه آزمون‌هات توی حساب ایتاتستت می‌مونن.</p>
      <ul className="login-benefits">
        <li><span><Play aria-hidden="true"/></span>ادامه از آخرین وضعیت</li>
        <li><span><ChartNoAxesColumnIncreasing aria-hidden="true"/></span>دسترسی به برنامه و نتایج</li>
        <li><span><Layers aria-hidden="true"/></span>مسیر آمادگی شخصی‌سازی‌شده</li>
      </ul>
    </div>
      <img className="login-illustration" src={`${import.meta.env.BASE_URL}images/login-basilica-watercolor.png`} alt="" aria-hidden="true"/>
    </aside>
    <div className="auth-panel"><section className="auth-card" aria-labelledby="auth-title">
      <h1 id="auth-title">{authModes[mode]}</h1>
      <p className="public-auth-description">{{
        password: 'با شماره موبایل و رمز عبورت وارد شو.',
        register: 'شماره موبایلت رو تأیید کن و برای حسابت رمز عبور بساز.',
        recovery: 'برای ساخت رمز جدید، شماره موبایل تأییدشده حسابت رو وارد کن.',
      }[mode]}</p>
      {passwordReset && <Notice tone="success" live="polite">رمز عبورت ذخیره شد. با رمز جدید وارد شو.</Notice>}
      {mode === 'password' ? <PasswordSignIn disabled={busy} begin={begin} release={release} success={success}/> :
        <SmsSignIn key={mode} mode={mode} disabled={busy} begin={begin} release={release} success={success} fieldIcons
          onPasswordReset={mode === 'recovery' ? () => { setPasswordReset(true); setMode('password') } : undefined}/>}
      {mode === 'password' ? <>
        <button className="button button-ghost auth-recovery-link public-motion-static" type="button" disabled={busy} onClick={() => selectMode('recovery')}>رمز عبورت رو فراموش کردی؟</button>
        <hr className="login-section-divider"/>
        <div className="auth-mode-footer">
          <span className="login-register-copy"><UserRoundPlus aria-hidden="true"/><span><strong>حساب نداری؟</strong><small>حسابت رو بساز و شروع کن.</small></span></span>
          <button className="button button-secondary" type="button" disabled={busy} onClick={() => selectMode('register')}>ثبت‌نام</button>
        </div>
      </> : <div className="auth-mode-footer">
        <button className="button button-ghost public-motion-static" type="button" disabled={busy} onClick={() => selectMode('password')}>بازگشت به ورود</button>
      </div>}
      <p className="auth-security"><ShieldCheck aria-hidden="true"/><span>با ثبت‌نام در ایتاتست، <span className="login-policy-text">قوانین حریم خصوصی و شرایط استفاده</span> را می‌پذیرید.</span></p>
    </section></div>
  </div>
}
