import { CourseIcon } from '../components/CourseIcon'
import { useCallback } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ChartNoAxesCombined, CheckCircle2, Clock3, CircleMinus } from 'lucide-react'
import { cent, dateFa, type ExamOutcome } from '../services/cent'
import { LoadState, useRemote } from '../components/CentUI'
import { Card, ProgressBar } from '../components/UI'
import { AssessmentDisclosure, AssessmentGuidance, AssessmentHero, AssessmentSkeleton, ResultRing, TopicLabel } from '../components/AssessmentUI'
import { studyReturnPath } from '../services/study-return'
import { AssessmentInsights } from '../components/AssessmentInsights'
import { PracticeReview } from '../components/PracticeReview'

export function CentResultPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const returnToStudy = studyReturnPath(params.get('returnTo'))
  const fetcher = useCallback<() => Promise<ExamOutcome>>(() => cent.outcome(id), [id])
  const remote = useRemote(fetcher)
  const curriculum = useRemote(cent.curriculum)
  const outcome = remote.data
  return <div className="assessment-page result-detail"><AssessmentHero icon={ChartNoAxesCombined} title="گزارش آزمون" description="نتیجه پاسخ‌هات در این آزمون؛ برای مرور و انتخاب قدم بعدی."><Link className="button button-secondary" to="/student/results">همه نتایج</Link></AssessmentHero>
    {remote.busy ? <AssessmentSkeleton label="در حال دریافت گزارش آزمون…"/> : <LoadState {...remote} retry={remote.reload}/>}
    <LoadState {...curriculum} busy={false} retry={curriculum.reload}/>
    {outcome && !remote.busy && !remote.error && <><Card className="assessment-result-summary"><ResultRing value={outcome.result.percentage}/><div><h2>درصد پاسخ‌های صحیح</h2><p>{outcome.result.correct} پاسخ صحیح از {outcome.result.total} سؤال</p><p className="assessment-muted">{dateFa(outcome.result.createdAt)} · این درصد، نتیجه همین آزمونه؛ درصد تسلط یا مطالعه نیست.</p><dl className="assessment-metrics"><div><dt><CheckCircle2 aria-hidden="true"/> صحیح</dt><dd>{outcome.result.correct}</dd></div><div><dt><CircleMinus aria-hidden="true"/> نادرست</dt><dd>{outcome.result.incorrect}</dd></div><div><dt><Clock3 aria-hidden="true"/> بدون پاسخ</dt><dd>{outcome.result.unanswered}</dd></div></dl></div></Card>
      <AssessmentGuidance analysis={outcome.analysis} curriculum={curriculum.data} result={outcome.result} href={returnToStudy || '/student/content'} action={returnToStudy ? 'بازگشت به مطالعه' : 'رفتن به مطالعه'}/>
      <AssessmentInsights outcome={outcome} curriculum={curriculum.data}/>
      <div className="assessment-detail-grid"><AssessmentDisclosure title="عملکرد درس‌ها و مباحث"><Link className="text-link" to="/student/preparation">دیدن پیشرفت درس‌ها و تمرین فصل‌ها</Link>
        {Object.entries(outcome.result.bySubject).filter(([,r]) => r.total > 0).map(([code, r]) => <div className="assessment-breakdown" key={code}><div className="assessment-value-label"><span className="assessment-subject-title"><CourseIcon className="assessment-subject-icon" code={code}/>{curriculum.data?.courses.find(c => c.code === code)?.title || 'درس آزمون'}</span><strong>{r.percentage}٪</strong></div><p>{r.correct} پاسخ صحیح از {r.total} سؤال</p><ProgressBar tone="action" label={curriculum.data?.courses.find(c => c.code === code)?.title || 'درس آزمون'} value={r.percentage}/></div>)}
        {Object.entries(outcome.result.byTopic).map(([topic, result]) => <div className="assessment-breakdown" key={topic}><div className="assessment-value-label"><b><TopicLabel value={topic} curriculum={curriculum.data}/></b><strong>{result.percentage}٪</strong></div><p>{result.correct} پاسخ صحیح از {result.total} سؤال</p><ProgressBar tone="action" label="درصد پاسخ صحیح در مبحث" value={result.percentage}/></div>)}
      </AssessmentDisclosure><AssessmentDisclosure title="مرور پاسخ‌ها"><p className="assessment-muted">هر سؤال رو باز کن تا پاسخ صحیح و توضیحش رو ببینی.</p><PracticeReview outcome={outcome}/></AssessmentDisclosure></div>
    </>}
  </div>
}
