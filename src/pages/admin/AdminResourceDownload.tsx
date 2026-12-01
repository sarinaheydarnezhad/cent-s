import { useEffect, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import { Button, Notice } from '../../components/UI'
import { centRequest, type OriginalLessonFile } from '../../services/cent'
import type { AdminResource } from '../../services/admin'

export function AdminResourceDownload({ resource, original }: { resource: AdminResource; original?: OriginalLessonFile | null }) {
  const pending = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => pending.current?.abort(), [])

  async function download() {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      const file = await centRequest<Blob>(`/admin/resources/${encodeURIComponent(resource.id)}/download`, { asBlob: true, signal: controller.signal })
      if (controller.signal.aborted) return
      const name = resource.title.replace(/[<>:"/\\|?*]/g, '-').trim() || 'resource'
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = original?.name || `${name}.${resource.sourceId ? 'html' : 'zip'}`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'دانلود انجام نشد.')
    } finally {
      pending.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <>
    <Button variant="secondary" loading={busy} onClick={() => void download()}>
      <Download size={17} aria-hidden="true"/>{original ? 'دانلود فایل اصلی' : resource.sourceId ? 'دانلود فایل HTML' : 'دانلود صفحات (ZIP)'}
    </Button>
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
  </>
}
