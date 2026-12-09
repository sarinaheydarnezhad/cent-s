import { useState, type FormEvent } from 'react'
import { Download, FileUp, Plus } from 'lucide-react'
import { LoadState, useRemote } from '../../components/CentUI'
import { Dialog } from '../../components/Dialog'
import { Button, Notice } from '../../components/UI'
import { cent, centRequest } from '../../services/cent'
import { examKinds } from '../../services/mock-exams'
import { questionImageInput, type AdminQuestion, type ImageSelection } from '../../services/admin'
import { AdminList, AdminPagination } from './AdminList'
import { AdminRecordActions } from './AdminRecordActions'
import { AdminIconButton, AdminPageHeader } from './AdminUI'
import { PreviewQuestions } from './AdminExamDraftEditor'
import { QuestionImageField } from './QuestionImageField'

const minimumOptions = 3
const kinds = { ...examKinds, practice: 'تمرین' }
const number = (value: number) => value.toLocaleString('fa-IR')
const kindLabels: Record<AdminQuestion['kind'], string> = { ...kinds, both: 'تعیین سطح و آزمون شبیه‌ساز', practice: 'تمرین', 'package-only': 'نسخه محتوا' }
const questionTypes = Object.entries(kindLabels)
type Editor = Omit<AdminQuestion, 'optionsJson' | 'correctAnswer' | 'kind'> & { kind: AdminQuestion['kind'] | ''; options: string[]; correctAnswer: number | null; isCopy?: boolean }
type ImportResult = { inserted: number; alreadyImported: number; questions: AdminQuestion[]; errors: { row: number; message: string }[] }

