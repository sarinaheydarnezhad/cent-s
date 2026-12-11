import { ProtectedQuestions } from './ProtectedQuestions'
import { QuestionFigure } from './QuestionFigure'
import type { ExamOutcome } from '../services/cent'
import { Badge, Notice } from './UI'

export function QuestionReviewBody({ outcome, question: q }: { outcome: ExamOutcome; question: ExamOutcome['review'][number] }) {
  const selected = outcome.result.answers[q.id]
  const passage = q.passageId ? outcome.passages?.find(p => p.id === q.passageId) : null
  return q.passageId && !passage ? <Notice tone="error">متن مرتبط با سؤال دریافت نشده است؛ گزارش را دوباره دریافت کنید.</Notice> : <ProtectedQuestions attemptId={outcome.result.attemptId}>
    <div lang={outcome.contentContract === 'passage-v1' || q.passageId ? 'en' : undefined} dir={outcome.contentContract === 'passage-v1' || q.passageId ? 'ltr' : 'auto'}>{passage && <blockquote lang="en" dir="ltr">{passage.text}</blockquote>}{q.text && <h3>{q.text}</h3>}<QuestionFigure imageFile={q.imageFile} figureSvg={q.figureSvg}/>{q.options && <ol type="A">{q.options.map((o, index) => <li key={index} data-answer-correct={index === q.correctAnswer || undefined} data-answer-selected={index === selected || undefined}>{o} {index === q.correctAnswer ? '✓' : ''}{index === selected ? ' ←' : ''}</li>)}</ol>}<p>{q.explanation}</p></div>
    <p>پاسخ تو: {selected == null ? 'بدون پاسخ' : selected + 1} · گزینه صحیح: {q.correctAnswer + 1}</p>
  </ProtectedQuestions>
}

export function PracticeReview({ outcome }: { outcome: ExamOutcome }) {
  return <>{outcome.review.map((q, i) => {
    const selected = outcome.result.answers[q.id]
    return <details className="cent-answer-review assessment-review" key={q.id}><summary><span>سؤال {i + 1}</span><Badge tone={selected == null ? 'neutral' : selected === q.correctAnswer ? 'success' : 'error'}>{selected == null ? 'بدون پاسخ' : selected === q.correctAnswer ? 'صحیح' : 'نادرست'}</Badge></summary>
      <QuestionReviewBody outcome={outcome} question={q}/>
    </details>
  })}</>
}
