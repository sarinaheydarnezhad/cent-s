import { useCallback, useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ArrowUpLeft, ChevronDown, LogOut, Menu, ShieldCheck, X } from 'lucide-react'
import { Brand } from '../../components/Brand'
import { AppearanceControl } from '../../components/AppearanceControl'
import { useNavigationDisclosure } from '../../components/useNavigationDisclosure'
import { LoadState, useRemote } from '../../components/CentUI'
import { Notice } from '../../components/UI'
import { useAppState } from '../../state/AppState'
import { admin, adminPermission, roleLabel } from '../../services/admin'
import { adminNavigation, adminSection } from './adminNavigation'

export function AdminLayout() {
  const location = useLocation(), navigate = useNavigate()
  const { user, logout } = useAppState()
  const { open, trigger, panel, close, setOpen } = useNavigationDisclosure({ focusOnOpen: true })
  const loadAccess = useCallback(() => { void location.pathname; return admin.access() }, [location.pathname])
  const access = useRemote(loadAccess, { retainOnReload: true })
  const reloadAccess = access.reload
  useEffect(() => { const refresh = () => reloadAccess(); window.addEventListener('focus', refresh); return () => window.removeEventListener('focus', refresh) }, [reloadAccess])
  const [activeSection, heading] = adminSection(location.pathname)
  const allowed = access.data?.permissions.includes(adminPermission(location.pathname))
  const role = roleLabel(access.data?.role || user?.role || '')
  function signOut() {
    logout()
    navigate('/login', { replace: true })
  }

  return <div className="admin-app" dir="rtl">
    <a className="admin-skip" href="#admin-main">رفتن به محتوای مدیریت</a>
    <aside id="admin-navigation" ref={panel} className={`admin-sidebar${open ? ' is-open' : ''}`}>
      <div className="admin-brand"><Brand light/><button type="button" className="icon-button admin-mobile" aria-label="بستن منو" onClick={close}><X aria-hidden="true" size={21}/></button></div>
      <div className="admin-workspace"><ShieldCheck aria-hidden="true" size={21}/><span>مدیریت ایتاتست<small>{role}</small></span></div>
      <nav aria-label="ناوبری مدیریت">
        {adminNavigation.filter(([, , permission]) => access.data?.permissions.includes(permission)).map(([path, label, , Icon]) =>
          <NavLink key={path} to={path} end={path === '/admin'} className={activeSection === path ? 'active' : undefined} onClick={close}>
            <Icon aria-hidden="true" size={19}/>{label}
          </NavLink>)}
      </nav>
      <div className="admin-sidebar-footer">
        <Link to="/"><ArrowUpLeft aria-hidden="true" size={17}/>نمای عمومی سایت</Link>
        <button type="button" onClick={signOut}><LogOut aria-hidden="true" size={17}/>خروج از حساب</button>
      </div>
    </aside>
    <div className="admin-body">
      <header className="admin-header">
        <button type="button" ref={trigger} className="icon-button admin-mobile" aria-label="نمایش منو" aria-expanded={open} aria-controls="admin-navigation" onClick={() => setOpen(true)}><Menu aria-hidden="true" size={22}/></button>
        <div className="admin-breadcrumb">مدیریت <span aria-hidden="true">/</span> <strong>{heading}</strong></div>
        <div className="admin-account">
          <AppearanceControl/>
          <details>
            <summary aria-label="منوی حساب مدیر">
              <span className="admin-avatar" aria-hidden="true">{user?.name?.trim().slice(0, 1)}</span>
              <span className="admin-account-name">{user?.name}</span><ChevronDown aria-hidden="true" size={15}/>
            </summary>
            <div><p>{role}</p><button type="button" className="button button-secondary" onClick={signOut}>خروج از حساب</button></div>
          </details>
        </div>
      </header>
      <main id="admin-main" tabIndex={-1} className="admin-main">
        <LoadState {...access} busy={access.busy && !access.data} retry={access.reload}/>
        {access.data && (allowed ? <Outlet context={access.data}/> : <Notice tone="warning" live="assertive">مجوز مشاهده این بخش را ندارید. از منوی مدیریت بخش مجاز را انتخاب کنید.</Notice>)}
      </main>
    </div>
  </div>
}
