import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { PanelPageHeader } from './PanelPageHeader'

// Keep each area recognizable while sharing the same Italian watercolor style.
const studentArtwork: Record<string, string> = {
  preparation: 'student-banner-florence.png',
  practice: 'student-banner-florence.png',
  content: 'admin-colosseum.webp',
  notes: 'student-banner-venice.png',
  simulators: 'student-banner-pantheon.png',
  'mock-exams': 'student-banner-pantheon.png',
  results: 'student-banner-milan.png',
  analysis: 'student-banner-castel.png',
  profile: 'login-basilica-watercolor.png',
}

export function StudentPageHeader({ title, description, icon, tone, children }: {
  title: string
  description?: ReactNode
  icon: LucideIcon
  tone?: 'leaf' | 'ochre'
  children?: ReactNode
}) {
  const { pathname } = useLocation()
  const area = pathname.split('/')[2] ?? ''
  const artwork = studentArtwork[area] ?? 'student-dashboard-pisa.png'
  return <PanelPageHeader className="student-page-header" title={title} description={description}
    icon={icon} tone={tone} action={children} artwork={`images/${artwork}`}/>
}
