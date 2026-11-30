import { isAdminRole } from '../services/admin'
import { Menu, ShoppingBasket, UserRound, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Brand } from './Brand'
import { AppearanceControl } from './AppearanceControl'
import { useAppState } from '../state/AppState'
import { useNavigationDisclosure } from './useNavigationDisclosure'
import { numberFa } from '../services/commerce'
import { cartHash, useCourseCart, type CartFeedback } from '../state/courseCart'
import { CourseCartDialog } from './CourseCartDialog'
import { IconButton, Notice } from './UI'

export function PublicLayout() {
  const { open, setOpen, trigger, panel } = useNavigationDisclosure({ focusOnOpen: true })
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAppState()
  const cart = useCourseCart()
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'warning' } | null>(null)
  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(null), 4500)
    return () => window.clearTimeout(timeout)
  }, [toast])
  const notify: CartFeedback = (text, tone) => setToast({ text, tone })
  const accountLabel = user ? 'ورود به پنل' : 'ورود / ثبت‌نام'
  const accountPath = user ? (isAdminRole(user.role) ? '/admin' : '/student') : '/login'
  const cartLabel = `سبد خرید (${numberFa(cart.length)})`
  const cartOpen = cart.length > 0 && location.hash === cartHash
  const courseDetail = location.pathname.startsWith('/courses/')
  const coursePage = location.pathname === '/exam' || courseDetail || location.pathname === '/package'

  function toggleCart(show: boolean) {
    navigate({ pathname: location.pathname, search: location.search, hash: show ? cartHash : '' },
      { replace: true, state: location.state, preventScrollReset: true })
  }

  return <div className={coursePage ? 'site-shell site-shell-courses' : 'site-shell'}>
    <a className="public-skip-link" href="#public-main">رفتن به محتوای صفحه</a>
    <header className="public-header">
      <div className="container header-inner">
        <Brand />
        <nav ref={panel} id="public-navigation" aria-label="ناوبری اصلی" className={open ? 'public-nav open' : 'public-nav'} onClick={() => setOpen(false)}>
          <NavLink to="/" end>خانه</NavLink>
          <NavLink to="/exam" className={courseDetail ? 'active' : undefined}>آشنایی با آزمون</NavLink>
          <NavLink to="/diagnostic/intro">تعیین سطح</NavLink>
          <NavLink to="/package">آموزش‌ها و اشتراک</NavLink>
        </nav>
        <div className="public-header-actions">
          <Link className="button button-secondary button-small public-account-link" to={accountPath} aria-label={accountLabel}>
            <UserRound size={19} aria-hidden="true"/><span>{accountLabel}</span>
          </Link>
          {cart.length > 0 && <IconButton className="public-cart-button" size="small" variant="secondary"
            label={cartLabel} aria-haspopup="dialog" onClick={() => toggleCart(true)}>
            <ShoppingBasket size={21} aria-hidden="true"/>
            <span className="public-cart-count" aria-hidden="true">{numberFa(cart.length)}</span>
          </IconButton>}
          <AppearanceControl />
          <button ref={trigger} type="button" className="icon-button mobile-only" onClick={() => setOpen(!open)} aria-label={open ? 'بستن منو' : 'نمایش منو'} aria-expanded={open} aria-controls="public-navigation">{open ? <X aria-hidden="true"/> : <Menu aria-hidden="true"/>}</button>
        </div>
      </div>
      <div className="public-cart-toast" role="status" aria-live="polite" aria-atomic="true">
        {toast && <Notice tone={toast.tone}>{toast.text}</Notice>}
      </div>
    </header>
    <main id="public-main" tabIndex={-1} className="public-route" key={location.pathname}><Outlet context={notify}/></main>
    {cartOpen && <CourseCartDialog cart={cart} onClose={() => toggleCart(false)}/>}
    <footer className="footer">
      <div className="container footer-grid">
        <div className="public-footer-brand"><Brand light /><p>همراه تو برای شناخت مباحث، مطالعه و تمرین؛ یک قدم روشن‌تر در مسیر آمادگی آزمون.</p></div>
        <nav aria-label="دسترسی‌های پایین صفحه"><h2>مسیر آمادگی</h2><Link to="/exam">راهنمای آزمون</Link><Link to="/diagnostic/intro">ارزیابی سطح</Link><Link to="/package">آموزش‌ها و اشتراک</Link></nav>
        <div className="public-footer-about"><h2>شفاف و روشن</h2><p>مسیر فعلی ایتاتست برای <bdi lang="en">CEnT-S</bdi> در دسترسه. اطلاعات رسمی آزمون رو از منبع برگزارکننده بررسی کن.</p><Link to={user ? (isAdminRole(user.role) ? '/admin' : '/student') : '/login'}>{user ? 'ورود به پنل' : 'ورود به حساب / ثبت‌نام'}</Link></div>
      </div>
      <div className="container public-footer-bottom"><span lang="en" dir="ltr">Itatest</span><span>سردرگم نمون، هدفمند بخون.</span></div>
    </footer>
  </div>
}
