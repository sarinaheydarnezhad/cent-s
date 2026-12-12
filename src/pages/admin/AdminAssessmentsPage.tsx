import { useCallback, useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { LoadState, useRemote } from '../../components/CentUI'
import { ConfirmationDialog } from '../../components/Dialog'
import { Button, EmptyState, Notice } from '../../components/UI'
import { admin, statusLabel, type AdminAssessment } from '../../services/admin'
import { cent, centRequest, courseTitle } from '../../services/cent'
import { examKinds, type ExamKind } from '../../services/mock-exams'
import { ActiveDiagnosticNotice, AdminExamDraftEditor, ExamDraftPreview, ExamTemplatesDialog, ExamQuestionEdit, PreviewQuestions, type ActiveDiagnostic, type DraftQuestion, type ExamDraft } from './AdminExamDraftEditor'
import { AdminRecordActions } from './AdminRecordActions'
import { AdminIconLink, AdminPageHeader, AdminTable } from './AdminUI'

type AssessmentDetail = {
  version: AdminAssessment & { definitionJson: string; revision: number; packageOnly?: boolean }
  attempts: number
  activeDiagnostic?: ActiveDiagnostic | null
  draft?: ExamDraft | null
  pool?: {
    questions: { questionId: string; questionRevisionId: string; subjectId: string; stem: string; options: { id: string; text: string }[]; correctOptionId: string; explanation: string; difficulty: string; passageRevisionId?: string | null; media?: string | null }[]
    passages: { passageRevisionId: string; text: string }[]
    eligibility: { questionRevisionId: string; sectionKey: string; status: string }[]
  } | null
}
type ExamOperation = 'publish' | 'archive' | 'unarchive'
const pageSize = 20
const number = (value: number) => value.toLocaleString('fa-IR')
const loadActiveDiagnostic = () => centRequest<{ active: ActiveDiagnostic | null }>('/admin/assessment-drafts/active-diagnostic')

export function AdminAssessmentsPage() {
  const [page, setPage] = useState(0)
  const load = useCallback(() => centRequest<AdminAssessment[]>(`/admin/assessments?offset=${page * pageSize}&limit=${pageSize + 1}`), [page])
  const remote = useRemote(load)
  const active = useRemote(loadActiveDiagnostic)
  const activeDiagnostic = active.data?.active
  const [selection, setSelection] = useState<ExamKind | 'templates' | null>(null)
  const navigate = useNavigate()
  const rows = remote.data?.slice(0, pageSize) ?? []
  const more = (remote.data?.length ?? 0) > pageSize

  return <>
    <AdminPageHeader title="نسخه‌های آزمون" description="ساختار هر کاربرد را تنظیم کنید و آزمون را از بانک سؤال بسازید."
      action={<div className="admin-actions">
        <Button variant="secondary" onClick={() => setSelection('templates')}>ساختار آزمون‌ها</Button>
        <Button variant="secondary" disabled={active.busy || !!activeDiagnostic} onClick={() => setSelection('diagnostic')}><Plus size={17} aria-hidden="true"/>افزودن آزمون تعیین سطح</Button>
        <Button onClick={() => setSelection('simulator')}><Plus size={17} aria-hidden="true"/>افزودن آزمون</Button>
      </div>}/>
    <LoadState {...remote} retry={remote.reload}/>
    {activeDiagnostic && <ActiveDiagnosticNotice exam={activeDiagnostic}/>}
    {remote.data && (page > 0 || more) && <nav className="admin-actions admin-exam-review-actions" aria-label="صفحه‌بندی نسخه‌های آزمون">
      <Button variant="secondary" disabled={page === 0} onClick={() => setPage(value => value - 1)}>صفحه قبل</Button>
      <Button variant="secondary" disabled={!more} onClick={() => setPage(value => value + 1)}>صفحه بعد</Button>
    </nav>}
    {remote.data && (rows.length ? <AdminTable label="نسخه‌های آزمون">
      <thead><tr><th>نسخه</th><th>وضعیت</th><th>شروع جدید</th><th>پیکربندی</th><th className="admin-action-cell">اقدامات</th></tr></thead>
      <tbody>{rows.map(row => {
        const encoded = encodeURIComponent(row.id)
        return <tr key={row.id}>
          <td><bdi>{row.label || 'آزمون بدون عنوان'}</bdi></td>
          <td>{statusLabel(row.status)}</td>
          <td>{row.availableForNewStarts ? 'فعال' : 'بسته'}</td>
          <td>{row.custom ? (row.kind ? examKinds[row.kind] : 'پیش‌نویس قدیمی') : <bdi>{row.configurationRevision}</bdi>}</td>
          <td className="admin-action-cell"><div className="admin-row-actions">
            <AdminIconLink label="بررسی آزمون" to={`/admin/assessments/${encoded}`}/>
            {row.custom && (row.status === 'DRAFT' || row.status === 'PUBLISHED') &&
              <Link className="button button-secondary" to={`/admin/assessments/${encoded}?edit=1`}>ویرایش</Link>}
            {(!row.custom || row.status === 'DRAFT') && <AdminRecordActions label={row.label || 'آزمون بدون عنوان'}
              path={row.custom ? `/admin/assessment-drafts/${encoded}` : `/admin/exam-versions/${encoded}`}
              fields={!row.custom && row.status === 'DRAFT' ? [{ name: 'title', label: 'عنوان آزمون', value: row.label || '', maxLength: 120 }] : undefined}
              afterChange={remote.reload}/>}
          </div></td>
        </tr>
      })}</tbody>
    </AdminTable> : <EmptyState title="نسخه آزمونی در این صفحه ثبت نشده است" description="برای ساخت پیش‌نویس، افزودن آزمون را انتخاب کنید."/>)}

    {selection === 'templates' && <ExamTemplatesDialog close={() => setSelection(null)}/>}
    {(selection === 'simulator' || selection === 'diagnostic') &&
      <AdminExamDraftEditor initialKind={selection} activeDiagnostic={activeDiagnostic} close={() => setSelection(null)} saved={id => navigate(`/admin/assessments/${encodeURIComponent(id)}`)}/>}
  </>
}

export function AdminAssessmentReviewPage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const load = useCallback(() => admin.detail<AssessmentDetail>('assessments', id), [id])
  const remote = useRemote(load)
  const [operation, setOperation] = useState<ExamOperation | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const assessment = remote.data?.version.id === id ? remote.data : null
  const activeDiagnostic = assessment?.activeDiagnostic
  const blockedPublication = assessment?.draft?.template?.kind === 'diagnostic' && activeDiagnostic?.id !== id ? activeDiagnostic : null
  const edit = params.get('edit') === '1' && !!assessment?.draft && assessment.version.status !== 'ARCHIVED'
  const simulator = (assessment?.version.kind ?? assessment?.draft?.template?.kind) === 'simulator'
  const changeMode = (editing: boolean) => setParams(editing ? { edit: '1' } : {})
  function updateRevision(revision: number) {
    remote.setData(current => current?.version.id === id && current.version.revision < revision
      ? { ...current, version: { ...current.version, revision } } : current)
  }
  function saved(savedId: string) {
    if (savedId === id) { changeMode(false); remote.reload() }
    else navigate(`/admin/assessments/${encodeURIComponent(savedId)}`)
  }
  async function changeStatus() {
    if (!assessment || !operation || busy) return
    setBusy(true); setError('')
    try {
      await centRequest(`/admin/${assessment.draft ? 'assessment-drafts' : 'exam-versions'}/${encodeURIComponent(id)}/${operation}`, { method: 'POST', body: '{}' })
      remote.reload()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تغییر وضعیت انجام نشد.')
    } finally { setOperation(null); setBusy(false) }
  }
  return <>
    <AdminPageHeader title={assessment?.version.label || 'بررسی آزمون'} action={<Link className="button button-secondary" to="/admin/assessments">بازگشت به آزمون‌ها</Link>}/>
    <LoadState busy={!assessment && remote.busy} error={remote.error} retry={remote.reload}/>
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
    {assessment && <>
      <p>{statusLabel(assessment.version.status)} · {number(assessment.attempts)} تلاش ثبت‌شده · {assessment.version.availableForNewStarts ? 'آماده شروع' : 'شروع جدید بسته'}</p>
      {edit && assessment.draft ? <>
        {simulator && <ExamPricing key={`pricing-${id}`} version={assessment.version} draft={assessment.draft}
          editing onSaved={(revision, pricing) => remote.setData(current => current?.version.id === id && current.draft
            ? { ...current, version: { ...current.version, revision: Math.max(revision, current.version.revision), packageOnly: pricing.packageOnly },
              draft: { ...current.draft, ...pricing } } : current)}/>}
        <AdminExamDraftEditor key={id} inline initial={assessment.draft}
          activeDiagnostic={activeDiagnostic}
          existing={assessment.draft.template && assessment.version.status === 'DRAFT' ? assessment.version : undefined}
          referenceExam={assessment.draft.template ? assessment.version : undefined}
          onRevisionChange={updateRevision}
          revisionDraft={!assessment.draft.template || assessment.version.status !== 'DRAFT'}
          close={() => { changeMode(false); remote.reload() }} saved={saved}/>
      </> : assessment.draft ? <>
        {assessment.version.status !== 'ARCHIVED' && <div className="admin-actions admin-exam-review-actions">
          <Button onClick={() => changeMode(true)}>ویرایش آزمون</Button>
          {assessment.version.status === 'PUBLISHED' && <Button variant="secondary" onClick={() => setOperation('archive')}>بایگانی آزمون</Button>}
        </div>}
        {assessment.version.status === 'DRAFT' && assessment.draft.template && (blockedPublication
          ? <ActiveDiagnosticNotice exam={blockedPublication}/>
          : <ExamPricing key={id} version={assessment.version} draft={assessment.draft} onSaved={remote.reload}/>)}
        {assessment.version.status !== 'DRAFT' && <p>{assessment.version.packageOnly ? 'فقط در بسته‌های آموزشی' : accessLabel(assessment.draft, simulator)}</p>}
        {assessment.version.status === 'ARCHIVED' && simulator &&
          <div className="admin-actions admin-exam-review-actions"><Button onClick={() => setOperation('unarchive')}>خروج از بایگانی</Button></div>}
        <section className="admin-panel"><ExamDraftPreview draft={assessment.draft}/></section>
      </> : <section className="admin-panel">
        <OfficialVersion detail={assessment} setOperation={setOperation} reload={remote.reload}/>
      </section>}
    </>}
    <ConfirmationDialog open={!!operation}
      title={operation === 'unarchive' ? 'بازگرداندن آزمون از بایگانی' : 'تأیید تغییر وضعیت آزمون'}
      description={operation === 'unarchive' ? 'داوطلبان با دسترسی قبلی آزمون می‌توانند تلاش جدیدی را شروع کنند. تلاش‌ها و نتایج قبلی حفظ می‌شوند.'
        : 'این اقدام بر امکان شروع آزمون جدید اثر دارد. تلاش‌ها و نتایج قبلی حفظ می‌شوند.'}
      confirmLabel={operation === 'unarchive' ? 'بازگرداندن آزمون' : 'تأیید و ارسال'}
      busy={busy} onClose={() => setOperation(null)} onConfirm={() => void changeStatus()}/>
  </>
}

