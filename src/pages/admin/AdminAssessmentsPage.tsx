import { useCallback, useState, type FormEvent } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { LoadState, useRemote } from '../../components/CentUI'
import { ConfirmationDialog, Dialog } from '../../components/Dialog'
import { Button, EmptyState, Notice } from '../../components/UI'
import { admin, statusLabel, type AdminAssessment } from '../../services/admin'
import { cent, centRequest, courseTitle } from '../../services/cent'
import { examKinds } from '../../services/mock-exams'
import { AdminExamDraftEditor, ExamDraftPreview, ExamTemplatesDialog, type ExamDraft } from './AdminExamDraftEditor'
import { AdminRecordActions } from './AdminRecordActions'
import { AdminIconButton, AdminPageHeader, AdminTable } from './AdminUI'

type AssessmentDetail = {
  version: AdminAssessment & { definitionJson: string }
  attempts: number
  draft?: ExamDraft | null
}
type Selection = { mode: 'create' | 'templates' } | { mode: 'view' | 'edit'; id: string }
type ExamOperation = 'publish' | 'activate' | 'archive'
const pageSize = 20
const number = (value: number) => value.toLocaleString('fa-IR')

export function AdminAssessmentsPage() {
  const [page, setPage] = useState(0)
  const load = useCallback(() => centRequest<AdminAssessment[]>(`/admin/assessments?offset=${page * pageSize}&limit=${pageSize + 1}`), [page])
  const remote = useRemote(load)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [operation, setOperation] = useState<ExamOperation | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const id = selection && 'id' in selection ? selection.id : null
  const loadDetail = useCallback(() => id ? admin.detail<AssessmentDetail>('assessments', id) : Promise.resolve(null), [id])
  const detail = useRemote(loadDetail)
  const assessment = detail.data?.version.id === id ? detail.data : null
  const publishedEdit = assessment?.version.status === 'PUBLISHED'
  const rows = remote.data?.slice(0, pageSize) ?? []
  const more = (remote.data?.length ?? 0) > pageSize

  function open(next: Selection) {
    setError('')
    if (id !== ('id' in next ? next.id : null)) detail.setData(null)
    setSelection(next)
  }

  function saved(savedId: string) {
    detail.setData(null)
    detail.reload()
    remote.reload()
    setSelection({ mode: 'view', id: savedId })
  }

  async function changeStatus() {
    if (!id || !operation || busy) return
    setBusy(true)
    setError('')
    try {
      await centRequest(`/admin/${assessment?.draft ? 'assessment-drafts' : 'exam-versions'}/${encodeURIComponent(id)}/${operation}`, { method: 'POST', body: '{}' })
      remote.reload()
      setSelection(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تغییر وضعیت انجام نشد.')
    } finally {
      setOperation(null)
      setBusy(false)
    }
  }

  return <>
    <AdminPageHeader title="نسخه‌های آزمون" description="ساختار هر کاربرد را تنظیم کنید و آزمون را از بانک سؤال بسازید."
      action={<div className="admin-actions"><Button variant="secondary" onClick={() => open({ mode: 'templates' })}>ساختار آزمون‌ها</Button><Button onClick={() => open({ mode: 'create' })}><Plus size={17} aria-hidden="true"/>افزودن آزمون</Button></div>}/>
    <LoadState {...remote} retry={remote.reload}/>
    {remote.data && (rows.length ? <AdminTable label="نسخه‌های آزمون">
      <thead><tr><th>نسخه</th><th>وضعیت</th><th>شروع جدید</th><th>پیکربندی</th><th className="admin-action-cell">اقدامات</th></tr></thead>
      <tbody>{rows.map(row => {
        const encoded = encodeURIComponent(row.id)
        return <tr key={row.id}>
          <td>{row.label && <div>{row.label}</div>}<bdi>{row.id}</bdi></td>
          <td>{statusLabel(row.status)}</td>
          <td>{row.availableForNewStarts ? 'فعال' : 'بسته'}</td>
          <td>{row.custom ? (row.kind ? examKinds[row.kind] : 'پیش‌نویس قدیمی') : <bdi>{row.configurationRevision}</bdi>}</td>
          <td className="admin-action-cell"><div className="admin-row-actions">
            <AdminIconButton action="view" label="مشاهده آزمون" onClick={() => open({ mode: 'view', id: row.id })}/>
            {row.custom && (row.status === 'DRAFT' || row.status === 'PUBLISHED') &&
              <Button variant="secondary" size="small" aria-label="ویرایش آزمون" onClick={() => open({ mode: 'edit', id: row.id })}>
                <Pencil size={16} aria-hidden="true"/>ویرایش
              </Button>}
            {(!row.custom || row.status === 'DRAFT') && <AdminRecordActions label={row.label || row.id}
              path={row.custom ? `/admin/assessment-drafts/${encoded}` : `/admin/exam-versions/${encoded}`}
              fields={!row.custom && row.status === 'DRAFT' ? [{ name: 'title', label: 'عنوان آزمون', value: row.label || row.id, maxLength: 120 }] : undefined}
              afterChange={remote.reload}/>}
          </div></td>
        </tr>
      })}</tbody>
    </AdminTable> : <EmptyState title="نسخه آزمونی در این صفحه ثبت نشده است" description="برای ساخت پیش‌نویس، افزودن آزمون را انتخاب کنید."/>)}
    {remote.data && (page > 0 || more) && <nav className="admin-actions" aria-label="صفحه‌بندی نسخه‌های آزمون">
      <Button variant="secondary" disabled={page === 0} onClick={() => setPage(value => value - 1)}>صفحه قبل</Button>
      <Button variant="secondary" disabled={!more} onClick={() => setPage(value => value + 1)}>صفحه بعد</Button>
    </nav>}

    {selection?.mode === 'templates' && <ExamTemplatesDialog close={() => setSelection(null)}/>}
    {selection?.mode === 'create' && <AdminExamDraftEditor close={() => setSelection(null)} saved={saved}/>}
    {selection?.mode === 'edit' && assessment?.draft && <AdminExamDraftEditor key={assessment.version.id}
      initial={assessment.draft} existing={publishedEdit ? undefined : assessment.version}
      revisionDraft={publishedEdit} close={() => setSelection(null)} saved={saved}/>}
    <Dialog open={selection?.mode === 'edit' && !assessment?.draft} title="ویرایش آزمون" onClose={() => setSelection(null)}>
      <LoadState busy={!assessment && !detail.error} error={detail.error} retry={detail.reload}/>
      {assessment && <Notice tone="error">این نسخه قابل ویرایش نیست.</Notice>}
    </Dialog>
    <Dialog open={selection?.mode === 'view' && !operation} title="مشاهده آزمون" onClose={() => setSelection(null)}>
      <LoadState busy={!assessment && !detail.error} error={detail.error} retry={detail.reload}/>
      {error && <Notice tone="error" live="assertive">{error}</Notice>}
      {assessment?.draft && <>
        <ExamDraftPreview draft={assessment.draft}/>
        {assessment.version.status === 'DRAFT' && <>
          <Button variant="secondary" onClick={() => open({ mode: 'edit', id: assessment.version.id })}>ویرایش آزمون</Button>
          {assessment.draft.template && <ExamPricing key={assessment.version.id} version={assessment.version} published={() => {
            remote.reload(); detail.reload()
          }}/>}
        </>}
        {assessment.version.status !== 'DRAFT' && <p>{accessLabel(assessment.draft)}</p>}
        {assessment.version.status === 'PUBLISHED' && <div className="admin-actions">
          <Button variant="secondary" onClick={() => open({ mode: 'edit', id: assessment.version.id })}>ویرایش آزمون</Button>
          <Button variant="secondary" onClick={() => setOperation('archive')}>بایگانی آزمون</Button>
        </div>}
      </>}
      {assessment && !assessment.draft && <OfficialVersion detail={assessment} setOperation={setOperation}/>}
    </Dialog>
    <ConfirmationDialog open={!!operation} title="تأیید تغییر وضعیت آزمون" description="این اقدام بر امکان شروع آزمون جدید اثر دارد. تلاش‌ها و نتایج قبلی حفظ می‌شوند."
      confirmLabel="تأیید و ارسال" busy={busy} onClose={() => setOperation(null)} onConfirm={() => void changeStatus()}/>
  </>
}

function accessLabel(draft: ExamDraft) {
  if (draft.subscriptionOnly) return 'مشمول اشتراک'
  if (!draft.priceRial) return 'رایگان'
  return draft.discountPriceRial ? `هر تلاش ${number(draft.discountPriceRial / 10)} تومان، قیمت اصلی ${number(draft.priceRial / 10)} تومان` :
    `هر تلاش ${number(draft.priceRial / 10)} تومان`
}

function ExamPricing({ version, published }: { version: AdminAssessment; published: () => void }) {
  const [mode, setMode] = useState('free')
  const [price, setPrice] = useState('')
  const [discount, setDiscount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try {
      await centRequest(`/admin/assessment-drafts/${encodeURIComponent(version.id)}/publish`, {
        method: 'POST', body: JSON.stringify({ revision: version.revision, priceRial: mode === 'paid' ? Number(price) * 10 : 0,
          discountPriceRial: mode === 'paid' && discount !== '' ? Number(discount) * 10 : null, subscriptionOnly: mode === 'subscription' }),
      })
      published()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'انتشار آزمون انجام نشد.') }
    finally { setBusy(false) }
  }
  return <form className="cent-form admin-exam-question" onSubmit={publish}>
    <label>دسترسی به آزمون<select value={mode} disabled={busy} onChange={event => setMode(event.target.value)}>
      <option value="free">رایگان</option><option value="paid">پرداخت برای هر بار شرکت</option><option value="subscription">مشمول اشتراک</option>
    </select></label>
    {mode === 'paid' && <>
      <label>قیمت هر بار شرکت (تومان)<input required type="number" min={1} max={200000000} value={price} onChange={event => setPrice(event.target.value)}/></label>
      <label>قیمت با تخفیف (تومان، اختیاری)<input type="number" min={1} max={Number(price) - 1} value={discount} onChange={event => setDiscount(event.target.value)}/></label>
    </>}
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
    <Button type="submit" loading={busy}>انتشار آزمون</Button>
  </form>
}

