import { useCallback, useState } from 'react'
import { Plus } from 'lucide-react'
import { LoadState, useRemote } from '../../components/CentUI'
import { ConfirmationDialog, Dialog } from '../../components/Dialog'
import { Button, EmptyState, Notice } from '../../components/UI'
import { admin, statusLabel, type AdminAssessment } from '../../services/admin'
import { centRequest } from '../../services/cent'
import { mockSubjects } from '../../services/mock-exams'
import { AdminExamDraftEditor, ExamDraftPreview, type ExamDraft } from './AdminExamDraftEditor'
import { AdminRecordActions } from './AdminRecordActions'
import { AdminIconButton, AdminPageHeader, AdminTable } from './AdminUI'

type AssessmentDetail = {
  version: AdminAssessment & { definitionJson: string }
  attempts: number
  draft?: ExamDraft | null
}
type Selection = { mode: 'create' } | { mode: 'view' | 'edit'; id: string }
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
      await centRequest(`/admin/exam-versions/${encodeURIComponent(id)}/${operation}`, { method: 'POST', body: '{}' })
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
    <AdminPageHeader title="نسخه‌های آزمون" description="پیش‌نویس آزمون بسازید، سؤال‌ها را مرتب کنید و نسخه ذخیره‌شده را ببینید."
      action={<Button onClick={() => open({ mode: 'create' })}><Plus size={17} aria-hidden="true"/>افزودن آزمون</Button>}/>
    <LoadState {...remote} retry={remote.reload}/>
    {remote.data && (rows.length ? <AdminTable label="نسخه‌های آزمون">
      <thead><tr><th>نسخه</th><th>وضعیت</th><th>شروع جدید</th><th>پیکربندی</th><th className="admin-action-cell">اقدامات</th></tr></thead>
      <tbody>{rows.map(row => {
        const encoded = encodeURIComponent(row.id)
        return <tr key={row.id}>
          <td>{row.label && <div>{row.label}</div>}<bdi>{row.id}</bdi></td>
          <td>{statusLabel(row.status)}</td>
          <td>{row.availableForNewStarts ? 'فعال' : 'بسته'}</td>
          <td>{row.custom ? 'آزمون دستی' : <bdi>{row.configurationRevision}</bdi>}</td>
          <td className="admin-action-cell"><div className="admin-row-actions">
            <AdminIconButton action="view" label="مشاهده آزمون" onClick={() => open({ mode: 'view', id: row.id })}/>
            {row.custom && row.status === 'DRAFT' && <AdminIconButton action="edit" label="ویرایش آزمون" onClick={() => open({ mode: 'edit', id: row.id })}/>}
            <AdminRecordActions label={row.label || row.id}
              path={row.custom ? `/admin/assessment-drafts/${encoded}` : `/admin/exam-versions/${encoded}`}
              fields={!row.custom && row.status === 'DRAFT' ? [{ name: 'title', label: 'عنوان آزمون', value: row.label || row.id, maxLength: 120 }] : undefined}
              afterChange={remote.reload}/>
          </div></td>
        </tr>
      })}</tbody>
    </AdminTable> : <EmptyState title="نسخه آزمونی در این صفحه ثبت نشده است" description="برای ساخت پیش‌نویس، افزودن آزمون را انتخاب کنید."/>)}
    {remote.data && (page > 0 || more) && <nav className="admin-actions" aria-label="صفحه‌بندی نسخه‌های آزمون">
      <Button variant="secondary" disabled={page === 0} onClick={() => setPage(value => value - 1)}>صفحه قبل</Button>
      <Button variant="secondary" disabled={!more} onClick={() => setPage(value => value + 1)}>صفحه بعد</Button>
    </nav>}

    {selection?.mode === 'create' && <AdminExamDraftEditor close={() => setSelection(null)} saved={saved}/>}
    {selection?.mode === 'edit' && assessment?.draft && <AdminExamDraftEditor key={assessment.version.id} initial={assessment.draft}
      existing={assessment.version} close={() => setSelection(null)} saved={saved}/>}
    <Dialog open={selection?.mode === 'edit' && !assessment?.draft} title="ویرایش آزمون" onClose={() => setSelection(null)}>
      <LoadState busy={!assessment && !detail.error} error={detail.error} retry={detail.reload}/>
      {assessment && <Notice tone="error">این نسخه قابل ویرایش نیست.</Notice>}
    </Dialog>
    <Dialog open={selection?.mode === 'view' && !operation} title="مشاهده آزمون" onClose={() => setSelection(null)}>
      <LoadState busy={!assessment && !detail.error} error={detail.error} retry={detail.reload}/>
      {error && <Notice tone="error" live="assertive">{error}</Notice>}
      {assessment?.draft && <>
        <ExamDraftPreview draft={assessment.draft}/>
        <div className="admin-actions"><Button onClick={() => open({ mode: 'edit', id: assessment.version.id })}>ویرایش آزمون</Button></div>
      </>}
      {assessment && !assessment.draft && <OfficialVersion detail={assessment} setOperation={setOperation}/>}
    </Dialog>
    <ConfirmationDialog open={!!operation} title="تأیید تغییر وضعیت آزمون" description="این اقدام بر امکان شروع آزمون جدید اثر دارد. تلاش‌ها و نتایج قبلی حفظ می‌شوند."
      confirmLabel="تأیید و ارسال" busy={busy} onClose={() => setOperation(null)} onConfirm={() => void changeStatus()}/>
  </>
}

function OfficialVersion({ detail, setOperation }: { detail: AssessmentDetail; setOperation: (value: ExamOperation) => void }) {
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
          <strong>{mockSubjects[section.subjectId] || section.subjectId}</strong>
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
