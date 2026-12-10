import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError, cent, type ExamAttempt } from '../services/cent'
import { useAppState } from '../state/AppState'
import { LoadState, useRemote } from '../components/CentUI'
import type { AnswerMap } from '../types'
import { studyReturnPath } from '../services/study-return'
import { ExamExperience } from '../components/ExamExperience'
import { ReviewedAssessmentPicker } from '../components/ReviewedAssessmentPicker'
import { useAttemptTimer } from '../services/useAttemptTimer'
import { chapterTitle } from '../services/practice-scope'
export { CentResultPage } from './AssessmentResults'
export { PersonalResults as CentResultsPage } from './PersonalResults'

export { StudentDashboard as CentDashboard } from './StudentDashboard'

type SavedAttempt = { id: string; expiresAt: string; answers: AnswerMap }

function forgetAttempt(key: string) {
  try { sessionStorage.removeItem(key) } catch { /* Storage is optional. */ }
}

function readSavedAttempt(key: string): SavedAttempt | null {
  try {
    // Rewrite older entries in this tab so they no longer contain question text or images.
    for (const entry of Object.keys(sessionStorage).filter(name => name.startsWith('cent:exam:'))) {
      try {
        const data = JSON.parse(sessionStorage.getItem(entry) || 'null') as (SavedAttempt & { attempt?: ExamAttempt }) | null
        if (!data) continue
        const { id, expiresAt } = data.attempt ?? data
        if (typeof id !== 'string' || typeof expiresAt !== 'string') {
          forgetAttempt(entry)
        } else if (data.attempt) {
          sessionStorage.setItem(entry, JSON.stringify({ id, expiresAt, answers: data.answers } satisfies SavedAttempt))
        }
      } catch { forgetAttempt(entry) }
    }
    return JSON.parse(sessionStorage.getItem(key) || 'null') as SavedAttempt | null
  } catch { return null }
}

