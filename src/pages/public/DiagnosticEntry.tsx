import { useCallback, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAppState } from '../../state/AppState'
import { LoadState, useRemote } from '../../components/CentUI'
import { PublicLayout } from '../../components/PublicLayout'
import { CentExamPage } from '../PracticePages'
import { hasCompletedDiagnostic, journeyApi, journeyStorage, markDiagnosticCompleted } from '../../services/diagnostic-journey'
import { ApiError } from '../../services/cent'
import { DiagnosticJourney } from './DiagnosticJourney'

export function DiagnosticEntry() {
  const { user, loading, sessionError, retrySession } = useAppState()
  if (!user && (loading || sessionError)) return <LoadState busy={loading} error={sessionError} retry={retrySession}/>
  return <DiagnosticAdmission signedIn={!!user}/>
}

function DiagnosticAdmission({ signedIn }: { signedIn: boolean }) {
  // Admission stays fixed while signing in to claim an anonymous result.
  const [initiallySignedIn] = useState(signedIn)
  const fetcher = useCallback(async (): Promise<{ firstAttempt: boolean; resultId?: string }> => {
    if (!initiallySignedIn) return { firstAttempt: !hasCompletedDiagnostic() }
    const result = await journeyApi.eligibility()
    if (!result.firstAttempt) {
      markDiagnosticCompleted()
      // Signing in through the site header must also save a finished guest result.
      let token = ''
      try { token = sessionStorage.getItem(journeyStorage) ?? '' } catch { /* Optional storage. */ }
      if (token) {
        try {
          const pending = await journeyApi.resume(token)
          if (pending.submittedAt) {
            const claimed = await journeyApi.claim(token)
            try { sessionStorage.removeItem(journeyStorage) } catch { /* Claim is idempotent. */ }
            return { firstAttempt: false, resultId: claimed.attemptId }
          }
        } catch (e) {
          if (!(e instanceof ApiError) || e.status !== 404) throw e
          try { sessionStorage.removeItem(journeyStorage) } catch { /* Expired token. */ }
        }
      }
    }
    return result
  }, [initiallySignedIn])
  const eligibility = useRemote(fetcher)
  if (!eligibility.data) return <LoadState {...eligibility} retry={eligibility.reload}/>
  if (eligibility.data.resultId) return <Navigate to={'/student/results/' + eligibility.data.resultId} replace/>
  if (!eligibility.data.firstAttempt) return <div className="student-space student-exam-workspace"><CentExamPage/></div>
  return <Routes><Route element={<PublicLayout/>}><Route path="*" element={<DiagnosticJourney/>}/></Route></Routes>
}
