import type { Curriculum, ExamOutcome } from '../services/cent'
import { assessmentText } from '../services/assessment-presentation'
import { getStrengthsAndWeaknesses } from '../services/scoring'
import { CheckCircle2, Focus } from 'lucide-react'

export function AssessmentInsights({ outcome, curriculum }: { outcome: ExamOutcome; curriculum: Curriculum | null }) {
  const scored = getStrengthsAndWeaknesses(outcome.result)
  const labels = (values: string[]) => [...new Set(values.map(value => assessmentText(value, curriculum)).filter((value): value is string => !!value))]
  const subjectLabels = (strong: boolean) => Object.entries(outcome.result.bySubject)
    .filter(([, value]) => value.total > 0 && (strong ? value.percentage >= 70 : value.percentage < 60))
    .map(([code, value]) => {
      const course = curriculum?.courses.find(course => course.code === code)
      return course ? `${course.title} · ${value.percentage}٪ پاسخ صحیح` : null
    }).filter((value): value is string => !!value)
  const strengths = labels(outcome.analysis.strengths)
  const weaknesses = labels(outcome.analysis.weaknesses)
  const strongTopics = strengths.length ? strengths : labels(scored.strengths)
  const weakTopics = weaknesses.length ? weaknesses : labels(scored.weaknesses)
  const groups = [
    { title: 'نقاط قوت', icon: CheckCircle2, items: strongTopics.length ? strongTopics : subjectLabels(true), empty: 'در این آزمون، نقطه قوت مشخصی ثبت نشده.' },
    { title: 'نقاط نیازمند تقویت', icon: Focus, items: weakTopics.length ? weakTopics : subjectLabels(false), empty: 'در این آزمون، موردی برای تقویت گزارش نشده.' },
  ]
  return <div className="analysis-insights">{groups.map(group => <section className="card assessment-panel" key={group.title}>
    <h2><group.icon aria-hidden="true"/>{group.title}</h2>
    {group.items.length ? <ul>{group.items.map(text => <li key={text} dir="auto">{text}</li>)}</ul> : <p className="assessment-muted">{group.empty}</p>}
  </section>)}</div>
}
