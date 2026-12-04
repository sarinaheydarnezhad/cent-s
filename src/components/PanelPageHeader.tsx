import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export function PanelPageHeader({ title, description, icon: Icon, action, eyebrow, artwork, tone, className = '' }: {
  title: string
  description?: ReactNode
  icon?: LucideIcon
  action?: ReactNode
  eyebrow?: ReactNode
  artwork?: boolean | string
  tone?: 'leaf' | 'ochre'
  className?: string
}) {
  return <header className={`panel-page-heading ${className}`} data-tone={tone}>
    {artwork && <img className="panel-heading-art" src={import.meta.env.BASE_URL + (typeof artwork === 'string' ? artwork : 'images/admin-colosseum.webp')} width={1080} height={360} alt=""/>}
    <div className="panel-heading-copy">
      {Icon && <span className="panel-heading-icon"><Icon aria-hidden="true"/></span>}
      <div className="panel-heading-text">
        {eyebrow && <div className="panel-heading-eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
    </div>
    {action && <div className="panel-heading-actions">{action}</div>}
  </header>
}
