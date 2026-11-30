import { useCallback, useId, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, BookOpen, Plus } from 'lucide-react'
import { LoadState, useRemote } from '../../components/CentUI'
import { Dialog } from '../../components/Dialog'
import { Button, Notice } from '../../components/UI'
import type { Paged, AdminQuestion } from '../../services/admin'
import { cent, centRequest, courseTitle, type CourseDirectory } from '../../services/cent'
import { examKinds, type ExamKind } from '../../services/mock-exams'
import { AdminPagination } from './AdminList'
import { AdminIconButton } from './AdminUI'

type Section = { subjectId: string; topic: string | null; topicId?: string | null; questionCount: number; durationMinutes: number }
export type ExamTemplate = { kind: ExamKind; revision: number; sections: Section[] }
export type DraftQuestion = {
  id: string
  bankQuestionId: string | null
  text: string
  options: string[]
  correctAnswer: number | null
  explanation: string
  figureSvg?: string | null
  subjectId?: string | null
}
export type ExamDraft = {
  label: string
  durationMinutes: number | null
  questions: DraftQuestion[]
  template?: ExamTemplate | null
  priceRial?: number
  discountPriceRial?: number | null
  subscriptionOnly?: boolean
}
const number = (value: number) => value.toLocaleString('fa-IR')
const loadTemplates = () => centRequest<ExamTemplate[]>('/admin/assessment-templates/')
const sectionName = (directory: CourseDirectory | null, section: Section) => [courseTitle(directory, section.subjectId),
  directory?.topics?.find(topic => topic.id === section.topicId)?.title ?? section.topic].filter(Boolean).join(' · ')

