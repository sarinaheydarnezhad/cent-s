import { Atom, BookOpen, Brain, Calculator, Dna, FlaskConical } from 'lucide-react'

const icons = {
  math: Calculator,
  logic: Brain,
  biology: Dna,
  physics: Atom,
  chemistry: FlaskConical,
  reading: BookOpen,
}

export function CourseIcon({ code, className }: { code?: string | null; className?: string }) {
  const Icon = icons[(code ?? '') as keyof typeof icons] ?? BookOpen
  return <span className={className ? `course-icon ${className}` : 'course-icon'} data-course-icon={code} aria-hidden="true"><Icon/></span>
}
