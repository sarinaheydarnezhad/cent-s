import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { BookX, Clock, MessageSquareCheck, MicOff, MonitorPlay, TimerReset, X } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import { LoadState, useRemote } from '../components/CentUI'
import { Button, Notice } from '../components/UI'
import { useAppState } from '../state/AppState'
import { ApiError, courseTitle, type CourseDirectory } from '../services/cent'
import { mockExams, mockStartIdentity, mockStorage, terminalMock } from '../services/mock-exams'

const translations = {
  en: {
    before: 'Before the test', guide: 'Read the instructions and try the controls before you begin.', demo: 'Launch Demo',
    during: 'During the test', resources: 'Put away outside resources and electronic devices.',
    quiet: 'Work quietly and independently.', timing: 'Each section is timed separately. Complete it before moving on.',
    after: 'After you submit, you can see your results. Paid attempts also include answer review.',
    start: 'Start the test', wait: 'Waiting time', attention: 'Attention',
    confidential: 'The contents of this Itatest exam are confidential.',
    noCopy: 'Do not copy, record, or share the exam questions.',
    agree: 'I understand and agree to the rules.', cancel: 'Cancel', close: 'Close dialog', confirm: 'Confirm', exit: 'Exit', next: 'Next',
    textSize: 'Larger question text', demoQuestion: 'Which number comes after 4?', demoFeedback: 'Correct. You can change your answer before submitting.',
    noAttempt: 'This demo does not start a timed attempt.', unavailable: 'This exam is unavailable or requires a valid entry.',
    startError: 'The test could not be started. Please try again.',
    question: 'Question', previous: 'Previous question', following: 'Next question', clear: 'Clear answer',
    sections: 'Sections', answers: 'Answer choices', remaining: 'Remaining section time', scroll: 'Scroll to view full content',
    completed: 'Closed', upcoming: 'Upcoming', current: 'In progress', answered: 'Saved', unmarked: 'Unanswered',
    submit: 'Submit', end: 'End section', submitTitle: 'Submit your test',
    submitCheck: 'I want to submit my test.', sectionCheck: 'I want to close this section.',
    forfeit: 'I will lose the remaining time in this section.', unanswered: 'Unanswered questions in this section',
    running: 'Time is still running', leave: 'Leave the workspace?', continues: 'Your test timer will keep running. Return to this site and sign in to resume.',
    offline: 'You are offline. The test clock continues to run.', refresh: 'Sync with server', retry: 'Retry saving',
    pending: 'A response is awaiting server confirmation.', waiting: 'Checking the server deadline…',
    results: 'Test results', correct: 'Correct', incorrect: 'Incorrect', score: 'Raw score', total: 'Total',
    timeExpired: 'Time expired. Your test ended automatically.',
    resultClose: 'This page will return to your exams when the timer runs out.', review: 'Answer review', back: 'Back to results',
    reviewLocked: 'Answer review is available for paid attempts.',
  },
  it: {
    before: 'Prima del test', guide: 'Leggi le istruzioni e prova i comandi prima di iniziare.', demo: 'Avvia la demo',
    during: 'Durante il test', resources: 'Metti da parte materiali esterni e dispositivi elettronici.',
    quiet: 'Lavora in silenzio e in autonomia.', timing: 'Ogni sezione ha un tempo separato. Completala prima di proseguire.',
    after: 'Dopo la consegna puoi vedere i risultati. I tentativi a pagamento includono anche la revisione delle risposte.',
    start: 'Inizia il test', wait: 'Tempo di attesa', attention: 'Attenzione',
    confidential: 'Il contenuto di questo test Itatest è riservato.',
    noCopy: 'Non copiare, registrare o condividere le domande del test.',
    agree: 'Ho letto e accetto le regole.', cancel: 'Annulla', close: 'Chiudi finestra', confirm: 'Conferma', exit: 'Esci', next: 'Avanti',
    textSize: 'Testo delle domande più grande', demoQuestion: 'Quale numero viene dopo il 4?', demoFeedback: 'Esatto. Puoi cambiare risposta prima della consegna.',
    noAttempt: 'La demo non avvia un tentativo a tempo.', unavailable: 'Questo test non è disponibile o richiede un accesso valido.',
    startError: 'Impossibile avviare il test. Riprova.',
    question: 'Domanda', previous: 'Domanda precedente', following: 'Domanda successiva', clear: 'Cancella risposta',
    sections: 'Sezioni', answers: 'Opzioni di risposta', remaining: 'Tempo residuo della sezione', scroll: 'Scorri per leggere tutto il contenuto',
    completed: 'Chiusa', upcoming: 'In attesa', current: 'In corso', answered: 'Salvata', unmarked: 'Senza risposta',
    submit: 'Consegna', end: 'Termina sezione', submitTitle: 'Consegna il test',
    submitCheck: 'Voglio consegnare il test.', sectionCheck: 'Voglio chiudere questa sezione.',
    forfeit: 'Perderò il tempo residuo di questa sezione.', unanswered: 'Domande senza risposta in questa sezione',
    running: 'Il tempo continua a scorrere', leave: 'Uscire dall’area del test?', continues: 'Il timer continuerà a scorrere. Torna al sito e accedi per riprendere il test.',
    offline: 'Connessione assente. Il tempo del test continua a scorrere.', refresh: 'Sincronizza con il server', retry: 'Riprova il salvataggio',
    pending: 'Una risposta è in attesa di conferma dal server.', waiting: 'Verifica della scadenza con il server…',
    results: 'Risultati del test', correct: 'Corrette', incorrect: 'Errate', score: 'Punteggio grezzo', total: 'Totale',
    timeExpired: 'Tempo scaduto. Il test è terminato automaticamente.',
    resultClose: 'Allo scadere del timer tornerai alla pagina dei tuoi test.', review: 'Rivedi le risposte', back: 'Torna ai risultati',
    reviewLocked: 'La revisione delle risposte è disponibile per i tentativi a pagamento.',
  },
}

