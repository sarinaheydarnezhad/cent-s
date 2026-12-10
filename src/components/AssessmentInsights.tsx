import type { Curriculum, ExamOutcome } from '../services/cent'
import { assessmentText } from '../services/assessment-presentation'
import { getStrengthsAndWeaknesses } from '../services/scoring'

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
  const groups = [
    { title: 'نقاط قوت', items: strengths.length ? strengths : [...labels(scored.strengths), ...subjectLabels(true)] },
    { title: 'نقاط نیازمند تقویت', items: weaknesses.length ? weaknesses : [...labels(scored.weaknesses), ...subjectLabels(false)] },
  ]
  return <div className="analysis-insights">{groups.map(group => <section className="card assessment-panel" key={group.title}>
    <h2>{group.title}</h2>
    {group.items.length ? <ul>{group.items.map(text => <li key={text} dir="auto">{text}</li>)}</ul> : <p className="assessment-muted">در این آزمون، موردی گزارش نشده.</p>}
  </section>)}</div>
}
