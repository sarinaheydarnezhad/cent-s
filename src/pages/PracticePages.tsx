import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { cent, type ExamAttempt } from '../services/cent'
import { useAppState } from '../state/AppState'
import { LoadState, useRemote } from '../components/CentUI'
import type { AnswerMap } from '../types'
import { studyReturnPath } from '../services/study-return'
import { ExamExperience } from '../components/ExamExperience'
import { ReviewedAssessmentPicker } from '../components/ReviewedAssessmentPicker'
import { mockExams } from '../services/mock-exams'
export { CentResultPage } from './AssessmentResults'
export { PersonalResults as CentResultsPage } from './PersonalResults'

export { StudentDashboard as CentDashboard } from './StudentDashboard'

export function CentExamPage({ kind = 'diagnostic' }: { kind?: 'diagnostic' | 'simulator' | 'practice' }) {
  const { user, loading, setDiagnostic } = useAppState()
  const [params, setParams] = useSearchParams()
  const isDiagnostic = kind === 'diagnostic'
  const assessment = kind === 'practice' ? params.get('assessment') : null
  const chapterId = kind === 'practice' ? params.get('chapter') : null
  const returnToStudy = studyReturnPath(params.get('returnTo'))
  const catalog = useRemote(cent.curriculum)
  const userId = user?.id
  const loadPlacement = useCallback(() => isDiagnostic && userId ? cent.placementExam() : Promise.resolve({ exam: null }), [isDiagnostic, userId])
  const placement = useRemote(loadPlacement)
  const [courses, setCourses] = useState(() => {
    const selected = isDiagnostic ? params.getAll('course') : [params.get('course') || '']
    return [...new Set(selected.filter(Boolean))].sort()
  })
  // Keep the storage key for a previously started attempt reached through an old topic link.
  const [topic, setTopic] = useState(params.get('topic') || '')
  const storageKey = `cent:exam:${user?.id}:${kind}:${courses.join(',')}:${topic}${assessment ? ':' + assessment : ''}${chapterId ? ':chapter:' + chapterId : ''}`
  const [attempt, setAttempt] = useState<ExamAttempt | null>(null)
  const [answers, setAnswers] = useState<AnswerMap>({})
  const [index, setIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [remaining, setRemaining] = useState(3600)
  const activePlacement = placement.data?.exam
  const selectedCourses = isDiagnostic ? courses.filter(code => activePlacement?.courses.some(c => c.code === code)) : courses
  const requestId = useRef(crypto.randomUUID())
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => { if (!active) return; try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null') as { attempt: ExamAttempt; answers: AnswerMap } | null
      if (saved && Date.parse(saved.attempt.expiresAt) > Date.now()) { setAttempt(saved.attempt); setAnswers(saved.answers) }
      else sessionStorage.removeItem(storageKey)
    } catch { try { sessionStorage.removeItem(storageKey) } catch { /* Storage is optional for legacy Practice. */ } }
    })
    return () => { active = false }
  }, [storageKey])
  useEffect(() => { if (attempt) sessionStorage.setItem(storageKey, JSON.stringify({ attempt, answers })) }, [attempt, answers, storageKey])
  useEffect(() => {
    if (!attempt) return
    const tick = () => setRemaining(Math.max(0, Math.floor((Date.parse(attempt.expiresAt) - Date.now()) / 1000)))
    tick(); const timer = window.setInterval(tick, 1000); return () => window.clearInterval(timer)
  }, [attempt])
  if (loading) return <LoadState busy error="" retry={() => {}}/>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }}/>
  function changeCourses(selected: string[]) {
    const ordered = [...selected].sort()
    requestId.current = crypto.randomUUID()
    setCourses(ordered)
    setTopic('')
    if (isDiagnostic) {
      const next = new URLSearchParams(params)
      next.delete('course')
      next.delete('topic')
      ordered.forEach(code => next.append('course', code))
      setParams(next, { replace: true })
    }
  }
  function changeTopic(selected: string) {
    requestId.current = crypto.randomUUID()
    setTopic(selected)
  }
  async function start() {
    if (busy || (isDiagnostic && !activePlacement?.canStart)) return
    setBusy(true); setError('')
    try {
      const attempt = activePlacement ? await cent.startExam(kind, activePlacement.requestId || requestId.current, selectedCourses, undefined, activePlacement.id)
        : assessment ? await cent.startReviewedAssessment(assessment, requestId.current)
        : await cent.startExam(kind, requestId.current, selectedCourses[0], topic || undefined, undefined, chapterId || undefined)
      setAttempt(attempt); setIndex(0); setAnswers({})
    }
    catch (e) { setError(e instanceof Error ? e.message : 'آزمون آماده نشد.') } finally { setBusy(false) }
  }
  async function purchase() {
    if (busy || !activePlacement?.canPurchase) return
    setBusy(true); setError('')
    try {
      const order = await mockExams.checkout(activePlacement.id)
      if (order.provider === 'NO_PAYMENT') navigate(`/checkout/success?order=${order.id}`)
      else window.location.assign(order.redirectUrl)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ورود به درگاه پرداخت ممکن نشد.')
      setBusy(false)
    }
  }
  async function submit() {
    if (!attempt) return
    setBusy(true); setError('')
    try {
      const outcome = await cent.submitExam(attempt.id, answers)
      setDiagnostic(outcome.result, outcome.analysis)
      sessionStorage.removeItem(storageKey)
      navigate(`/student/results/${attempt.id}${returnToStudy ? `?returnTo=${encodeURIComponent(returnToStudy)}` : ''}`)
    } catch (e) { setError(e instanceof Error ? e.message : 'ثبت نتیجه انجام نشد؛ پاسخ‌هایت حفظ شده‌اند.'); setBusy(false) }
  }
  return <>{kind === 'practice' && !attempt && !assessment && !chapterId && <ReviewedAssessmentPicker/>}<ExamExperience kind={kind} returnToStudy={returnToStudy} catalog={catalog}
    chapter={chapterId ? { id: chapterId, title: catalog.data?.chapters.find(c => c.id === chapterId)?.title || 'فصل انتخاب‌شده' } : undefined}
    placement={isDiagnostic ? { exam: activePlacement, busy: placement.busy, error: placement.error, reload: placement.reload, purchase } : undefined}
    courses={selectedCourses} setCourses={changeCourses} topic={topic} setTopic={changeTopic} attempt={attempt} answers={answers} setAnswers={setAnswers} index={index} setIndex={setIndex} busy={busy} error={error} remaining={remaining} start={start} submit={submit} restart={() => { sessionStorage.removeItem(storageKey); requestId.current = crypto.randomUUID(); setAttempt(null) }}/></>
}
