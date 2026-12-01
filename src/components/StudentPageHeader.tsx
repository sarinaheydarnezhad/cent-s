import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { PanelPageHeader } from './PanelPageHeader'

export function StudentPageHeader({ title, description, icon, tone, children }: {
  title: string
  description?: ReactNode
  icon: LucideIcon
  tone?: 'leaf' | 'ochre'
  children?: ReactNode
}) {
  return <PanelPageHeader className="student-page-header" title={title} description={description}
    icon={icon} tone={tone} action={children}/>
}
