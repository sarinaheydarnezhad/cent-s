import { useEffect, useRef, useState } from 'react'
import { QuestionFigure } from '../../components/QuestionFigure'
import { Button, Notice } from '../../components/UI'
import type { ImageSelection } from '../../services/admin'

const maxBytes = 1024 * 1024
const imageTypes = ['image/png', 'image/jpeg']

export function QuestionImageField({ current, selection, onChange, disabled }: {
  current?: string | null
  selection: ImageSelection
  onChange: (selection: ImageSelection) => void
  disabled: boolean
}) {
  const preview = useRef<HTMLImageElement>(null)
  const [problem, setProblem] = useState('')
  useEffect(() => {
    if (!selection || !preview.current) return
    const url = URL.createObjectURL(selection)
    preview.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [selection])
  const hasAttachment = !!selection || selection === undefined && !!current

  return <fieldset className="admin-exam-question" disabled={disabled}>
    <legend>تصویر سؤال</legend>
    {selection ? <img ref={preview} className="cent-question-figure" alt="پیش‌نمایش تصویر سؤال"/>
      : selection === undefined && <QuestionFigure imageFile={current}/>}
    <label>{hasAttachment ? 'انتخاب تصویر جایگزین' : 'افزودن تصویر'} (PNG یا JPEG، حداکثر ۱ مگابایت)
      <input type="file" accept="image/png,image/jpeg" onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        if (!imageTypes.includes(file.type) || file.size === 0 || file.size > maxBytes) {
          setProblem('یک تصویر PNG یا JPEG با حجم حداکثر ۱ مگابایت انتخاب کنید.')
          return
        }
        setProblem('')
        onChange(file)
      }}/>
    </label>
    <div className="admin-actions">
      {hasAttachment && <Button variant="secondary" type="button" onClick={() => { setProblem(''); onChange(null) }}>حذف تصویر</Button>}
      {selection !== undefined && <Button variant="secondary" type="button" onClick={() => { setProblem(''); onChange(undefined) }}>لغو تغییر تصویر</Button>}
    </div>
    {selection && <p dir="auto">{selection.name}</p>}
    {problem && <Notice tone="error" live="polite">{problem}</Notice>}
  </fieldset>
}
