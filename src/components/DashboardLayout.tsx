import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { BarChart3, BookOpen, BrainCircuit, ChevronDown, ChevronLeft, CircleUserRound, ClipboardCheck, Gauge, Layers3, LayoutDashboard, LogOut, Menu, NotebookPen, Package, Users, WalletCards, X } from 'lucide-react'
import { useId } from 'react'
import { Brand } from './Brand'
import { AppearanceControl } from './AppearanceControl'
import { useAppState } from '../state/AppState'
import { useNavigationDisclosure } from './useNavigationDisclosure'

const studentItems = [
  ['/student', 'داشبورد', LayoutDashboard],
  ['/student/preparation', 'آمادگی من', BookOpen],
  ['/student/content', 'کتابخانه من', Layers3],
  ['/student/notes', 'یادداشت‌های من', NotebookPen],
  ['/student/simulators', 'آزمون‌های شبیه‌ساز', ClipboardCheck],
  ['/student/results', 'نتایج من', BarChart3],
  ['/student/analysis', 'تحلیل شخصی', BrainCircuit],
  ['/student/profile', 'پروفایل', CircleUserRound],
] as const

const adminItems = [
  ['/admin', 'داشبورد', Gauge], ['/admin/users', 'کاربران', Users], ['/admin/diagnostics', 'تعیین سطح و سؤال‌ها', ClipboardCheck],
  ['/admin/simulators', 'آزمون‌های شبیه‌ساز', Layers3], ['/admin/packages', 'پکیج‌ها', Package],
  ['/admin/content', 'آموزش‌ها و PDF', BookOpen],
  ['/admin/finance', 'زرین‌پال و مالی', WalletCards],
] as const

function StudentAccountMenu({ name, signOut }: { name: string; signOut: () => void }) {
  const { open, setOpen, trigger, panel } = useNavigationDisclosure()
  const menuId = useId()
  return <div className="student-account">
    <button ref={trigger} type="button" className="student-account-access"
      aria-label={name ? 'منوی حساب کاربری ' + name : 'منوی حساب کاربری'}
      aria-expanded={open} aria-controls={menuId} onClick={() => setOpen(!open)}>
      <span className="avatar" aria-hidden="true">{name.slice(0, 1)}</span>
      <span className="student-account-name">{name}</span>
      <ChevronDown size={16} aria-hidden="true"/>
    </button>
    <nav ref={panel} id={menuId} className="student-account-menu" aria-label="حساب کاربری" hidden={!open}>
      <Link to="/student/profile" onClick={() => setOpen(false)}><CircleUserRound size={18} aria-hidden="true"/>حساب کاربری من</Link>
      <button type="button" onClick={signOut}><LogOut size={18} aria-hidden="true"/>خروج از حساب</button>
    </nav>
  </div>
}

export function DashboardLayout({ mode }: { mode: 'student' | 'admin' }) {
  const { open, setOpen, trigger, panel, close } = useNavigationDisclosure({ focusOnOpen: true })
  const { user, logout } = useAppState()
  const navigate = useNavigate()
  const location = useLocation()
  const items = mode === 'admin' ? adminItems : studentItems
  const isMockExam = location.pathname.startsWith('/student/mock-exams')
  const isPractice = location.pathname === '/student/practice'
  const active = studentItems.find(([path]) => path === location.pathname || (path !== '/student' && location.pathname.startsWith(`${path}/`)))
  const heading = isMockExam ? 'آزمون‌های من' : isPractice ? 'تمرین' : active?.[1] || 'فضای یادگیری'
  const HeadingIcon = isMockExam ? ClipboardCheck : isPractice ? BookOpen : active?.[2] || LayoutDashboard
  function signOut() {
    logout()
    navigate('/login', { replace: true })
  }
  return <div className={`dashboard-shell ${mode}${mode === 'student' ? ' student-space' : ''}`}>
    {mode === 'student' && <a className="student-skip-link" href="#student-main">رفتن به محتوای صفحه</a>}
    <aside ref={panel} id="dashboard-navigation" className={open ? 'sidebar open' : 'sidebar'}>
      <div className="sidebar-head"><Brand light={mode === 'admin'} /><button type="button" aria-label="بستن منو" className="icon-button mobile-only" onClick={close}><X aria-hidden="true"/></button></div>
      <div className="demo-badge">فضای یادگیری ایتاتست</div>
      <nav className="side-nav" aria-label={mode === 'admin' ? 'ناوبری مدیریت' : 'ناوبری یادگیری'}>
        {items.map(([path, label, Icon], index) => <NavLink key={path} to={path} end={path === `/${mode}`}
          className={({ isActive }) => [
            (isActive || mode === 'student' && (isMockExam && path === '/student/simulators' || isPractice && path === '/student/preparation')) && 'active',
            mode === 'student' && (index === 4 || index === 7) && 'student-nav-divider',
          ].filter(Boolean).join(' ')}
          onClick={() => { if (open) close() }}><Icon size={19} aria-hidden="true"/><span>{label}</span>{mode === 'admin' && <ChevronLeft className="side-arrow" size={15} aria-hidden="true"/>}</NavLink>)}
      </nav>
      <button type="button" className="logout-button" onClick={signOut}><LogOut size={18} aria-hidden="true"/> خروج از حساب</button>
    </aside>
    {mode === 'student' && open && <div className="student-nav-scrim" aria-hidden="true"/>}
    <div className="dashboard-main">
      <header className="dashboard-topbar">
        <button ref={trigger} type="button" aria-label="نمایش منو" aria-expanded={open} aria-controls="dashboard-navigation" className="icon-button mobile-only" onClick={() => setOpen(true)}><Menu aria-hidden="true"/></button>
        {mode === 'student' ? <div className="student-current-page"><HeadingIcon size={18} aria-hidden="true"/><strong>{heading}</strong></div> : <div><strong>پنل مدیریت ایتاتست</strong><small>آموزش، محتوا و خریدهای ایتاتست</small></div>}
        {mode === 'admin' && <AppearanceControl />}
        {mode === 'student' ? <StudentAccountMenu name={user?.name ?? ''} signOut={signOut}/> : <div className="avatar">{user?.name?.slice(0, 1)}</div>}
      </header>
      <main id={mode === 'student' ? 'student-main' : undefined} tabIndex={mode === 'student' ? -1 : undefined} className="dashboard-content"><Outlet /></main>
    </div>
  </div>
}