function PreviewQuestions({ questions }: { questions: DraftQuestion[] }) {
  return <ol className="admin-exam-preview-questions">{questions.map(question => <li key={question.id}>
    <p dir="auto">{question.text}</p>
    {question.figureSvg && <img className="cent-question-figure" alt="شکل سؤال" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(question.figureSvg)}`}/>}
    <ol>{question.options.map((option, index) => <li key={index} dir="auto">{option}</li>)}</ol>
    <details><summary>پاسخ و توضیح</summary>
      {question.correctAnswer !== null && <p>گزینه {number(question.correctAnswer + 1)} · <bdi>{question.options[question.correctAnswer]}</bdi></p>}
      {question.explanation && <p dir="auto">{question.explanation}</p>}
    </details>
  </li>)}</ol>
}

export function ExamDraftPreview({ draft }: { draft: ExamDraft }) {
  const directory = useRemote(cent.coursesWithTopics)
  return <div className="admin-exam-preview">
    <h3>{draft.label}</h3>
    {draft.template && <p>{examKinds[draft.template.kind]}</p>}
    <p>{number(draft.questions.length)} سؤال · {draft.durationMinutes === null ? 'بدون زمان تعیین‌شده' : `${number(draft.durationMinutes)} دقیقه`}</p>
    {draft.template ? draft.template.sections.map(section => <section key={section.subjectId}>
      <h4>{sectionName(directory.data, section)} · {number(section.questionCount)} سؤال · {number(section.durationMinutes)} دقیقه</h4>
      <PreviewQuestions questions={draft.questions.filter(q => q.subjectId === section.subjectId)}/>
    </section>) : <PreviewQuestions questions={draft.questions}/>}
  </div>
}

export function AdminExamDraftEditor({ initial, existing, revisionDraft = false, close, saved }: {
  initial?: ExamDraft
  existing?: { id: string; revision: number }
  revisionDraft?: boolean
  close: () => void
  saved: (id: string) => void
}) {
  const formId = useId()
  const [requestId] = useState(() => crypto.randomUUID())
  const templates = useRemote(loadTemplates)
  const directory = useRemote(cent.coursesWithTopics)
  const [kind, setKind] = useState<ExamKind>(initial?.template?.kind ?? 'simulator')
  const [label, setLabel] = useState(initial?.label ?? '')
  const [questions, setQuestions] = useState<DraftQuestion[]>(initial?.questions.filter(q => q.bankQuestionId && q.subjectId) ?? [])
  const [bank, setBank] = useState<string | null>(null)
  const [preview, setPreview] = useState<ExamDraft | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const template = templates.data?.find(item => item.kind === kind)
  const input = {
    requestId, revision: existing?.revision, label: label.trim(), kind, templateRevision: template?.revision,
    sections: template?.sections.map(section => ({
      subjectId: section.subjectId, questionIds: questions.filter(q => q.subjectId === section.subjectId).map(q => q.bankQuestionId),
    })),
  }

  function addQuestion(row: AdminQuestion, section: Section) {
    setQuestions(items => {
      if (items.some(q => q.bankQuestionId === row.id) || items.filter(q => q.subjectId === section.subjectId).length >= section.questionCount) return items
      return [...items, { id: row.id, bankQuestionId: row.id, text: row.text, options: JSON.parse(row.optionsJson) as string[],
        correctAnswer: row.correctAnswer, explanation: row.explanation, subjectId: row.subject }]
    })
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!template || busy) return
    const incomplete = template.sections.flatMap((section, index) => {
      const chosen = input.sections?.[index].questionIds.length ?? 0
      return chosen === section.questionCount ? [] : [`${sectionName(directory.data, section)}: ${number(chosen)} از ${number(section.questionCount)} سؤال`]
    })
    if (incomplete.length) {
      setError(`تعداد سؤال‌های این بخش‌ها را اصلاح کنید. ${incomplete.join('، ')}`)
      return
    }
    setBusy(true)
    setError('')
    try {
      if (!preview) {
        setPreview(await centRequest<ExamDraft>('/admin/assessment-drafts/preview', { method: 'POST', body: JSON.stringify(input) }))
        return
      }
      const result = await centRequest<{ id: string }>('/admin/assessment-drafts/' + (existing ? encodeURIComponent(existing.id) : ''), {
        method: existing ? 'PUT' : 'POST', body: JSON.stringify(input),
      })
      saved(result.id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیره آزمون انجام نشد.')
    } finally {
      setBusy(false)
    }
  }

  return <Dialog open title={preview ? 'پیش‌نمایش آزمون' : existing || revisionDraft ? 'ویرایش آزمون' : 'افزودن آزمون'} onClose={close} dismissible={!busy}
    description={revisionDraft ? 'تغییرات به‌صورت پیش‌نویس یک نسخه جدید ذخیره می‌شود.' : undefined}
    actions={<><Button variant="secondary" disabled={busy} onClick={preview ? () => { setPreview(null); setError('') } : close}>{preview ? 'بازگشت به ویرایش' : 'انصراف'}</Button>
      <Button form={formId} type="submit" loading={busy} disabled={!template}>{preview ? 'ذخیره و تنظیم قیمت' : 'تأیید و پیش‌نمایش'}</Button></>}>
    <form id={formId} className="cent-form admin-exam-editor" onSubmit={confirm}>
      {preview ? <ExamDraftPreview draft={preview}/> : <>
        <label>عنوان آزمون<input data-dialog-initial required maxLength={120} value={label} onChange={event => setLabel(event.target.value)}/></label>
        <label>کاربرد آزمون<select value={kind} onChange={event => {
          setKind(event.target.value as ExamKind); setQuestions([]); setBank(null); setError('')
        }}>{Object.entries(examKinds).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
        <LoadState {...templates} retry={templates.reload}/>
        {template?.sections.map(section => {
          const chosen = questions.filter(q => q.subjectId === section.subjectId)
          return <section className="admin-exam-question" key={section.subjectId}>
            <h3>{sectionName(directory.data, section)}</h3>
            <p>{number(section.questionCount)} سؤال · {number(section.durationMinutes)} دقیقه · {number(chosen.length)} انتخاب‌شده</p>
            {chosen.length > 0 && <ol>{chosen.map(q => <li key={q.id} className="admin-exam-bank-row">
              <span dir="auto">{q.text}</span>
              <AdminIconButton action="delete" label="حذف سؤال از بخش" disabled={busy} onClick={() => setQuestions(items => items.filter(item => item.id !== q.id))}/>
            </li>)}</ol>}
            <Button variant="secondary" disabled={busy || bank !== section.subjectId && chosen.length >= section.questionCount}
              aria-expanded={bank === section.subjectId} onClick={() => setBank(bank === section.subjectId ? null : section.subjectId)}>
              <BookOpen size={16} aria-hidden="true"/>{bank === section.subjectId ? 'بستن بانک سؤال' : 'انتخاب از بانک سؤال'}
            </Button>
            {bank === section.subjectId && <ExamQuestionPicker kind={kind} section={section} label={sectionName(directory.data, section)} selected={chosen}
              disabled={busy || chosen.length >= section.questionCount} onAdd={row => addQuestion(row, section)}/>}
          </section>
        })}
        {template && questions.filter(q => !template.sections.some(s => s.subjectId === q.subjectId)).length > 0 &&
          <Notice tone="warning">ساختار آزمون تغییر کرده است. سؤال‌های بخش‌های حذف‌شده در نسخه جدید ثبت نمی‌شوند.</Notice>}
      </>}
      {error && <Notice tone="error" live="assertive">{error}</Notice>}
    </form>
  </Dialog>
}

function ExamQuestionPicker({ kind, section, label, selected, onAdd, disabled }: {
  kind: ExamKind
  section: Section
  label: string
  selected: DraftQuestion[]
  onAdd: (row: AdminQuestion) => void
  disabled: boolean
}) {
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const { subjectId, topic, topicId } = section
  const load = useCallback(() => {
    const query = new URLSearchParams({ page: String(page), size: '10', search, subject: subjectId, kind })
    if (topicId) query.set('topicId', topicId)
    else if (topic) query.set('topic', topic)
    return centRequest<Paged<AdminQuestion>>('/admin/question-bank?' + query)
  }, [page, search, kind, subjectId, topic, topicId])
  const remote = useRemote(load)
  function searchBank() { setSearch(filter.trim()); setPage(1) }
  return <section aria-label={`بانک سؤال ${label}`}>
    <label>جست‌وجو در بانک سؤال<input type="search" value={filter} maxLength={120} onChange={event => setFilter(event.target.value)} onKeyDown={event => {
      if (event.key === 'Enter') { event.preventDefault(); searchBank() }
    }}/></label>
    <Button variant="secondary" onClick={searchBank}>جست‌وجو</Button>
    <LoadState {...remote} retry={remote.reload}/>
    {remote.data && <>
      {!remote.data.items.length && <p>سؤالی با این کاربرد و موضوع پیدا نشد.</p>}
      {remote.data.items.map(row => {
        const added = selected.some(question => question.bankQuestionId === row.id)
        return <div className="admin-exam-bank-row" key={row.id}>
          <div><p dir="auto">{row.text}</p><small>{row.topic} · {row.active ? 'منتشرشده' : 'پیش‌نویس'}</small></div>
          <Button disabled={added || disabled} variant="secondary" size="small" onClick={() => onAdd(row)}>{added ? 'انتخاب‌شده' : 'افزودن به بخش'}</Button>
        </div>
      })}
      <AdminPagination data={remote.data} setPage={setPage}/>
    </>}
  </section>
}

export function ExamTemplatesDialog({ close }: { close: () => void }) {
  const templates = useRemote(loadTemplates)
  const directory = useRemote(cent.coursesWithTopics)
  const [kind, setKind] = useState<ExamKind>('simulator')
  const [edited, setEdited] = useState<ExamTemplate | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const template = edited ?? templates.data?.find(item => item.kind === kind)
  const formId = useId()
  const update = (sections: Section[]) => { if (template) setEdited({ ...template, sections }); setMessage('') }
  function move(index: number, offset: number) {
    if (!template) return
    const sections = [...template.sections]
    const [section] = sections.splice(index, 1)
    sections.splice(index + offset, 0, section)
    update(sections)
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!template || busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      const updated = await centRequest<ExamTemplate>('/admin/assessment-templates/' + kind, { method: 'PUT', body: JSON.stringify(template) })
      templates.setData(templates.data?.map(item => item.kind === kind ? updated : item) ?? [updated])
      setEdited(null)
      setMessage('ساختار آزمون ذخیره شد.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیره ساختار انجام نشد.')
    } finally { setBusy(false) }
  }
  const activeCourses = directory.data?.courses.filter(course => course.active) ?? []
  const nextSubject = activeCourses.find(course => !template?.sections.some(s => s.subjectId === course.code))?.code
  return <Dialog open title="ساختار آزمون‌ها" onClose={close} dismissible={!busy}
    actions={<Button form={formId} type="submit" disabled={!edited || !edited.sections.length} loading={busy}>ذخیره ساختار</Button>}>
    <form id={formId} className="cent-form" onSubmit={save}>
      <label>کاربرد آزمون<select value={kind} disabled={busy} onChange={event => {
        setKind(event.target.value as ExamKind); setEdited(null); setMessage(''); setError('')
      }}>{Object.entries(examKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <LoadState {...templates} retry={templates.reload}/>
      <LoadState {...directory} retry={directory.reload}/>
      {template?.sections.map((section, index) => {
        const change = (fields: Partial<Section>) => update(template.sections.map((row, position) => position === index ? { ...row, ...fields } : row))
        return <fieldset key={section.subjectId} className="admin-exam-question" disabled={busy}>
          <legend>بخش {number(index + 1)}</legend>
          <label>درس<select value={section.subjectId} disabled={directory.busy} onChange={event => change({ subjectId: event.target.value, topic: null, topicId: null })}>
            {!activeCourses.some(course => course.code === section.subjectId) &&
              <option value={section.subjectId}>{courseTitle(directory.data, section.subjectId)}</option>}
            {activeCourses.filter(course => course.code === section.subjectId || !template.sections.some(s => s.subjectId === course.code))
              .map(course => <option key={course.code} value={course.code}>{course.title}</option>)}
          </select></label>
          <label>مبحث درس<select disabled={directory.busy} value={section.topicId ?? (section.topic !== null ? 'text' : '')} onChange={event => {
            const topic = directory.data?.topics?.find(item => item.id === event.target.value)
            change({ topicId: topic?.id ?? null, topic: event.target.value === 'text' ? (section.topic ?? '') : (topic?.title ?? null) })
          }}>
            <option value="">همه مباحث</option>
            {directory.data?.topics?.filter(topic => topic.courseCode === section.subjectId)
              .map(topic => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
            {section.topicId && !directory.data?.topics?.some(topic => topic.id === section.topicId) &&
              <option value={section.topicId}>{section.topic ?? 'مبحث ثبت‌شده'}</option>}
            <option value="text">موضوع متنی بانک سؤال</option>
          </select></label>
          {!section.topicId && section.topic !== null && <label>عنوان دقیق موضوع<input required maxLength={500}
            value={section.topic} onChange={event => change({ topic: event.target.value })}/></label>}
          <label>تعداد سؤال<input required type="number" min={1} max={100} value={section.questionCount || ''} onChange={event => change({ questionCount: Number(event.target.value) })}/></label>
          <label>زمان بخش به دقیقه<input required type="number" min={1} max={240} value={section.durationMinutes || ''} onChange={event => change({ durationMinutes: Number(event.target.value) })}/></label>
          <div className="admin-row-actions">
            <AdminIconButton icon={ArrowUp} label="انتقال بخش به بالا" disabled={index === 0} onClick={() => move(index, -1)}/>
            <AdminIconButton icon={ArrowDown} label="انتقال بخش به پایین" disabled={index === template.sections.length - 1} onClick={() => move(index, 1)}/>
            <AdminIconButton action="delete" label="حذف بخش" onClick={() => update(template.sections.filter((_, position) => position !== index))}/>
          </div>
        </fieldset>
      })}
      {template && nextSubject && <Button variant="secondary" disabled={busy} onClick={() => update([...template.sections, {
        subjectId: nextSubject, topic: null, questionCount: 10, durationMinutes: 30,
      }])}><Plus size={16} aria-hidden="true"/>افزودن بخش</Button>}
      {message && <Notice live="polite">{message}</Notice>}
      {error && <Notice tone="error" live="assertive">{error}</Notice>}
    </form>
  </Dialog>
}