export function CentExamPage({ kind = 'diagnostic' }: { kind?: 'diagnostic' | 'simulator' | 'practice' }) {
  const { user, loading, setDiagnostic } = useAppState()
  const [params, setParams] = useSearchParams()
  const isDiagnostic = kind === 'diagnostic'
  const assessment = kind === 'practice' ? params.get('assessment') : null
  const [selectedChapter, setChapter] = useState(kind === 'practice' ? params.get('chapter') || '' : '')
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
  const chapterId = selectedChapter || (kind === 'practice' ? catalog.data?.topics.find(t => t.id === topic && t.courseCode === courses[0])?.chapterId : undefined) || ''
  const selectedTopic = kind === 'practice' && ['biology', 'chemistry', 'reading'].includes(courses[0]) ? '' : topic
  const chapter = catalog.data?.chapters.find(c => c.id === chapterId)
  const storageKey = `cent:exam:${user?.id}:${kind}:${courses.join(',')}:${selectedTopic}${assessment ? ':' + assessment : ''}${chapterId ? ':chapter:' + chapterId : ''}`
  const [attempt, setAttempt] = useState<ExamAttempt | null>(null)
  const [answers, setAnswers] = useState<AnswerMap>({})
  const [index, setIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [restoredKey, setRestoredKey] = useState('')
  const timer = useAttemptTimer(restoredKey === storageKey ? attempt?.id : undefined)
  const remaining = timer?.seconds ?? (attempt ? Math.max(1, Math.ceil((Date.parse(attempt.expiresAt) - Date.now()) / 1000)) : 3600)
  const timingPaused = !!attempt && !timer?.running
  const [restoreFailure, setRestoreFailure] = useState<{ key: string; message: string } | null>(null)
  const [restoreRevision, setRestoreRevision] = useState(0)
  const activePlacement = placement.data?.exam
  const selectedCourses = isDiagnostic ? courses.filter(code => activePlacement?.courses.some(c => c.code === code)) : courses
  const requestId = useRef(crypto.randomUUID())
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => {
    const request = new AbortController()
    async function restore() {
      const saved = readSavedAttempt(storageKey)
      try {
        const issued = saved ? await cent.resumeExam(saved.id, request.signal) : null
        if (request.signal.aborted) return
        setAttempt(issued)
        setAnswers(issued ? saved?.answers ?? {} : {})
        setIndex(0)
        setRestoredKey(storageKey)
      } catch (e) {
        if (request.signal.aborted) return
        if (e instanceof ApiError && e.status === 404) {
          forgetAttempt(storageKey)
          setAttempt(null)
          setAnswers({})
          setIndex(0)
          setRestoredKey(storageKey)
        } else setRestoreFailure({ key: storageKey, message: e instanceof Error ? e.message : 'بازیابی آزمون انجام نشد.' })
      }
    }
    void Promise.resolve().then(() => { if (!request.signal.aborted && userId) return restore() })
    return () => request.abort()
  }, [storageKey, restoreRevision, userId])
  useEffect(() => {
    if (!attempt || restoredKey !== storageKey) return
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ id: attempt.id, expiresAt: attempt.expiresAt, answers } satisfies SavedAttempt))
    } catch { /* The active attempt remains usable without storage. */ }
  }, [attempt, answers, restoredKey, storageKey])
  if (loading) return <LoadState busy error="" retry={() => {}}/>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }}/>
  const restoreError = restoreFailure?.key === storageKey ? restoreFailure.message : ''
  if (restoredKey !== storageKey) return <LoadState busy={!restoreError} error={restoreError}
    retry={() => { setRestoreFailure(null); setRestoreRevision(value => value + 1) }}/>
  function changeCourses(selected: string[]) {
    const ordered = [...selected].sort()
    requestId.current = crypto.randomUUID()
    setCourses(ordered)
    setTopic('')
    setChapter('')
    setError('')
    if (isDiagnostic) {
      const next = new URLSearchParams(params)
      next.delete('course')
      next.delete('topic')
      ordered.forEach(code => next.append('course', code))
      setParams(next, { replace: true })
    }
  }
  function changeChapter(selected: string) {
    requestId.current = crypto.randomUUID()
    setChapter(selected)
    setTopic('')
    setError('')
  }
  function changeTopic(selected: string) {
    requestId.current = crypto.randomUUID()
    setTopic(selected)
  }
  async function start() {
    if (busy || (isDiagnostic && !activePlacement?.canStart)) return
    if (kind === 'practice' && !assessment && (!selectedCourses[0] || !catalog.data?.chapters.some(c => c.id === chapterId && c.courseCode === selectedCourses[0]))) return
    setBusy(true); setError('')
    try {
      const attempt = activePlacement ? await cent.startExam(kind, activePlacement.requestId || requestId.current, selectedCourses, undefined, activePlacement.id)
        : assessment ? await cent.startReviewedAssessment(assessment, requestId.current)
        : await cent.startExam(kind, requestId.current, selectedCourses[0], selectedTopic || undefined, undefined, chapterId || undefined)
      setAttempt(attempt); setIndex(0); setAnswers({})
    }
    catch (e) { setError(e instanceof Error ? e.message : 'آزمون آماده نشد.') } finally { setBusy(false) }
  }
  async function submit() {
    if (!attempt || timingPaused || remaining <= 0) return
    setBusy(true); setError('')
    try {
      const outcome = await cent.submitExam(attempt.id, answers)
      setDiagnostic(outcome.result, outcome.analysis)
      forgetAttempt(storageKey)
      navigate(`/student/results/${attempt.id}${returnToStudy ? `?returnTo=${encodeURIComponent(returnToStudy)}` : ''}`)
    } catch (e) { setError(e instanceof Error ? e.message : 'ثبت نتیجه انجام نشد؛ پاسخ‌هایت حفظ شده‌اند.'); setBusy(false) }
  }
  return <>{kind === 'practice' && !attempt && !assessment && !chapterId && <ReviewedAssessmentPicker/>}<ExamExperience kind={kind} returnToStudy={returnToStudy} catalog={catalog}
    chapter={chapterId ? { id: chapterId, title: chapter?.practiceOnly ? chapterTitle(chapter.title, chapter.sortOrder ?? 1) : chapter?.title || 'فصل انتخاب‌شده' } : undefined}
    placement={isDiagnostic ? { exam: activePlacement, busy: placement.busy, error: placement.error, reload: placement.reload } : undefined}
    setChapter={kind === 'practice' ? changeChapter : undefined} courses={selectedCourses} setCourses={changeCourses} topic={selectedTopic} setTopic={changeTopic} attempt={attempt} answers={answers} setAnswers={setAnswers} index={index} setIndex={setIndex} busy={busy} timingPaused={timingPaused} error={error} remaining={remaining} start={start} submit={submit} restart={() => { forgetAttempt(storageKey); requestId.current = crypto.randomUUID(); setAttempt(null) }}/></>
}