export function AdminQuestionsPage() {
  const directory = useRemote(cent.coursesWithTopics)
  const [question, setQuestion] = useState<Editor | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const [revision, setRevision] = useState(0)
  const [importing, setImporting] = useState(false)
  const [preview, setPreview] = useState<AdminQuestion[] | null>(null)
  const [previewPage, setPreviewPage] = useState(1)
  const [imageSelection, setImageSelection] = useState<ImageSelection>(undefined)
  const readonly = question?.managedByRelease === true
  const previewSize = 10
  const page = Math.min(previewPage, Math.max(1, Math.ceil((preview?.length ?? 0) / previewSize)))

  function open(row?: AdminQuestion, copy = false) {
    setMessage('')
    setProblem('')
    setImageSelection(undefined)
    if (!row) {
      setQuestion({
        id: crypto.randomUUID(), subject: '', topic: '', topicId: null, difficulty: 'medium',
        text: '', options: ['', '', ''], correctAnswer: null, explanation: '', kind: '',
        active: false, managedByRelease: false,
      })
      return
    }
    const { optionsJson, ...fields } = row
    const options = JSON.parse(optionsJson) as string[]
    if (copy || !row.managedByRelease) {
      while (options.length < minimumOptions) options.push('')
    }
    setQuestion({
      ...fields, options,
      kind: copy || !row.managedByRelease ? (Object.hasOwn(kinds, row.kind) ? row.kind : '') : row.kind,
      ...(copy ? {
        id: crypto.randomUUID(), active: false, managedByRelease: false, isCopy: true,
      } : {}),
    })
  }

  function removeOption(index: number) {
    setQuestion(current => {
      if (!current || current.options.length <= minimumOptions) return current
      const answer = current.correctAnswer
      return {
        ...current, options: current.options.filter((_, position) => position !== index),
        correctAnswer: answer === index ? null : answer !== null && answer > index ? answer - 1 : answer,
      }
    })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question || busy || (readonly ? imageSelection === undefined : !Object.hasOwn(kinds, question.kind))) return
    const options = question.options.map(option => option.trim())
    if (!readonly && (options.length < minimumOptions || options.some(option => !option) || question.correctAnswer === null)) {
      setProblem('حداقل سه گزینه غیرخالی وارد کنید و گزینه صحیح را مشخص کنید.')
      return
    }
    setBusy(true)
    setProblem('')
    try {
      const { id, subject, topic, topicId, difficulty, text, correctAnswer, explanation, kind, active } = question
      const image = await questionImageInput(imageSelection) ?? (question.isCopy && question.imageFile ? { dataUrl: question.imageFile } : undefined)
      const result = await centRequest<{ id: string; imageFile?: string | null }>(`/admin/questions/${id}${readonly ? '/image' : ''}`, {
        method: 'PUT',
        body: JSON.stringify(readonly ? image : { subject, topic: topicId ? undefined : topic, topicId, difficulty, text, options, correctAnswer, explanation, kind, active, image }),
      })
      setPreview(items => items?.map(item => item.id === id
        ? readonly ? { ...item, imageFile: result.imageFile }
          : { ...item, subject, topic, topicId, difficulty, text, optionsJson: JSON.stringify(options), correctAnswer: correctAnswer!, explanation, kind: kind as AdminQuestion['kind'], active, imageFile: result.imageFile }
        : item) ?? null)
      setQuestion(null)
      setRevision(value => value + 1)
      setMessage('سؤال ذخیره شد.')
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'ذخیره انجام نشد.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    {message && <Notice live="polite">{message}</Notice>}
    {preview ? <>
      <AdminPageHeader title="پیش‌نمایش سؤال‌های واردشده" action={<Button variant="secondary" onClick={() => { setPreview(null); setMessage('') }}>بازگشت به بانک سؤال</Button>}/>
      {preview.length === 0 && <p>سؤالی در این پیش‌نمایش باقی نمانده است.</p>}
      {preview.slice((page - 1) * previewSize, page * previewSize).map(row => <section key={row.id} className="admin-panel admin-review-section">
            <header className="admin-exam-question-header">
              <span>{row.topic} · <bdi>{row.subject}</bdi> · {kindLabels[row.kind]} · {row.active ? 'منتشرشده' : 'پیش‌نویس'}</span>
              <div className="admin-row-actions">
                <AdminIconButton action="edit" label="ویرایش سؤال" onClick={() => open(row)}/>
                <AdminRecordActions label="سؤال" path={`/admin/questions/${row.id}`} afterChange={() => {
                  setPreview(items => items?.filter(item => item.id !== row.id) ?? null)
                  setMessage('سؤال حذف شد.')
                }}/>
              </div>
            </header>
            <PreviewQuestions questions={[{ ...row, bankQuestionId: row.id, options: JSON.parse(row.optionsJson) as string[] }]}/>
      </section>)}
      {preview.length > previewSize && <AdminPagination data={{ total: preview.length, page, pageSize: previewSize }} setPage={setPreviewPage}/>}
    </> : <AdminList<AdminQuestion>
      key={revision}
      path="question-bank"
      title="بانک سؤال"
      description="سؤال‌های دستی قابل ویرایش‌اند. برای تغییر متن و گزینه‌های سؤال نسخه‌دار، یک پیش‌نویس جداگانه بسازید."
      filters={[[ 'published', 'منتشرشده' ], ['draft', 'پیش‌نویس']]}
      questionTypes={questionTypes}
      columns={['سؤال', 'موضوع', 'کاربرد', 'وضعیت', 'مدیریت', 'جزئیات']}
      action={<div className="admin-actions"><Button variant="secondary" onClick={() => setImporting(true)}><FileUp size={17} aria-hidden="true"/>ورود از اکسل</Button>
        <Button onClick={() => open()}><Plus size={17} aria-hidden="true"/>پیش‌نویس سؤال</Button></div>}
      row={(row, reload) => {
        const imageType = row.imageFile?.match(/^data:image\/(png|jpeg);base64,/)?.[1]
        return <tr key={row.id}>
          <td className="admin-question-text">{row.text}</td>
          <td>{row.topic}</td>
          <td>{kindLabels[row.kind]}</td>
          <td>{row.active ? 'منتشرشده' : 'پیش‌نویس'}</td>
          <td>{row.managedByRelease ? 'نسخه محتوا' : 'دستی'}</td>
          <td className="admin-action-cell"><div className="admin-row-actions">
            {imageType && row.imageFile && <a className="admin-icon-button" href={row.imageFile}
              download={`question-${row.id}.${imageType === 'jpeg' ? 'jpg' : 'png'}`}
              aria-label="دانلود تصویر سؤال" title="دانلود تصویر سؤال"><Download aria-hidden="true" size={17}/></a>}
            {row.managedByRelease ? <>
              <AdminIconButton action="view" label="مشاهده سؤال" onClick={() => open(row)}/>
              <AdminIconButton action="edit" label="ویرایش متن و گزینه‌ها در پیش‌نویس جداگانه" onClick={() => open(row, true)}/>
            </> :
              <AdminIconButton action="edit" label="ویرایش سؤال" onClick={() => open(row)}/>
            }
            <AdminRecordActions label="سؤال" path={`/admin/questions/${row.id}`} afterChange={reload}/>
          </div></td>
        </tr>
      }}
    />}
    {importing && <QuestionImportDialog courses={directory.data?.courses.filter(course => course.active) ?? []}
      close={() => setImporting(false)} imported={result => {
        setImporting(false)
        setPreview(result.questions)
        setPreviewPage(1)
        setMessage(`${number(result.inserted)} سؤال وارد شد.${result.alreadyImported ? ` ${number(result.alreadyImported)} سؤال قبلاً وارد شده بود.` : ''}`)
      }}/>}
    <Dialog open={!!question} title={readonly ? 'سؤال نسخه‌دار و تصویر آن' : question?.isCopy ? 'پیش‌نویس جداگانه سؤال' : 'ویرایش سؤال'} onClose={() => setQuestion(null)} dismissible={!busy}>
      {question && <form className="cent-form" onSubmit={save}>
        <label>متن سؤال<textarea required maxLength={8000} readOnly={readonly} value={question.text} onChange={e => setQuestion({ ...question, text: e.target.value })}/></label>
        <QuestionImageField current={question.imageFile} selection={imageSelection} onChange={setImageSelection} disabled={busy}/>
        <LoadState {...directory} retry={directory.reload}/>
        <label>درس<select required disabled={readonly || directory.busy} value={question.subject} onChange={e => setQuestion({ ...question, subject: e.target.value, topicId: null, topic: '' })}>
          <option value="" disabled>انتخاب درس</option>
          {directory.data?.courses.filter(course => course.active || course.code === question.subject)
            .map(course => <option value={course.code} key={course.code}>{course.title}</option>)}
          {question.subject && !directory.data?.courses.some(course => course.code === question.subject) &&
            <option value={question.subject}>{question.subject}</option>}
        </select></label>
        {question.subject && <label>مبحث درس<select disabled={readonly || directory.busy} value={question.topicId ?? ''} onChange={e => {
          const topic = directory.data?.topics?.find(item => item.id === e.target.value)
          setQuestion({ ...question, topicId: topic?.id ?? null, topic: topic?.title ?? question.topic })
        }}>
          <option value="">موضوع متنی</option>
          {directory.data?.topics?.filter(topic => topic.courseCode === question.subject)
            .map(topic => <option value={topic.id} key={topic.id}>{topic.title}</option>)}
          {question.topicId && !directory.data?.topics?.some(topic => topic.id === question.topicId) &&
            <option value={question.topicId}>{question.topic}</option>}
        </select></label>}
        {!question.topicId && <label>موضوع (اختیاری)<input maxLength={500} readOnly={readonly} value={question.topic} onChange={e => setQuestion({ ...question, topic: e.target.value })}/></label>}
        <label>سختی<select disabled={readonly} value={question.difficulty} onChange={e => setQuestion({ ...question, difficulty: e.target.value as AdminQuestion['difficulty'] })}>
          <option value="easy">آسان</option><option value="medium">متوسط</option><option value="hard">سخت</option>
        </select></label>
        <label>کاربرد سؤال<select required disabled={readonly} value={question.kind} onChange={e => setQuestion({ ...question, kind: e.target.value as keyof typeof kinds })}>
          {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          {!readonly && <option value="" disabled>انتخاب کاربرد سؤال</option>}
          {readonly && question.kind && !Object.hasOwn(kinds, question.kind) && <option value={question.kind}>{kindLabels[question.kind]}</option>}
        </select></label>
        {question.options.map((option, index) => <div className="admin-question-option" key={index}>
          <label>گزینه {number(index + 1)}<input required maxLength={1000} readOnly={readonly} value={option} onChange={e => {
            const value = e.target.value
            setQuestion({ ...question, options: question.options.map((item, position) => position === index ? value : item) })
          }}/></label>
          {!readonly && question.options.length > minimumOptions && <AdminIconButton action="delete" label={`حذف گزینه ${number(index + 1)}`} onClick={() => removeOption(index)}/>}
        </div>)}
        {!readonly && <Button type="button" variant="secondary" onClick={() => setQuestion({ ...question, options: [...question.options, ''] })}>
          <Plus size={17} aria-hidden="true"/>افزودن گزینه
        </Button>}
        <label>گزینه صحیح<select required disabled={readonly} value={question.correctAnswer ?? ''} onChange={e => setQuestion({ ...question, correctAnswer: e.target.value === '' ? null : Number(e.target.value) })}>
          <option value="">انتخاب گزینه صحیح</option>
          {question.options.map((_, index) => <option value={index} key={index}>{number(index + 1)}</option>)}
        </select></label>
        <label>توضیح پاسخ<textarea maxLength={8000} readOnly={readonly} value={question.explanation} onChange={e => setQuestion({ ...question, explanation: e.target.value })}/></label>
        {!readonly && <>
          <label className="cent-checkbox"><input type="checkbox" checked={question.active} onChange={e => setQuestion({ ...question, active: e.target.checked })}/>منتشرشده</label>
        </>}
        {problem && <Notice tone="error" live="assertive">{problem}</Notice>}
        <Button type="submit" disabled={readonly ? imageSelection === undefined : directory.busy || !!directory.error || !question.subject}
          loading={busy}>{readonly ? 'ذخیره تصویر' : 'ذخیره سؤال'}</Button>
      </form>}
    </Dialog>
  </>
}

function QuestionImportDialog({ courses, close, imported }: { courses: { code: string; title: string }[]; close: () => void; imported: (result: ImportResult) => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [errors, setErrors] = useState<ImportResult['errors']>([])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || busy) return
    setProblem(''); setErrors([])
    if (!file.name.toLowerCase().endsWith('.xlsx') || file.size === 0 || file.size > 4 * 1024 * 1024) {
      setProblem('یک فایل xlsx با حجم حداکثر ۴ مگابایت انتخاب کنید.')
      return
    }
    setBusy(true)
    try {
      const body = new FormData()
      body.set('file', file)
      const result = await centRequest<ImportResult>('/admin/questions/import', { method: 'POST', body })
      if (result.errors.length) setErrors(result.errors)
      else imported(result)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'ورود سؤال‌ها انجام نشد.')
    } finally { setBusy(false) }
  }
  return <Dialog open title="ورود گروهی سؤال از اکسل" onClose={close} dismissible={!busy}>
    <form className="cent-form" onSubmit={submit}>
      <a className="button button-secondary" href={`${import.meta.env.BASE_URL}templates/question-bank-sample.xlsx`} download>
        <Download size={17} aria-hidden="true"/>دانلود فایل نمونه
      </a>
      <p>هر سطر برگه <bdi>Questions</bdi> یک سؤال است. سطرهای نمونه را با سؤال‌های خودتان جایگزین کنید. ستون‌های <bdi>topic</bdi> و <bdi>topic_id</bdi> اختیاری‌اند. حداکثر ۵۰۰ سؤال در هر فایل.</p>
      <p>برای تصویر اختیاری، یک فایل PNG یا JPEG حداکثر ۱ مگابایتی را با گزینه <bdi>Place over Cells</bdi> روی سلول ستون <bdi>image</bdi> در سطر همان سؤال قرار دهید.</p>
      {courses.length > 0 && <details><summary>کدهای درس برای ستون <bdi>subject</bdi></summary>
        <ul>{courses.map(course => <li key={course.code}>{course.title} · <code>{course.code}</code></li>)}</ul></details>}
      <label>فایل اکسل<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required disabled={busy}
        onChange={event => { setFile(event.target.files?.[0] ?? null); setProblem(''); setErrors([]) }}/></label>
      {problem && <Notice tone="error" live="assertive">{problem}</Notice>}
      {errors.length > 0 && <Notice tone="error" live="assertive" title="هیچ سؤالی وارد نشد. سطرهای زیر را اصلاح کنید.">
        <ul>{errors.map(error => <li key={error.row}>سطر {number(error.row)} · {error.message}</li>)}</ul>
      </Notice>}
      <Button type="submit" disabled={!file} loading={busy}>ورود و نمایش سؤال‌ها</Button>
    </form>
  </Dialog>
}
