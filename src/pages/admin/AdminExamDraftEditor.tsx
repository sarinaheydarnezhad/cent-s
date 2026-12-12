import { QuestionImageField } from './QuestionImageField'
import { questionImageInput, type ImageSelection } from '../../services/admin'
import { QuestionFigure } from '../../components/QuestionFigure'
import { CourseIcon } from '../../components/CourseIcon'
import { useCallback, useId, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, BookOpen, Check, ChevronDown, Circle, ClipboardList, Clock, Download, FileUp, FlaskConical, Layers, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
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
export type ActiveDiagnostic = { id: string; title: string }

export function ActiveDiagnosticNotice({ exam }: { exam: ActiveDiagnostic }) {
  return <Notice tone="warning" action={<Link className="button button-secondary" to={`/admin/assessments/${encodeURIComponent(exam.id)}`}>باز کردن آزمون فعال</Link>}>
    برای افزودن یا انتشار آزمون تعیین سطح جدید، ابتدا «{exam.title || 'آزمون تعیین سطح فعال'}» را بایگانی کنید.
  </Notice>
}
export type DraftQuestion = {
  id: string
  bankQuestionId: string | null
  text: string
  options: string[]
  correctAnswer: number | null
  explanation: string
  figureSvg?: string | null
  imageFile?: string | null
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

function PreviewQuestion({ question }: { question: DraftQuestion }) {
  const answer = question.correctAnswer === null ? undefined : question.options[question.correctAnswer]
  const answerKey = <>
    <strong><Check className="admin-review-check" size={20} aria-hidden="true"/>{answer === undefined ? 'توضیح پاسخ' : 'پاسخ صحیح'}</strong>
    {answer !== undefined && <span className="admin-review-answer-key">گزینه {number(question.correctAnswer! + 1)} · <bdi>{answer}</bdi></span>}
  </>
  return <>
    <div className="admin-review-question-card">
      <div className="admin-review-stem"><span className="admin-review-mark" aria-hidden="true">؟</span><p dir="auto">{question.text}</p></div>
      <QuestionFigure imageFile={question.imageFile} figureSvg={question.figureSvg}/>
      <ol className="admin-review-options" role="list">{question.options.map((option, index) => {
        const correct = index === question.correctAnswer
        return <li key={index} className={correct ? 'is-correct' : undefined}>
          <span className="admin-review-option-number">{number(index + 1)}</span>
          <span dir="auto">{option}</span>
          {correct ? <Check className="admin-review-check" size={20} aria-hidden="true"/> : <Circle size={20} aria-hidden="true"/>}
          {correct && <span className="sr-only">پاسخ صحیح</span>}
        </li>
      })}</ol>
    </div>
    {question.explanation ? <details className="admin-review-solution" open>
      <summary className="admin-review-solution-bar">{answerKey}
        <ChevronDown className="admin-review-chevron" size={20} aria-hidden="true"/>
      </summary>
      <div className="admin-review-explanation"><span><FlaskConical size={17} aria-hidden="true"/>پاسخ و راه‌حل</span>
        <p dir="auto">{question.explanation}</p></div>
    </details> : answer !== undefined && <div className="admin-review-solution"><div className="admin-review-solution-bar">{answerKey}</div></div>}
  </>
}

function ReviewSectionHeader({ section, title, selected, editing = false }: { section: Section; title: string; selected: number; editing?: boolean }) {
  const Heading = editing ? 'h3' : 'h4'
  return <header className="admin-review-section-header">
    <Heading><CourseIcon className="admin-review-course-icon" code={section.subjectId}/>{title}</Heading>
    <div className="admin-review-section-facts">
      <span><ClipboardList size={17} aria-hidden="true"/>{number(section.questionCount)} سؤال</span>
      <span><Clock size={17} aria-hidden="true"/>{number(section.durationMinutes)} دقیقه</span>
      <span><Layers size={17} aria-hidden="true"/>{number(selected)} انتخاب‌شده</span>
    </div>
  </header>
}

export function PreviewQuestions({ questions }: { questions: DraftQuestion[] }) {
  return questions.length ? <ol className="admin-exam-preview-questions" role="list">{questions.map(question => <li key={question.id}><PreviewQuestion question={question}/></li>)}</ol> : null
}

export function ExamDraftPreview({ draft }: { draft: ExamDraft }) {
  const directory = useRemote(cent.coursesWithTopics)
  return <div className="admin-exam-preview">
    <h3>{draft.label}</h3>
    {draft.template && <p>{examKinds[draft.template.kind]}</p>}
    <p>{number(draft.questions.length)} سؤال · {draft.durationMinutes === null ? 'بدون زمان تعیین‌شده' : `${number(draft.durationMinutes)} دقیقه`}</p>
    {draft.template ? draft.template.sections.map(section => {
      const questions = draft.questions.filter(q => q.subjectId === section.subjectId)
      return <section className="admin-review-section" key={section.subjectId}>
        <ReviewSectionHeader section={section} title={sectionName(directory.data, section)} selected={questions.length}/>
        <PreviewQuestions questions={questions}/>
      </section>
    }) : <PreviewQuestions questions={draft.questions}/>}
  </div>
}

export function AdminExamDraftEditor({ initial, initialKind = 'simulator', existing, referenceExam = existing, revisionDraft = false, inline = false, activeDiagnostic, onRevisionChange, close, saved }: {
  initial?: ExamDraft
  initialKind?: ExamKind
  existing?: { id: string; revision: number }
  referenceExam?: { id: string; revision: number }
  revisionDraft?: boolean
  inline?: boolean
  activeDiagnostic?: ActiveDiagnostic | null
  onRevisionChange?: (revision: number) => void
  close: () => void
  saved: (id: string) => void
}) {
  const formId = useId()
  const [requestId] = useState(() => crypto.randomUUID())
  const templates = useRemote(loadTemplates)
  const directory = useRemote(cent.coursesWithTopics)
  const [kind, setKind] = useState<ExamKind>(initial?.template?.kind ?? initialKind)
  const [label, setLabel] = useState(initial?.label ?? '')
  const revision = referenceExam?.revision
  const [linked, setLinked] = useState(() => new Set(initial?.questions.map(q => q.bankQuestionId)))
  const [questions, setQuestions] = useState<DraftQuestion[]>(initial?.questions.filter(q => q.bankQuestionId && q.subjectId) ?? [])
  const [bank, setBank] = useState<string | null>(null)
  const [excelSection, setExcelSection] = useState<string | null>(null)
  const [workbooks, setWorkbooks] = useState<Record<string, File>>({})
  const [preview, setPreview] = useState<ExamDraft | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<DraftQuestion | null>(null)
  const reveal = useCallback((element: HTMLDivElement | null) => {
    element?.scrollIntoView({ block: 'start' })
  }, [])
  const template = templates.data?.find(item => item.kind === kind)
  const blockedDiagnostic = kind === 'diagnostic' && (!existing || initial?.template?.kind !== 'diagnostic') ? activeDiagnostic : null
  const input = {
    requestId, revision, label: label.trim(), kind, templateRevision: template?.revision,
    sections: template?.sections.map(section => ({
      subjectId: section.subjectId, questionIds: questions.filter(q => q.subjectId === section.subjectId).map(q => q.bankQuestionId),
    })),
  }

  function removeWorkbook(subject: string) {
    setWorkbooks(files => {
      const next = { ...files }
      delete next[subject]
      return next
    })
  }

  function addQuestion(row: AdminQuestion, section: Section) {
    setQuestions(items => {
      if (items.some(q => q.bankQuestionId === row.id) || items.filter(q => q.subjectId === section.subjectId).length >= section.questionCount) return items
      return [...items, { id: row.id, bankQuestionId: row.id, text: row.text, options: JSON.parse(row.optionsJson) as string[],
        correctAnswer: row.correctAnswer, explanation: row.explanation, subjectId: row.subject, figureSvg: row.figureSvg, imageFile: row.imageFile }]
    })
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!template || busy || blockedDiagnostic) return
    const incomplete = template.sections.flatMap((section, index) => {
      const chosen = input.sections?.[index].questionIds.length ?? 0
      if (workbooks[section.subjectId]) return []
      return chosen === section.questionCount ? [] : [`${sectionName(directory.data, section)}: ${number(chosen)} از ${number(section.questionCount)} سؤال`]
    })
    if (incomplete.length) {
      setError(`تعداد سؤال‌های این بخش‌ها را اصلاح کنید. ${incomplete.join('، ')}`)
      return
    }
    setBusy(true)
    setError('')
    try {
      const uploads = template.sections.flatMap(section => workbooks[section.subjectId] ? [[section.subjectId, workbooks[section.subjectId]] as const] : [])
      if (uploads.length) {
        if (uploads.reduce((size, [, file]) => size + file.size, 0) > 24 * 1024 * 1024) {
          setError('حجم مجموع فایل‌های اکسل نباید بیش از ۲۴ مگابایت باشد.')
          return
        }
        const body = new FormData()
        body.set('draft', JSON.stringify(input))
        for (const [subject, file] of uploads) body.set(subject, file)
        if (!preview) setPreview(await centRequest<ExamDraft>('/admin/assessment-drafts/excel/preview', { method: 'POST', body }))
        else saved((await centRequest<{ id: string }>('/admin/assessment-drafts/excel', { method: 'POST', body })).id)
        return
      }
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

  const editorTitle = preview ? 'پیش‌نمایش آزمون' : existing || revisionDraft ? 'ویرایش آزمون' : 'افزودن آزمون'
  const description = revisionDraft ? 'تغییر ساختار و انتخاب سؤال‌ها به‌صورت پیش‌نویس نسخه جدید ذخیره می‌شود. ویرایش یا جایگزینی یک سؤال ثبت‌شده همان‌جا اعمال می‌شود.' : undefined
  const actions = <><Button variant="secondary" disabled={busy} onClick={preview ? () => { setPreview(null); setError('') } : close}>{preview ? 'بازگشت به ویرایش' : 'انصراف'}</Button>
    <Button form={formId} type="submit" loading={busy} disabled={!template || !!blockedDiagnostic}>{preview ? 'ذخیره و تنظیم قیمت' : 'تأیید و پیش‌نمایش'}</Button></>
  const form = <>
    <form id={formId} className="cent-form admin-exam-editor" onSubmit={confirm}>
      {error && <div key={error} ref={reveal} className="admin-exam-editor-anchor">
        <Notice tone="error" live="assertive"><span className="admin-exam-import-error">{error}</span></Notice>
      </div>}
      {blockedDiagnostic && <ActiveDiagnosticNotice exam={blockedDiagnostic}/>}
      {preview ? <div ref={reveal} className="admin-exam-editor-anchor"><ExamDraftPreview draft={preview}/></div> : <>
        <label>عنوان آزمون<input data-dialog-initial required maxLength={120} value={label} onChange={event => setLabel(event.target.value)}/></label>
        <label>کاربرد آزمون<select value={kind} onChange={event => {
          setKind(event.target.value as ExamKind); setQuestions([]); setBank(null); setExcelSection(null); setWorkbooks({}); setError('')
        }}>{Object.entries(examKinds).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
        <LoadState {...templates} retry={templates.reload}/>
        {(!blockedDiagnostic || inline) && template?.sections.map(section => {
          const chosen = questions.filter(q => q.subjectId === section.subjectId)
          const title = sectionName(directory.data, section)
          return <section className="admin-review-section" key={section.subjectId}>
            <ReviewSectionHeader section={section} title={title} selected={chosen.length} editing/>
            <div className="admin-review-bank">
              <Button variant="secondary" fullWidth disabled={busy || bank !== section.subjectId && chosen.length >= section.questionCount}
                aria-expanded={bank === section.subjectId} onClick={() => setBank(bank === section.subjectId ? null : section.subjectId)}>
                <BookOpen size={22} aria-hidden="true"/>{bank === section.subjectId ? 'بستن بانک سؤال' : 'انتخاب از بانک سؤال'}
              </Button>
              {bank === section.subjectId && <ExamQuestionPicker kind={kind} section={section} label={title} selected={chosen}
                disabled={busy || chosen.length >= section.questionCount} onAdd={row => addQuestion(row, section)}/>}
              {!existing && <div className="admin-exam-excel">
                <Button variant="secondary" disabled={busy} aria-expanded={excelSection === section.subjectId}
                  onClick={() => setExcelSection(excelSection === section.subjectId ? null : section.subjectId)}>
                  <FileUp size={18} aria-hidden="true"/>افزودن سؤال از اکسل
                </Button>
                {workbooks[section.subjectId] && <span dir="auto">{workbooks[section.subjectId].name}</span>}
                {excelSection === section.subjectId && <>
                  <p>تصویر اختیاری هر سؤال را با گزینه <bdi>Place over Cells</bdi> روی سلول ستون <bdi>image</bdi> قرار دهید.</p>
                  <a className="button button-secondary" href={`${import.meta.env.BASE_URL}templates/question-bank-sample.xlsx`} download>
                    <Download size={17} aria-hidden="true"/>دانلود فایل نمونه
                  </a>
                  <p>سطرهای نمونه در برگه <bdi>Questions</bdi> را با {number(Math.max(0, section.questionCount - chosen.length))} سؤال این بخش جایگزین کنید. سلول‌های <bdi>subject</bdi> و <bdi>kind</bdi> خالی از تنظیمات آزمون پر می‌شوند. ستون‌های <bdi>topic</bdi> و <bdi>topic_id</bdi> اختیاری‌اند. اگر هر دو خالی باشند، مبحث تعیین‌شده برای بخش اعمال می‌شود.</p>
                  <label>فایل اکسل بخش {title}<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy}
                    onChange={event => {
                      const file = event.target.files?.[0]
                      event.currentTarget.value = ''
                      if (!file) return
                      if (!/\.xlsx$/i.test(file.name) || file.size === 0 || file.size > 4 * 1024 * 1024) {
                        removeWorkbook(section.subjectId)
                        setError('یک فایل xlsx با حجم حداکثر ۴ مگابایت انتخاب کنید.')
                        return
                      }
                      setWorkbooks(files => ({ ...files, [section.subjectId]: file }))
                      setError('')
                    }}/></label>
                  {workbooks[section.subjectId] && <Button variant="secondary" disabled={busy} onClick={() => removeWorkbook(section.subjectId)}>برداشتن فایل</Button>}
                </>}
              </div>}
            </div>
            {chosen.length > 0 && <ol className="admin-exam-preview-questions" role="list">{chosen.map(q => <li key={q.id}>
              <div className="admin-actions">
                {inline && <AdminIconButton action="edit" label="ویرایش سؤال و پاسخ‌ها" disabled={busy} onClick={() => setEditing(q)}/>}
                <AdminIconButton action="delete" label="حذف سؤال از بخش" disabled={busy} onClick={() => setQuestions(items => items.filter(item => item.id !== q.id))}/>
              </div>
              {inline ? <PreviewQuestion question={q}/> : <span dir="auto">{q.text}</span>}
            </li>)}</ol>}
          </section>
        })}
        {template && questions.filter(q => !template.sections.some(s => s.subjectId === q.subjectId)).length > 0 &&
          <Notice tone="warning">ساختار آزمون تغییر کرده است. سؤال‌های بخش‌های حذف‌شده در نسخه جدید ثبت نمی‌شوند.</Notice>}
      </>}
    </form>
    {editing && <ExamQuestionEdit question={editing} examId={linked.has(editing.bankQuestionId) ? referenceExam?.id : undefined} revision={revision} close={() => setEditing(null)} saved={(updated, nextRevision) => {
      setQuestions(items => items.map(item => item.id === editing.id ? updated : item))
      if (nextRevision != null) {
        onRevisionChange?.(nextRevision)
        setLinked(items => new Set([...Array.from(items).filter(id => id !== editing.bankQuestionId), updated.bankQuestionId]))
      }
      setEditing(null)
    }}/>}
  </>
  return inline ? <section className="admin-panel"><h2>{editorTitle}</h2>{description && <p>{description}</p>}
    <div className="admin-actions admin-exam-editor-actions">{actions}</div>{form}</section> :
    <Dialog open title={editorTitle} onClose={close} dismissible={!busy} description={description} actions={actions}>{form}</Dialog>
}

export function ExamQuestionEdit({ question, examId, revision, fixedOptionCount, close, saved }: {
  fixedOptionCount?: number
  question: DraftQuestion
  examId?: string
  revision?: number
  close: () => void
  saved: (question: DraftQuestion, revision: number | null) => void
}) {
  const load = useCallback(() => centRequest<Paged<AdminQuestion>>('/admin/question-bank?id=' + encodeURIComponent(question.bankQuestionId!)), [question.bankQuestionId])
  const formId = useId()
  const bank = useRemote(load)
  const [copyId] = useState(() => crypto.randomUUID())
  const [text, setText] = useState(question.text)
  const [options, setOptions] = useState(() => [...question.options, ...Array<string>(Math.max(0, 3 - question.options.length)).fill('')])
  const [answer, setAnswer] = useState(question.correctAnswer)
  const [explanation, setExplanation] = useState(question.explanation)
  const [scope, setScope] = useState<'copy' | 'shared'>('copy')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const source = bank.data?.items[0]
  const [imageSelection, setImageSelection] = useState<ImageSelection>(undefined)
  function remove(index: number) {
    setOptions(items => items.filter((_, position) => position !== index))
    setAnswer(value => value === index ? null : value !== null && value > index ? value - 1 : value)
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!source || busy || answer === null) return
    setBusy(true); setError('')
    const updated = { text: text.trim(), options: options.map(option => option.trim()), correctAnswer: answer, explanation }
    try {
      const image = await questionImageInput(imageSelection)
      const result = await centRequest<{ id: string; revision: number | null; imageFile?: string | null }>(`/admin/assessment-drafts/questions/${source.id}`, {
        method: 'PUT', body: JSON.stringify({ ...updated, scope, copyId, examId, revision, image }),
      })
      saved({ ...question, ...updated, id: result.id, bankQuestionId: result.id, imageFile: result.imageFile }, result.revision)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیره سؤال انجام نشد.')
    } finally { setBusy(false) }
  }
  return <Dialog open title="ویرایش سؤال و پاسخ‌ها" onClose={close} dismissible={!busy}
    actions={<><Button variant="secondary" disabled={busy} onClick={close}>انصراف</Button>
      {source && <Button form={formId} type="submit" loading={busy}>{scope === 'copy' ? 'ذخیره به‌عنوان سؤال جدید' : 'ذخیره سؤال مشترک'}</Button>}</>}>
    <LoadState {...bank} retry={bank.reload}/>
    {bank.data && !source && <Notice tone="error">سؤال در بانک پیدا نشد.</Notice>}
    {source && <form id={formId} className="cent-form admin-exam-question-editor" onSubmit={save}>
      {error && <Notice tone="error" live="assertive">{error}</Notice>}
      <fieldset disabled={busy} className="admin-exam-question">
        <legend>دامنه تغییر</legend>
        <label className="cent-checkbox"><input type="radio" name="question-scope" checked={scope === 'copy'} onChange={() => setScope('copy')}/>ساخت سؤال جدید برای این آزمون</label>
        <label className="cent-checkbox"><input type="radio" name="question-scope" checked={scope === 'shared'} onChange={() => setScope('shared')}/>به‌روزرسانی سؤال مشترک در بانک</label>
        <p>{scope === 'copy' ? examId ? 'سؤال جدید فقط در همین آزمون جایگزین می‌شود. سؤال اصلی در بانک باقی می‌ماند.' : 'سؤال تازه در بانک ذخیره می‌شود. برای ثبت آن در این آزمون، پیش‌نویس را ذخیره کنید.' : 'همه آزمون‌های ساخته‌شده از بانک که به این سؤال ارجاع دارند، در شروع بعدی متن و پاسخ‌های به‌روز را دریافت می‌کنند. تلاش‌های شروع‌شده همان محتوای زمان شروع را نگه می‌دارند.'}</p>
      </fieldset>
      <QuestionImageField current={source.imageFile} selection={imageSelection} onChange={setImageSelection} disabled={busy}/>
      <label>متن سؤال<textarea dir="auto" required maxLength={8000} value={text} onChange={event => setText(event.target.value)} disabled={busy}/></label>
      {options.map((option, index) => <div className="admin-question-option" key={index}>
        <label>گزینه {number(index + 1)}<input dir="auto" required maxLength={1000} value={option} disabled={busy} onChange={event => setOptions(items => items.map((item, position) => position === index ? event.target.value : item))}/></label>
        {!fixedOptionCount && options.length > 3 && <AdminIconButton action="delete" label={`حذف گزینه ${number(index + 1)}`} disabled={busy} onClick={() => remove(index)}/>}
      </div>)}
      {!fixedOptionCount && <Button variant="secondary" disabled={busy} onClick={() => setOptions(items => [...items, ''])}>افزودن گزینه</Button>}
      <label>گزینه صحیح<select required value={answer ?? ''} disabled={busy} onChange={event => setAnswer(event.target.value === '' ? null : Number(event.target.value))}>
        <option value="">انتخاب گزینه صحیح</option>{options.map((_, index) => <option value={index} key={index}>{number(index + 1)}</option>)}
      </select></label>
      <label>توضیح پاسخ<textarea dir="auto" value={explanation} maxLength={8000} disabled={busy} onChange={event => setExplanation(event.target.value)}/></label>
    </form>}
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
      <AdminPagination data={remote.data} setPage={setPage}/>
      {!remote.data.items.length && <p>سؤالی با این کاربرد و موضوع پیدا نشد.</p>}
      {remote.data.items.map(row => {
        const added = selected.some(question => question.bankQuestionId === row.id)
        return <div className="admin-exam-bank-row" key={row.id}>
          <div><p dir="auto">{row.text}</p><small>{row.topic} · {row.active ? 'منتشرشده' : 'پیش‌نویس'}</small></div>
          <Button disabled={added || disabled} variant="secondary" size="small" onClick={() => onAdd(row)}>{added ? 'انتخاب‌شده' : 'افزودن به بخش'}</Button>
        </div>
      })}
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
    <form id={formId} className="cent-form admin-exam-template-editor" onSubmit={save}>
      <label>کاربرد آزمون<select value={kind} disabled={busy} onChange={event => {
        setKind(event.target.value as ExamKind); setEdited(null); setMessage(''); setError('')
      }}>{Object.entries(examKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <LoadState {...templates} retry={templates.reload}/>
      <LoadState {...directory} retry={directory.reload}/>
      {template && nextSubject && <Button variant="secondary" disabled={busy} onClick={() => update([...template.sections, {
        subjectId: nextSubject, topic: null, questionCount: 10, durationMinutes: 30,
      }])}><Plus size={16} aria-hidden="true"/>افزودن بخش</Button>}
      {message && <Notice live="polite">{message}</Notice>}
      {error && <Notice tone="error" live="assertive">{error}</Notice>}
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
    </form>
  </Dialog>
}