function OfficialVersion({ detail, setOperation }: { detail: AssessmentDetail; setOperation: (value: ExamOperation) => void }) {
  const courses = useRemote(cent.courses)
  const { version, attempts } = detail
  const definition = JSON.parse(version.definitionJson) as {
    label: string
    sections: { sectionKey: string; subjectId: string; questionCount: number; durationSeconds: number }[]
  }
  const questionCount = definition.sections.reduce((total, section) => total + section.questionCount, 0)
  const durationMinutes = definition.sections.reduce((total, section) => total + section.durationSeconds, 0) / 60
  return <>
    <h3>{definition.label}</h3>
    <p>{statusLabel(version.status)} · {number(attempts)} تلاش ثبت‌شده</p>
    <section aria-label="تعریف ثبت‌شده آزمون">
      <h3>تعریف ثبت‌شده آزمون</h3>
      <dl className="admin-exam-facts">
        <div><dt>تعداد سؤال</dt><dd>{number(questionCount)}</dd></div>
        <div><dt>زمان کل</dt><dd>{number(durationMinutes)} دقیقه</dd></div>
      </dl>
      <ol className="admin-exam-sections" aria-label="بخش‌های آزمون">
        {definition.sections.map(section => <li key={section.sectionKey}>
          <strong>{courseTitle(courses.data, section.subjectId)}</strong>
          <span>{number(section.questionCount)} سؤال · {number(section.durationSeconds / 60)} دقیقه</span>
        </li>)}
      </ol>
    </section>
    <div className="admin-actions">
      {version.status === 'DRAFT' && <Button onClick={() => setOperation('publish')}>انتشار نسخه</Button>}
      {version.status === 'PUBLISHED' && !version.availableForNewStarts && <Button onClick={() => setOperation('activate')}>فعال‌سازی شروع جدید</Button>}
      {version.status !== 'ARCHIVED' && <Button variant="secondary" onClick={() => setOperation('archive')}>بایگانی نسخه</Button>}
    </div>
  </>
}
