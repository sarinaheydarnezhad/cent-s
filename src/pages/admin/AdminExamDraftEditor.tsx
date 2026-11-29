import { useCallback, useId, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, BookOpen, Plus } from 'lucide-react'
import { LoadState, useRemote } from '../../components/CentUI'
import { Dialog } from '../../components/Dialog'
import { Button, Notice } from '../../components/UI'
import { admin, type AdminQuestion } from '../../services/admin'
import { centRequest } from '../../services/cent'
import { AdminPagination } from './AdminList'
import { AdminIconButton } from './AdminUI'

const minimumOptions = 3
const maximumQuestions = 100
const number = (value: number) => value.toLocaleString('fa-IR')

export type DraftQuestion = {
  id: string
  bankQuestionId: string | null
  text: string
  options: string[]
  correctAnswer: number | null
  explanation: string
  figureSvg?: string
}

export type ExamDraft = { label: string; durationMinutes: number | null; questions: DraftQuestion[] }

export function ExamDraftPreview({ draft }: { draft: ExamDraft }) {
  return <div className="admin-exam-preview">
    <h3>{draft.label}</h3>
    <p>{number(draft.questions.length)} سؤال · {draft.durationMinutes === null ? 'بدون زمان تعیین‌شده' : `${number(draft.durationMinutes)} دقیقه`}</p>
    <ol className="admin-exam-preview-questions">{draft.questions.map(question => <li key={question.id}>
      <p dir="auto">{question.text}</p>
      {question.figureSvg && <img className="cent-question-figure" alt="شکل سؤال" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(question.figureSvg)}`}/>}
      <ol>{question.options.map((option, index) => <li key={index} dir="auto">{option}</li>)}</ol>
      <details><summary>پاسخ و توضیح</summary>
        {question.correctAnswer !== null && <p>گزینه {number(question.correctAnswer + 1)} · <bdi>{question.options[question.correctAnswer]}</bdi></p>}
        {question.explanation && <p dir="auto">{question.explanation}</p>}
      </details>
    </li>)}</ol>
  </div>
}

export function AdminExamDraftEditor({ initial, existing, close, saved }: {
  initial?: ExamDraft
  existing?: { id: string; revision: number }
  close: () => void
  saved: (id: string) => void
}) {
  const formId = useId()
  const [requestId] = useState(() => crypto.randomUUID())
  const [label, setLabel] = useState(initial?.label ?? '')
  const [duration, setDuration] = useState(initial?.durationMinutes?.toString() ?? '')
  const [questions, setQuestions] = useState<DraftQuestion[]>(initial?.questions ?? [])
  const [showBank, setShowBank] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function addQuestion(question?: AdminQuestion) {
    const id = crypto.randomUUID()
    setQuestions(items => {
      if (items.length >= maximumQuestions || (question && items.some(item => item.bankQuestionId === question.id))) return items
      return [...items, question
        ? { id, bankQuestionId: question.id, text: question.text, options: JSON.parse(question.optionsJson) as string[],
            correctAnswer: question.correctAnswer, explanation: question.explanation }
        : { id, bankQuestionId: null, text: '', options: ['', '', ''], correctAnswer: null, explanation: '' }]
    })
  }

  function updateQuestion(id: string, change: Partial<DraftQuestion>) {
    setQuestions(items => items.map(question => question.id === id ? { ...question, ...change } : question))
  }

  function moveQuestion(position: number, offset: number) {
    setQuestions(items => {
      const next = [...items]
      const target = position + offset
      ;[next[position], next[target]] = [next[target], next[position]]
      return next
    })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!questions.length) {
      setError('حداقل یک سؤال به آزمون اضافه کنید.')
      return
    }
    const invalid = questions.findIndex(q => !q.bankQuestionId &&
      (!q.text.trim() || q.options.some(option => !option.trim()) || q.correctAnswer === null))
    if (invalid !== -1) {
      setError(`متن، گزینه‌ها و پاسخ صحیح سؤال ${number(invalid + 1)} را کامل کنید.`)
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await centRequest<{ id: string }>('/admin/assessment-drafts' + (existing ? `/${encodeURIComponent(existing.id)}` : '/'), {
        method: existing ? 'PUT' : 'POST',
        body: JSON.stringify({
          requestId, revision: existing?.revision, label: label.trim(), durationMinutes: duration === '' ? null : Number(duration),
          questions: questions.map(q => q.bankQuestionId ? { id: q.id, bankQuestionId: q.bankQuestionId } : {
            id: q.id, text: q.text, options: q.options, correctAnswer: q.correctAnswer, explanation: q.explanation,
          }),
        }),
      })
      saved(result.id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیره آزمون انجام نشد.')
    } finally {
      setBusy(false)
    }
  }

  return <Dialog open title={existing ? 'ویرایش آزمون' : 'افزودن آزمون'} onClose={close} dismissible={!busy}
    actions={<><Button variant="secondary" disabled={busy} onClick={close}>انصراف</Button>
      <Button form={formId} type="submit" loading={busy}>ذخیره و مشاهده آزمون</Button></>}>
    <form id={formId} className="cent-form admin-exam-editor" onSubmit={save}>
      <label>عنوان آزمون<input data-dialog-initial required maxLength={120} value={label} onChange={event => setLabel(event.target.value)}/></label>
      <label>زمان به دقیقه (اختیاری)<input type="number" min={1} max={240} value={duration} onChange={event => setDuration(event.target.value)}/></label>
      <div className="admin-exam-editor-actions">
        <Button disabled={busy || questions.length >= maximumQuestions} onClick={() => addQuestion()}><Plus size={17} aria-hidden="true"/>افزودن سؤال دستی</Button>
        <Button variant="secondary" disabled={busy || (!showBank && questions.length >= maximumQuestions)} aria-expanded={showBank} onClick={() => setShowBank(value => !value)}>
          <BookOpen size={17} aria-hidden="true"/>{showBank ? 'بستن بانک سؤال' : 'انتخاب از بانک سؤال'}
        </Button>
      </div>
      {showBank && <ExamQuestionPicker selected={questions} onAdd={addQuestion} disabled={busy || questions.length >= maximumQuestions}/>}
      {questions.map((question, index) => <section className="admin-exam-question" key={question.id} aria-label={`سؤال ${number(index + 1)}`}>
        <div className="admin-exam-question-header">
          <h3>سؤال {number(index + 1)} · {question.bankQuestionId ? 'بانک سؤال' : 'دستی'}</h3>
          <div className="admin-row-actions">
            <AdminIconButton icon={ArrowUp} label={`جابه‌جایی سؤال ${number(index + 1)} به بالا`} disabled={busy || index === 0} onClick={() => moveQuestion(index, -1)}/>
            <AdminIconButton icon={ArrowDown} label={`جابه‌جایی سؤال ${number(index + 1)} به پایین`} disabled={busy || index === questions.length - 1} onClick={() => moveQuestion(index, 1)}/>
            <AdminIconButton action="delete" label={`حذف سؤال ${number(index + 1)} از آزمون`} disabled={busy} onClick={() => setQuestions(items => items.filter(item => item.id !== question.id))}/>
          </div>
        </div>
        {question.bankQuestionId ? <p dir="auto">{question.text}</p> : <ManualQuestionFields question={question} update={change => updateQuestion(question.id, change)}/>}
      </section>)}
      {error && <Notice tone="error" live="assertive">{error}</Notice>}
    </form>
  </Dialog>
}

function ManualQuestionFields({ question, update }: { question: DraftQuestion; update: (change: Partial<DraftQuestion>) => void }) {
  return <>
    <label>متن سؤال<textarea required maxLength={8000} dir="auto" value={question.text} onChange={event => update({ text: event.target.value })}/></label>
    {question.options.map((option, index) => <div className="admin-question-option" key={index}>
      <label>گزینه {number(index + 1)}<input required maxLength={1000} dir="auto" value={option} onChange={event => {
        const value = event.target.value
        update({ options: question.options.map((text, position) => position === index ? value : text) })
      }}/></label>
      {question.options.length > minimumOptions && <AdminIconButton action="delete" label={`حذف گزینه ${number(index + 1)}`} onClick={() => {
        const answer = question.correctAnswer
        update({
          options: question.options.filter((_, position) => position !== index),
          correctAnswer: answer === index ? null : answer !== null && answer > index ? answer - 1 : answer,
        })
      }}/>}
    </div>)}
    <Button variant="secondary" onClick={() => update({ options: [...question.options, ''] })}><Plus size={17} aria-hidden="true"/>افزودن گزینه</Button>
    <label>گزینه صحیح<select required value={question.correctAnswer ?? ''} onChange={event => update({ correctAnswer: event.target.value === '' ? null : Number(event.target.value) })}>
      <option value="">انتخاب گزینه صحیح</option>
      {question.options.map((_, index) => <option key={index} value={index}>{number(index + 1)}</option>)}
    </select></label>
    <label>توضیح پاسخ (اختیاری)<textarea maxLength={8000} dir="auto" value={question.explanation} onChange={event => update({ explanation: event.target.value })}/></label>
  </>
}

function ExamQuestionPicker({ selected, onAdd, disabled }: {
  selected: DraftQuestion[]
  onAdd: (row: AdminQuestion) => void
  disabled: boolean
}) {
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const load = useCallback(() => admin.list<AdminQuestion>('question-bank', page, search, '', 10), [page, search])
  const remote = useRemote(load)
  return <section className="admin-exam-question" aria-label="انتخاب سؤال از بانک">
    <label>جست‌وجو در بانک سؤال<input type="search" value={filter} maxLength={120} onChange={event => setFilter(event.target.value)} onKeyDown={event => {
      if (event.key === 'Enter') {
        event.preventDefault()
        setSearch(filter.trim())
        setPage(1)
      }
    }}/></label>
    <Button variant="secondary" onClick={() => { setSearch(filter.trim()); setPage(1) }}>جست‌وجو در بانک</Button>
    <LoadState {...remote} retry={remote.reload}/>
    {remote.data && <>
      {!remote.data.items.length && <p>سؤالی پیدا نشد.</p>}
      {remote.data.items.map(row => {
        const added = selected.some(question => question.bankQuestionId === row.id)
        return <div className="admin-exam-bank-row" key={row.id}>
          <div><p dir="auto">{row.text}</p><small>{row.topic} · {row.active ? 'منتشرشده' : 'پیش‌نویس'}</small></div>
          <Button disabled={added || disabled} variant="secondary" size="small" onClick={() => onAdd(row)}>{added ? 'اضافه شده' : 'افزودن به آزمون'}</Button>
        </div>
      })}
      <AdminPagination data={remote.data} setPage={setPage}/>
    </>}
  </section>
}