export type ExamLanguage = keyof typeof translations
export type ExamText = typeof translations.en
const examSubjects: Record<string, [string, string]> = {
  reading: ['Reading Comprehension', 'Comprensione del testo'],
  math: ['Mathematics', 'Matematica'],
  logic: ['Reasoning on text and data', 'Ragionamento su testi e dati'],
  biology: ['Biology', 'Biologia'],
  chemistry: ['Chemistry', 'Chimica'],
  physics: ['Physics', 'Fisica'],
}

export function examSubject(courses: CourseDirectory | null, code: string, language: ExamLanguage) {
  return examSubjects[code]?.[language === 'en' ? 0 : 1] ?? courseTitle(courses, code)
}

export function examTime(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(value => String(value).padStart(2, '0')).join(':')
}

export function examPreference(key: string) {
  try { return mockStorage.getItem(key) } catch { return null }
}

export function saveExamPreference(key: string, value: string) {
  try { mockStorage.setItem(key, value) } catch { /* Preferences are optional. */ }
}

export function useExamLanguage() {
  const [language, setLanguage] = useState<ExamLanguage>(() => examPreference('cent:exam-language') === 'it' ? 'it' : 'en')
  return { language, t: translations[language], changeLanguage: (next: ExamLanguage) => {
    setLanguage(next)
    saveExamPreference('cent:exam-language', next)
  } }
}

export function ExamWorkspace({ lang, children, className = '' }: { lang: ExamLanguage; children: ReactNode; className?: string }) {
  return <main className={`exam-workspace ${className}`} lang={lang} dir="ltr">{children}</main>
}

export function ExamLanguages({ lang, change }: { lang: ExamLanguage; change: (language: ExamLanguage) => void }) {
  return <div className="exam-languages" role="group" aria-label="IT / EN">
    {(['it', 'en'] as const).map(value => <button key={value} type="button" lang={value} aria-pressed={lang === value} onClick={() => change(value)}>{value.toUpperCase()}</button>)}
  </div>
}

export function ExamAgreement({ children, checked, onChange }: { children: ReactNode; checked: boolean; onChange: () => void }) {
  return <label className="exam-agreement"><input type="checkbox" checked={checked} onChange={onChange}/><span>{children}</span></label>
}

export function useExamCountdown(seconds: number) {
  const [deadline] = useState(() => Date.now() + seconds * 1000)
  const [remaining, setRemaining] = useState(seconds)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setRemaining(next)
      if (!next) window.clearInterval(timer)
    }, 250)
    return () => window.clearInterval(timer)
  }, [deadline])
  return remaining
}

// Check once per signed-in visit. An explicit Exit remains possible within that visit.
export function MockResumeRedirect() {
  const { user } = useAppState()
  const owner = user?.role === 'STUDENT' ? user.id : null
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const checked = useRef<string | null>(null)
  useEffect(() => {
    if (!owner) { checked.current = null; return }
    if (owner === checked.current || pathname === '/login') return
    if (pathname.startsWith('/student/mock-exams/')) { checked.current = owner; return }
    let active = true
    void (async () => {
      try {
        const { attemptId } = await mockExams.resume().catch(async error => {
          if (!(error instanceof ApiError) || error.status !== 404) throw error
          const history = await mockExams.history()
          return { attemptId: history.items.find(attempt => !terminalMock(attempt) && attempt.activeSectionId)?.attemptId ?? null }
        })
        if (!active) return
        checked.current = owner
        if (attemptId) navigate(`/student/mock-exams/${encodeURIComponent(attemptId)}`, { replace: true })
      } catch {
        if (active) checked.current = owner
      }
    })()
    return () => { active = false }
  }, [owner, pathname, navigate])
  return null
}

export function MockBeforePage() {
  const { versionId = '' } = useParams()
  return <MockBefore key={versionId} id={versionId}/>
}

