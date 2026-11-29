import { useId, useState, type FormEvent } from 'react'
import { Ban, RotateCcw } from 'lucide-react'
import { Dialog } from '../../components/Dialog'
import { Button, Notice } from '../../components/UI'
import { centRequest } from '../../services/cent'
import { AdminIconButton } from './AdminUI'

type Field = { name: string; label: string } & (
  | { type?: 'text'; value: string; maxLength?: number; required?: boolean }
  | { type: 'number'; value: number; min?: number; max?: number; step?: number | 'any'; multiplier?: number }
  | { type: 'checkbox'; value: boolean }
  | { type: 'datetime-local'; value: string | null }
)

function localDate(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replace(/:00$/, '')
}

export function AdminRecordActions({ label, path, fields, deletePath = path, deleteLabel = 'حذف', deleteDescription, removeMethod = 'DELETE', afterChange }: {
  label: string; path: string; fields?: Field[]; deletePath?: string; deleteLabel?: string; deleteDescription?: string; removeMethod?: 'DELETE' | 'POST'; afterChange: () => void
}) {
  const formId = useId()
  const [mode, setMode] = useState<'edit' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState('')
  function open(next: 'edit' | 'delete') { setProblem(''); setMode(next) }

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    const form = event && new FormData(event.currentTarget)
    setBusy(true)
    setProblem('')
    try {
      if (mode === 'edit' && form && fields) {
        const body = Object.fromEntries(fields.map(field => {
          const value = String(form.get(field.name) ?? '')
          if (field.type === 'checkbox') return [field.name, form.has(field.name)]
          if (field.type === 'number') return [field.name, Math.round(Number(value) * (field.multiplier ?? 1))]
          if (field.type === 'datetime-local') return [field.name, field.value && localDate(field.value) === value ? field.value : new Date(value).toISOString()]
          return [field.name, value.trim()]
        }))
        await centRequest(path, { method: 'PUT', body: JSON.stringify(body) })
      } else if (mode === 'delete') {
        await centRequest(deletePath, { method: removeMethod })
      }
      setMode(null)
      afterChange()
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'عملیات انجام نشد. دوباره تلاش کنید.')
    } finally { setBusy(false) }
  }

  return <>
    {fields && <AdminIconButton action="edit" label={`ویرایش ${label}`} onClick={() => open('edit')}/>}
    {deletePath && <AdminIconButton action="delete" icon={removeMethod === 'POST' ? Ban : deleteLabel === 'بازنشانی' ? RotateCcw : undefined} label={`${deleteLabel} ${label}`} onClick={() => open('delete')}/>}
    <Dialog open={mode !== null} title={`${mode === 'delete' ? deleteLabel : 'ویرایش'} ${label}`} onClose={() => setMode(null)} dismissible={!busy}
    description={mode === 'delete' ? deleteDescription || 'آیا از حذف این مورد مطمئن هستید؟' : undefined}
    actions={<><Button variant="secondary" data-dialog-initial disabled={busy} onClick={() => setMode(null)}>انصراف</Button>
      {mode === 'edit' ? <Button type="submit" form={formId} loading={busy}>ذخیره</Button> : <Button variant="destructive" loading={busy} onClick={() => void submit()}>{deleteLabel}</Button>}</>}>
    {mode === 'edit' && <form id={formId} className="cent-form" onSubmit={submit}>
      {fields?.map(field => <label key={field.name} className={field.type === 'checkbox' ? 'cent-checkbox' : undefined}>
        {field.type === 'checkbox' ? <><input type="checkbox" name={field.name} defaultChecked={field.value}/>{field.label}</> : <>{field.label}
          {field.type === 'number' ? <input type="number" name={field.name} defaultValue={field.value} min={field.min} max={field.max} step={field.step ?? 1} required/>
            : field.type === 'datetime-local' ? <input type="datetime-local" name={field.name} defaultValue={localDate(field.value)} step={1} required/>
            : <input name={field.name} defaultValue={field.value} maxLength={field.maxLength} required={field.required ?? true}/>}</>}
      </label>)}
    </form>}
    {problem && <Notice tone="error" live="assertive">{problem}</Notice>}
    </Dialog>
  </>
}