function accessLabel(draft: ExamDraft, simulator: boolean) {
  if (draft.subscriptionOnly) return 'مشمول اشتراک'
  if (!draft.priceRial) return 'رایگان'
  const label = simulator ? 'هزینه دسترسی' : 'هر تلاش'
  return draft.discountPriceRial ? `${label} ${number(draft.discountPriceRial / 10)} تومان، قیمت اصلی ${number(draft.priceRial / 10)} تومان` :
    `${label} ${number(draft.priceRial / 10)} تومان`
}

type ExamAccess = { priceRial: number; discountPriceRial: number | null; subscriptionOnly: boolean; packageOnly: boolean }

function ExamPricing({ version, draft, editing = false, onSaved }: {
  version: AssessmentDetail['version']
  draft: ExamDraft
  editing?: boolean
  onSaved: (revision: number, pricing: ExamAccess) => void
}) {
  const [mode, setMode] = useState(version.packageOnly ? 'package' : draft.subscriptionOnly ? 'subscription' : draft.priceRial ? 'paid' : 'free')
  const [price, setPrice] = useState(draft.priceRial ? String(draft.priceRial / 10) : '')
  const [discount, setDiscount] = useState(draft.discountPriceRial ? String(draft.discountPriceRial / 10) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const simulator = (version.kind ?? draft.template?.kind) === 'simulator'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError(''); setMessage('')
    const pricing = { priceRial: mode === 'paid' ? Math.round(Number(price) * 10) : 0,
      discountPriceRial: mode === 'paid' && discount !== '' ? Math.round(Number(discount) * 10) : null,
      subscriptionOnly: mode === 'subscription', packageOnly: mode === 'package' }
    try {
      const result = await centRequest<{ revision: number }>(`/admin/assessment-drafts/${encodeURIComponent(version.id)}/${editing ? 'pricing' : 'publish'}`, {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify({ revision: version.revision, ...pricing }),
      })
      onSaved(result.revision, pricing)
      if (editing) setMessage('روش دسترسی آزمون ذخیره شد.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'ذخیره تنظیمات آزمون انجام نشد.') }
    finally { setBusy(false) }
  }
  return <form className="cent-form admin-exam-question" onSubmit={submit} onChange={() => setMessage('')}>
    <label>دسترسی به آزمون<select value={mode} disabled={busy} onChange={event => setMode(event.target.value)}>
      <option value="free">رایگان</option><option value="paid">{simulator ? 'خرید دسترسی به آزمون' : 'پرداخت برای هر بار شرکت'}</option><option value="subscription">مشمول اشتراک</option>
      {simulator && <option value="package">فقط در بسته‌های آموزشی</option>}
    </select></label>
    {mode === 'paid' && <>
      <label>{simulator ? 'قیمت دسترسی به آزمون (تومان)' : 'قیمت هر بار شرکت (تومان)'}<input required type="number" min={0.1} step={0.1} max={200000000} disabled={busy} value={price} onChange={event => setPrice(event.target.value)}/></label>
      <label>قیمت با تخفیف (تومان، اختیاری)<input type="number" min={0.1} step={0.1} max={(Math.round(Number(price) * 10) - 1) / 10} disabled={busy} value={discount} onChange={event => setDiscount(event.target.value)}/></label>
    </>}
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
    {message && <Notice tone="success" live="polite">{message}</Notice>}
    <Button type="submit" loading={busy}>{editing ? 'ذخیره روش دسترسی' : 'انتشار آزمون'}</Button>
  </form>
}

function OfficialVersion({ detail, setOperation, reload }: { detail: AssessmentDetail; setOperation: (value: ExamOperation) => void; reload: () => void }) {
  const [editing, setEditing] = useState<DraftQuestion | null>(null)
  const courses = useRemote(cent.courses)
  const { version, pool } = detail
  const definition = JSON.parse(version.definitionJson) as {
    label: string
    cycleStartDate: string
    cycleEndDateInclusive: string
    scoring: { correctQuarterPoints: number; incorrectQuarterPoints: number; unansweredQuarterPoints: number }
    sections: { sectionKey: string; subjectId: string; questionCount: number; durationSeconds: number }[]
  }
  const questionCount = definition.sections.reduce((total, section) => total + section.questionCount, 0)
  const durationMinutes = definition.sections.reduce((total, section) => total + section.durationSeconds, 0) / 60
  return <>
    <h3>{definition.label}</h3>
    <div className="admin-actions admin-exam-review-actions">
      {(version.status === 'DRAFT' || version.status === 'PUBLISHED' && !version.availableForNewStarts) &&
        <Button onClick={() => setOperation('publish')}>انتشار نسخه</Button>}
      {version.status !== 'ARCHIVED' && <Button variant="secondary" onClick={() => setOperation('archive')}>بایگانی نسخه</Button>}
      {version.status === 'ARCHIVED' && <Button onClick={() => setOperation('unarchive')}>خروج از بایگانی</Button>}
    </div>
    <section aria-label="تعریف ثبت‌شده آزمون">
      <h3>تعریف ثبت‌شده آزمون</h3>
      <dl className="admin-exam-facts">
        <div><dt>تعداد سؤال</dt><dd>{number(questionCount)}</dd></div>
        <div><dt>زمان کل</dt><dd>{number(durationMinutes)} دقیقه</dd></div>
        <div><dt>بازه نسخه</dt><dd><bdi>{definition.cycleStartDate} – {definition.cycleEndDateInclusive}</bdi></dd></div>
        <div><dt>نمره هر پاسخ</dt><dd>صحیح {number(definition.scoring.correctQuarterPoints / 4)} · غلط {number(definition.scoring.incorrectQuarterPoints / 4)} · بی‌پاسخ {number(definition.scoring.unansweredQuarterPoints / 4)}</dd></div>
      </dl>
      <ol className="admin-exam-sections" aria-label="بخش‌های آزمون">
        {definition.sections.map(section => <li key={section.sectionKey}>
          <strong>{courseTitle(courses.data, section.subjectId)}</strong>
          <span>{number(section.questionCount)} سؤال · {number(section.durationSeconds / 60)} دقیقه</span>
        </li>)}
      </ol>
    </section>
    <h3>مخزن سؤال نسخه رسمی</h3>
    {!pool?.questions.length ? <p>برای این نسخه مخزن سؤالی در دسترس نیست.</p> : pool.questions.map(question => {
      const answer = question.options.findIndex(option => option.id === question.correctOptionId)
      const passage = pool.passages.find(item => item.passageRevisionId === question.passageRevisionId)
      const sections = pool.eligibility.filter(item => item.questionRevisionId === question.questionRevisionId)
      const preview = { id: question.questionId, bankQuestionId: question.questionId, text: question.stem,
        options: question.options.map(option => option.text), correctAnswer: answer < 0 ? null : answer, explanation: question.explanation }
      return <section className="admin-exam-question" key={question.questionId}>
        <p>{courseTitle(courses.data, question.subjectId)} · {question.difficulty}</p>
        {sections.length > 0 && <p>{sections.map(item => `${item.sectionKey}: ${item.status}`).join(' · ')}</p>}
        {passage && <p dir="auto">{passage.text}</p>}
        {version.status !== 'ARCHIVED' && <Button variant="secondary" onClick={() => setEditing(preview)}>ویرایش سؤال</Button>}
        <PreviewQuestions questions={[preview]}/>
      </section>
    })}
    {editing && <ExamQuestionEdit question={editing} examId={version.id} revision={version.revision} fixedOptionCount={5}
      close={() => setEditing(null)} saved={() => { setEditing(null); reload() }}/>}
  </>
}