function MockBefore({ id }: { id: string }) {
  const { language, t, changeLanguage } = useExamLanguage()
  const { user } = useAppState()
  const navigate = useNavigate()
  const load = useCallback(async () => {
    const configuration = await mockExams.configuration(id)
    const access = configuration.kind !== 'diagnostic' && (configuration.packageOnly || (configuration.priceRial ?? 0) > 0)
      ? await mockExams.access(id) : null
    return { configuration, access }
  }, [id])
  const remote = useRemote(load)
  const remaining = useExamCountdown(5)
  const [panel, setPanel] = useState<'demo' | 'rules' | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [demoAnswer, setDemoAnswer] = useState<number>()
  const [large, setLarge] = useState(() => examPreference('cent:exam-large-text') === 'true')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const configuration = remote.data?.configuration
  const access = remote.data?.access
  const attemptCredit = access?.packageAttemptId || access?.orderId
  const canStart = configuration?.availableForNewStarts && (!access || !!attemptCredit)
  if (configuration?.kind === 'diagnostic') return <Navigate to="/diagnostic/test" replace/>
  if (access?.activeAttemptId) return <Navigate to={`/student/mock-exams/${access.activeAttemptId}`} replace/>

  async function start() {
    if (busy || !user || !configuration || !canStart || !agreed || remaining) return
    setBusy(true); setError('')
    try {
      const identity = attemptCredit ? null : mockStartIdentity(user.id, configuration, mockStorage)
      const state = await mockExams.start(identity?.input ?? {
        requestId: attemptCredit!, examVersionId: configuration.examVersionId, configurationRevision: configuration.configurationRevision,
      })
      if (identity) mockStorage.removeItem(identity.key)
      navigate(`/student/mock-exams/${state.attemptId}`, { replace: true })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t.startError)
    } finally { setBusy(false) }
  }

  return <ExamWorkspace lang={language}>
    <article className="exam-sheet">
      <header className="exam-sheet-header">
        <div><h1>{t.before}</h1>{configuration && <p dir="auto">{configuration.label}</p>}</div>
        <ExamLanguages lang={language} change={changeLanguage}/>
      </header>
      <div className="exam-demo-intro">
        <span className="exam-demo-art" aria-hidden="true"><MonitorPlay size={56}/></span>
        <div><p>{t.guide}</p><Button variant="secondary" onClick={() => { setDemoAnswer(undefined); setPanel('demo') }}>{t.demo}</Button></div>
      </div>
      <section className="exam-instructions"><h2>{t.during}</h2><ul>
        <li><BookX aria-hidden="true"/><p>{t.resources}</p></li>
        <li><MicOff aria-hidden="true"/><p>{t.quiet}</p></li>
        <li><TimerReset aria-hidden="true"/><p>{t.timing}</p></li>
      </ul></section>
      <p>{t.after}</p>
      <LoadState {...remote} retry={remote.reload}/>
      {configuration && !canStart && <Notice tone="warning">{t.unavailable}</Notice>}
      <div className="exam-start-footer">
        <Button disabled={!canStart || remaining > 0} onClick={() => { setAgreed(false); setError(''); setPanel('rules') }}>
          {remaining > 0 ? <><Clock size={18} aria-hidden="true"/>{t.wait}: {examTime(remaining)}</> : t.start}
        </Button>
        <Link className="text-link" to="/student/mock-exams">{t.exit}</Link>
      </div>
    </article>
    {panel === 'demo' && <Dialog open title={t.demo} onClose={() => setPanel(null)} actions={<Button variant="secondary" onClick={() => setPanel(null)}>{t.exit}</Button>}>
      <p>{t.noAttempt}</p>
      <ExamAgreement checked={large} onChange={() => { setLarge(!large); saveExamPreference('cent:exam-large-text', String(!large)) }}>{t.textSize}</ExamAgreement>
      <div className={large ? 'exam-large-text' : undefined}><h3>{t.demoQuestion}</h3>
        <div className="exam-demo-choices">{[3, 4, 5, 6, 7].map(value => <Button key={value} variant={demoAnswer === value ? 'primary' : 'secondary'} aria-pressed={demoAnswer === value} onClick={() => setDemoAnswer(value)}>{value}</Button>)}</div>
        {demoAnswer === 5 && <p role="status">{t.demoFeedback}</p>}
      </div>
    </Dialog>}
    {panel === 'rules' && <Dialog open title={t.attention} titleIcon={<MessageSquareCheck aria-hidden="true"/>} onClose={() => setPanel(null)} dismissible={!busy}
      actions={<><Button variant="secondary" disabled={busy} onClick={() => setPanel(null)}>{t.cancel}</Button><Button disabled={!agreed} loading={busy} onClick={() => void start()}>{t.confirm}</Button></>}>
      <p>{t.confidential}</p>
      <p><strong>{t.noCopy}</strong></p>
      <ExamAgreement checked={agreed} onChange={() => setAgreed(value => !value)}>{t.agree}</ExamAgreement>
      {error && <Notice tone="error" live="assertive">{error}</Notice>}
      <Button className="exam-dialog-close" variant="secondary" aria-label={t.close} disabled={busy} onClick={() => setPanel(null)}><X size={18} aria-hidden="true"/></Button>
    </Dialog>}
  </ExamWorkspace>
}
