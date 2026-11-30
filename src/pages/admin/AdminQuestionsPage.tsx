import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { LoadState, useRemote } from '../../components/CentUI'
import { Dialog } from '../../components/Dialog'
import { Button, Notice } from '../../components/UI'
import { cent, centRequest } from '../../services/cent'
import { examKinds as kinds } from '../../services/mock-exams'
import type { AdminQuestion } from '../../services/admin'
import { AdminList } from './AdminList'
import { AdminRecordActions } from './AdminRecordActions'
import { AdminIconButton } from './AdminUI'

const minimumOptions = 3
const number = (value: number) => value.toLocaleString('fa-IR')
const kindLabels: Record<AdminQuestion['kind'], string> = { ...kinds, both: 'تعیین سطح و آزمون شبیه‌ساز', practice: 'تمرین', 'package-only': 'نسخه محتوا' }
type Editor = Omit<AdminQuestion, 'optionsJson' | 'correctAnswer' | 'kind'> & { kind: AdminQuestion['kind'] | ''; options: string[]; correctAnswer: number | null; isCopy?: boolean }

export function AdminQuestionsPage() {
  const directory = useRemote(cent.coursesWithTopics)
  const [question, setQuestion] = useState<Editor | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const [revision, setRevision] = useState(0)
  const readonly = question?.managedByRelease === true

  function open(row?: AdminQuestion, copy = false) {
    setMessage('')
    setProblem('')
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
    if (!question || readonly || busy || !Object.hasOwn(kinds, question.kind)) return
    const options = question.options.map(option => option.trim())
    if (options.length < minimumOptions || options.some(option => !option) || question.correctAnswer === null) {
      setProblem('حداقل سه گزینه غیرخالی وارد کنید و گزینه صحیح را مشخص کنید.')
      return
    }
    setBusy(true)
    setProblem('')
    try {
      const { id, subject, topic, topicId, difficulty, text, correctAnswer, explanation, kind, active } = question
      await centRequest(`/admin/questions/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ subject, topic: topicId ? undefined : topic, topicId, difficulty, text, options, correctAnswer, explanation, kind, active }),
      })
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
    <AdminList<AdminQuestion>
      key={revision}
      path="question-bank"
      title="بانک سؤال"
      description="سؤال‌های دستی قابل ویرایش‌اند. برای تغییر متن و گزینه‌های سؤال نسخه‌دار، یک پیش‌نویس جداگانه بسازید."
      filters={[[ 'published', 'منتشرشده' ], ['draft', 'پیش‌نویس']]}
      columns={['سؤال', 'موضوع', 'کاربرد', 'وضعیت', 'مدیریت', 'جزئیات']}
      action={<Button onClick={() => open()}><Plus size={17} aria-hidden="true"/>پیش‌نویس سؤال</Button>}
      row={(row, reload) => <tr key={row.id}>
        <td className="admin-question-text">{row.text}</td>
        <td>{row.topic}</td>
        <td>{kindLabels[row.kind]}</td>
        <td>{row.active ? 'منتشرشده' : 'پیش‌نویس'}</td>
        <td>{row.managedByRelease ? 'نسخه محتوا' : 'دستی'}</td>
        <td className="admin-action-cell"><div className="admin-row-actions">
          {row.managedByRelease ? <>
            <AdminIconButton action="view" label="مشاهده سؤال" onClick={() => open(row)}/>
            <AdminIconButton action="edit" label="ویرایش متن و گزینه‌ها در پیش‌نویس جداگانه" onClick={() => open(row, true)}/>
          </> :
            <AdminIconButton action="edit" label="ویرایش سؤال" onClick={() => open(row)}/>
          }
          <AdminRecordActions label="سؤال" path={`/admin/questions/${row.id}`} afterChange={reload}/>
        </div></td>
      </tr>}
    />
    <Dialog open={!!question} title={readonly ? 'مشاهده سؤال نسخه‌دار' : question?.isCopy ? 'پیش‌نویس جداگانه سؤال' : 'ویرایش سؤال'} onClose={() => setQuestion(null)} dismissible={!busy}>
      {question && <form className="cent-form" onSubmit={save}>
        <label>متن سؤال<textarea required maxLength={8000} readOnly={readonly} value={question.text} onChange={e => setQuestion({ ...question, text: e.target.value })}/></label>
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
        {!question.topicId && <label>موضوع<input required maxLength={500} readOnly={readonly} value={question.topic} onChange={e => setQuestion({ ...question, topic: e.target.value })}/></label>}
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
          {problem && <Notice tone="error" live="assertive">{problem}</Notice>}
          <Button type="submit" disabled={directory.busy || !!directory.error || !question.subject} loading={busy}>ذخیره سؤال</Button>
        </>}
      </form>}
    </Dialog>
  </>
}
