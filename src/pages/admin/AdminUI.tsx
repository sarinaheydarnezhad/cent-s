import type { ReactNode } from 'react'
import { Eye, Pencil, Trash2, type LucideIcon } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { adminSection } from './adminNavigation'

export function AdminPageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  const { pathname } = useLocation()
  const [, , , Icon] = adminSection(pathname)
  return <header className="admin-page-heading">
    <img className="admin-heading-art" src={`${import.meta.env.BASE_URL}images/admin-colosseum.webp`} width={1080} height={360} alt=""/>
    <div className="admin-page-heading-copy">
      <span className="admin-page-icon"><Icon aria-hidden="true" size={29}/></span>
      <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    </div>
    {action && <div className="admin-heading-action">{action}</div>}
  </header>
}

export function AdminMetric({ label, value, icon }: { label: string; value: string | number; icon: ReactNode }) {
  return <div className="admin-metric"><span className="admin-metric-icon" aria-hidden="true">{icon}</span><div><strong>{value}</strong><span>{label}</span></div></div>
}

export function AdminTable({ label, variant, children, footer }: { label: string; variant?: 'users'; children: ReactNode; footer?: ReactNode }) {
  return <section className="admin-table-section" aria-label={label} data-variant={variant}>
    <div className="admin-table-scroll" role="region" aria-label={`جدول ${label}`} tabIndex={0}>
      <table>{children}</table>
    </div>
    {footer}
  </section>
}

const actionIcons = { view: Eye, edit: Pencil, delete: Trash2 }

export function AdminIconButton({ action, label, icon, onClick, disabled }: {
  action?: keyof typeof actionIcons; label: string; icon?: LucideIcon; onClick: () => void; disabled?: boolean
}) {
  const Icon = icon ?? actionIcons[action ?? 'view']
  return <button type="button" className={`admin-icon-button${action === 'delete' ? ' is-destructive' : ''}`} aria-label={label} title={label} onClick={onClick} disabled={disabled}>
    <Icon aria-hidden="true" size={17}/>
  </button>
}

export function AdminIconLink({ to, label, icon: Icon = Eye }: { to: string; label: string; icon?: LucideIcon }) {
  return <Link to={to} className="admin-icon-button" aria-label={label} title={label}><Icon aria-hidden="true" size={17}/></Link>
}
