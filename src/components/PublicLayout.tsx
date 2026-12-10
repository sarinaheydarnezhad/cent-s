import { isAdminRole } from '../services/admin'
import { Menu, ShoppingBasket, UserRound, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Brand } from './Brand'
import { useAppState } from '../state/AppState'
import { useNavigationDisclosure } from './useNavigationDisclosure'
import { numberFa } from '../services/commerce'
import { cartHash, useCourseCart, type CartFeedback } from '../state/courseCart'
import { CourseCartDialog } from './CourseCartDialog'
import { IconButton, Notice } from './UI'
import './public-motion.css'

export function PublicLayout() {
  const { open, setOpen, trigger, panel } = useNavigationDisclosure({ focusOnOpen: true })
  const location = useLocation()
  useLayoutEffect(() => {
    const previous = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    return () => { window.history.scrollRestoration = previous }
  }, [])
  useLayoutEffect(() => {
    // Reset before painting so the next page never flashes at the old page's bottom.
    // Hash-only cart/anchor changes and search filters keep their current position.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [location.pathname])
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

  function toggleCart(show: boolean) {
    navigate({ pathname: location.pathname, search: location.search, hash: show ? cartHash : '' },
      { replace: true, state: location.state, preventScrollReset: true })
  }

  return <div className="site-shell">
    <a className="public-skip-link" href="#public-main">رفتن به محتوای صفحه</a>
    <header className="public-header">
      <div className="container header-inner">
        <Brand />
        <nav ref={panel} id="public-navigation" aria-label="ناوبری اصلی" className={open ? 'public-nav open' : 'public-nav'} onClick={() => setOpen(false)}>
          <NavLink to="/" end>خانه</NavLink>
          <NavLink to="/exam" className={courseDetail ? 'active' : undefined}>آشنایی با آزمون</NavLink>
          <NavLink to="/diagnostic/intro">تعیین سطح</NavLink>
          <NavLink to="/package">آموزش‌ها</NavLink>
        </nav>
        <div className="public-header-actions">
          <Link className="button button-primary button-small public-account-link public-motion-static public-hover-feedback" to={accountPath} aria-label={accountLabel}>
            <UserRound size={19} aria-hidden="true"/><span>{accountLabel}</span>
          </Link>
          {cart.length > 0 && <IconButton className="public-cart-button public-motion-static public-hover-feedback" size="small" variant="secondary"
            label={cartLabel} aria-haspopup="dialog" onClick={() => toggleCart(true)}>
            <ShoppingBasket size={21} aria-hidden="true"/>
            <span className="public-cart-count" aria-hidden="true">{numberFa(cart.length)}</span>
          </IconButton>}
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
        <div className="public-footer-brand">
          <Brand light />
          <div dangerouslySetInnerHTML={{ __html: "<a referrerpolicy='origin' target='_blank' href='https://trustseal.enamad.ir/?id=8845965&Code=1M3UgispJORMwOBQYT2XdJQ5RNZyEhSQ'><img referrerpolicy='origin' src='https://trustseal.enamad.ir/logo.aspx?id=8845965&Code=1M3UgispJORMwOBQYT2XdJQ5RNZyEhSQ' alt='' style='cursor:pointer' code='1M3UgispJORMwOBQYT2XdJQ5RNZyEhSQ'></a>" }} />
        </div>
        <nav aria-label="دسترسی‌های پایین صفحه"><h2>مسیر آمادگی</h2><Link to="/exam">راهنمای آزمون</Link><Link to="/diagnostic/intro">ارزیابی سطح</Link><Link to="/package">آموزش‌ها</Link></nav>
        <div className="public-footer-about"><h2>ارتباط با ایتاتست</h2><p><a className="public-footer-telegram" href="https://t.me/itatestadmin" target="_blank" rel="noopener noreferrer" dir="ltr" aria-label="تلگرام @itatestadmin"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.94 4.12 18.7 19.4c-.24 1.08-.88 1.34-1.78.83l-4.94-3.64-2.38 2.3c-.26.26-.48.48-.98.48l.35-5.03 9.16-8.28c.4-.35-.09-.55-.61-.2L6.2 13l-4.88-1.53c-1.06-.33-1.08-1.06.22-1.57L20.63 2.54c.88-.33 1.65.2 1.31 1.58Z"/></svg><span>@itatestadmin</span></a></p><Link to={user ? (isAdminRole(user.role) ? '/admin' : '/student') : '/login'}>{user ? 'ورود به پنل' : 'ورود به حساب / ثبت‌نام'}</Link></div>
      </div>
      <div className="container public-footer-bottom"><span lang="en" dir="ltr">Itatest</span><span>سردرگم نمون، هدفمند بخون.</span></div>
    </footer>
  </div>
}
