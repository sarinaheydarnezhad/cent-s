import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { cent, type StudyNote, type SourceSection } from '../services/cent'
import { useAppState } from '../state/AppState'
import { useRemote } from '../components/CentUI'
import { ReaderExperience } from '../components/ReaderExperience'

function hasDraft(key: string) { try { return !!localStorage.getItem(key) } catch { return false } }
function clearDraft(key: string) { try { localStorage.removeItem(key) } catch { /* The editor can still start a note. */ } }

export function StudyReader() {
  const { id = '' } = useParams()
  return <Reader key={id} id={id}/>
}
function Reader({ id }: { id: string }) {
  const fetcher = useCallback(() => cent.document(id), [id])
  const remote = useRemote(fetcher)
  const { user } = useAppState()
  const [params] = useSearchParams()
  const [sourceSections, setSourceSections] = useState<SourceSection[]>([])
  const [sectionContent, setSectionContent] = useState<SourceSection | null>(null)
  const [page, setPage] = useState(0)
  const [zoomOverride, setZoomOverride] = useState<number>()
  const [notes, setNotes] = useState<StudyNote[]>([])
  const [reattaching, setReattaching] = useState(false)
  const [editing, setEditing] = useState<StudyNote | null>(null)
  const [draft, setDraft] = useState('')
  const [anchorY, setAnchorY] = useState(0.15)
  const [notePosition, setNotePosition] = useState<{ page: number; y: number } | null>(null)
  const [anchorJson, setAnchorJson] = useState<string | null>(null)
  const [saveState, setSaveState] = useState('')
  const [saving, setSaving] = useState(false)
  const [pageBusy, setPageBusy] = useState(false)
  const [pageError, setPageError] = useState('')
  const [retryPage, setRetryPage] = useState(0)
  const [notesOpen, setNotesOpen] = useState(true)
  const [hidden, setHidden] = useState(document.hidden)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pendingNoteAnchor = useRef<{ page: number; y: number } | null>(null)
  const initializedLesson = useRef(false)
  const pendingProgressSave = useRef<(() => void) | null>(null)
  const newNoteId = useRef<string>(crypto.randomUUID())
  const pageStage = useRef<HTMLDivElement>(null)
  const draftKeyPrefix = `cent:draft:${user?.id}:${id}:`
  const draftKey = draftKeyPrefix + page
  const dirty = draft.trim().length > 0 && (draft !== editing?.body || anchorJson !== (editing?.anchorJson ?? null) || anchorY !== editing?.anchorY)

  useEffect(() => {
    if (!remote.data) return
    const data = remote.data
    let active = true
    const requested = Number(params.get('page'))
    void Promise.resolve().then(() => { if (!active) return
      if (!initializedLesson.current) {
        initializedLesson.current = true
        if (data.originalFile?.format === 'pdf' && window.matchMedia('(max-width:760px)').matches) setNotesOpen(false)
      }
      setPage(Number.isInteger(requested) && requested >= 1 && requested <= data.document.pageCount ? requested : data.progress?.lastPage || 1)
      setNotes(data.notes)
    })
    return () => { active = false }
  }, [remote.data, params])

  useEffect(() => {
    if (!page) return
    let active = true
    void Promise.resolve().then(() => { if (!active) return
      const anchor = pendingNoteAnchor.current
      pendingNoteAnchor.current = null
      newNoteId.current = crypto.randomUUID()
      setEditing(null); setReattaching(false); setAnchorJson(null); setAnchorY(0.15); setSaveState('')
      if (anchor?.page === page) {
        setAnchorY(anchor.y); setDraft('')
        return
      }
      try {
        const raw = localStorage.getItem(draftKey) || ''
        let saved: { body?: string; anchorJson?: string | null; anchorY?: number; id?: string; editing?: StudyNote | null } | null = null
        try { const parsed = JSON.parse(raw); if (parsed?.version === 2) saved = parsed } catch { /* Legacy plain text draft. */ }
        setDraft(saved?.body ?? raw)
        if (saved) { setAnchorJson(saved.anchorJson ?? null); setAnchorY(saved.anchorY ?? 0.15); setEditing(saved.editing ?? null); newNoteId.current = saved.id || crypto.randomUUID() }
      } catch { setDraft('') }
    })
    return () => { active = false }
  }, [draftKey, page])

  useEffect(() => {
    const handle = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = '' } }
    const visibility = () => setHidden(document.hidden)
    window.addEventListener('beforeunload', handle); document.addEventListener('visibilitychange', visibility)
    return () => { window.removeEventListener('beforeunload', handle); document.removeEventListener('visibilitychange', visibility) }
  }, [dirty])

  const watermark = remote.data?.watermark
  const sourceId = remote.data?.document.sourceId
  const originalFile = remote.data?.originalFile
  const isHtml = originalFile?.format === 'html'
  const isPdf = originalFile?.format === 'pdf'
  const defaultZoom = isHtml && window.matchMedia('(min-width: 1200px)').matches ? 75 : 100
  const zoom = zoomOverride ?? defaultZoom
  const setZoom = (update: (value: number) => number) => setZoomOverride(value => update(value ?? defaultZoom))
  useEffect(() => {
    if (!sourceId || originalFile) return
    let disposed = false
    void Promise.resolve().then(async () => {
      if (disposed) return
      setPageBusy(true); setPageError('')
      try { const rows = await cent.sourceSections(id); if (!disposed) setSourceSections(rows) }
      catch (e) { if (!disposed) setPageError(e instanceof Error ? e.message : 'درس بارگذاری نشد.') }
      finally { if (!disposed) setPageBusy(false) }
    })
    return () => { disposed = true }
  }, [id, sourceId, originalFile, retryPage])
  const outline = sourceSections[page - 1]
  useEffect(() => {
    if (outline?.delivery !== 'section-v1') return
    const controller = new AbortController()
    void Promise.resolve().then(() => { if (!controller.signal.aborted) { setPageBusy(true); setPageError(''); setSectionContent(null) } })
    cent.sourceSection(id, outline.id, controller.signal).then(row => { if (!controller.signal.aborted) { setSectionContent(row); if (row.pilotHtml && window.matchMedia('(max-width:760px)').matches && !hasDraft(draftKey)) setNotesOpen(false) } })
      .catch(e => { if (!controller.signal.aborted) setPageError(e instanceof Error ? e.message : 'Unable to load section.') })
      .finally(() => { if (!controller.signal.aborted) setPageBusy(false) })
    return () => controller.abort()
  }, [id, outline?.id, outline?.delivery, retryPage, draftKey])
  useEffect(() => {
    if (!page || !watermark || sourceId || originalFile) return
    const controller = new AbortController()
    let url: string | undefined
    let disposed = false
    void Promise.resolve().then(() => { if (!disposed) { setPageBusy(true); setPageError('') } })
    const surface = canvas.current
    if (surface) { const ctx = surface.getContext('2d'); ctx?.clearRect(0, 0, surface.width, surface.height) }
    cent.page(id, page, controller.signal).then(blob => new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image(); url = URL.createObjectURL(blob)
      image.onload = () => resolve(image); image.onerror = () => reject(new Error('تصویر صفحه قابل نمایش نیست.')); image.src = url
    })).then(image => {
      if (disposed || !surface) return
      const ctx = surface.getContext('2d')!
      surface.width = image.naturalWidth; surface.height = image.naturalHeight
      ctx.drawImage(image, 0, 0)
      ctx.save(); ctx.globalAlpha = 0.17; ctx.fillStyle = '#294251'
      ctx.font = `${Math.max(15, surface.width / 48)}px sans-serif`; ctx.textAlign = 'center'
      for (let y = 120; y < surface.height; y += Math.max(240, surface.height / 4)) {
        for (let x = surface.width / 4; x < surface.width; x += surface.width / 2) {
          ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.PI / 8); ctx.fillText(watermark, 0, 0); ctx.restore()
        }
      }
      ctx.restore()
    }).catch(e => { if (!disposed && !controller.signal.aborted) setPageError(e instanceof Error ? e.message : 'صفحه بارگذاری نشد.') })
      .finally(() => { if (url) URL.revokeObjectURL(url); if (!disposed) setPageBusy(false) })
    return () => { disposed = true; controller.abort(); if (url) URL.revokeObjectURL(url) }
  }, [id, page, watermark, retryPage, sourceId, originalFile])

  useEffect(() => () => {
    pendingProgressSave.current?.()
    pendingProgressSave.current = null
  }, [id, page])

  useEffect(() => {
    if (!page || pageBusy || pageError) { pendingProgressSave.current = null; return }
    let active = true
    let saved = false
    const savePosition = () => {
      if (saved) return
      saved = true
      void cent.progress(id, page).catch(() => { if (active) setSaveState('محل مطالعه ذخیره نشد؛ اتصال را بررسی کنید.') })
    }
    pendingProgressSave.current = savePosition
    const timer = window.setTimeout(savePosition, 1200)
    const flushWhenHidden = () => { if (document.hidden) savePosition() }
    document.addEventListener('visibilitychange', flushWhenHidden)
    window.addEventListener('pagehide', savePosition)
    return () => {
      active = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', flushWhenHidden)
      window.removeEventListener('pagehide', savePosition)
    }
  }, [id, page, pageBusy, pageError])

  function storeDraft(body: string, y = anchorY, anchor = anchorJson) {
    try {
      if (body.trim()) localStorage.setItem(draftKey, JSON.stringify({
        version: 2, body, anchorJson: anchor, anchorY: y, id: editing?.id ?? newNoteId.current, editing,
      }))
      else localStorage.removeItem(draftKey)
    } catch { setSaveState('پیش‌نویس ذخیره نشد؛ پیش از خروج ثبت کنید.') }
  }
  function updateDraft(value: string) {
    setDraft(value); setSaveState('پیش‌نویس روی این دستگاه')
    storeDraft(value)
  }
  function moveNote(y: number) {
    if (saving) return
    setAnchorY(y)
    if (isHtml) setNotePosition({ page, y })
    if (draft.trim()) storeDraft(draft, y)
  }
  function resetNoteEditor() {
    newNoteId.current = crypto.randomUUID()
    setEditing(null); setReattaching(false); setAnchorJson(null); setDraft(''); setAnchorY(0.15); setSaveState('')
    clearDraft(draftKey)
  }
  async function save() {
    if (!draft.trim() || saving) return
    setSaving(true); setSaveState('در حال ذخیره…')
    try {
      const note = await cent.saveNote({ id: editing?.id || newNoteId.current, documentId: id, page, anchorY, anchorJson, body: draft, revision: editing?.revision || 0 })
      setNotes(current => [...current.filter(n => n.id !== note.id), note])
      resetNoteEditor()
      setSaveState('در حساب شما ذخیره شد')
    } catch (e) { setSaveState(e instanceof Error ? e.message : 'ذخیره انجام نشد؛ پیش‌نویس شما باقی مانده است.') }
    finally { setSaving(false) }
  }
  async function remove(note: StudyNote) {
    if (!window.confirm('این یادداشت حذف شود؟')) return
    try { await cent.deleteNote(note); setNotes(current => current.filter(n => n.id !== note.id)); if (editing?.id === note.id) resetNoteEditor(); setSaveState('یادداشت حذف شد') }
    catch (e) { setSaveState(e instanceof Error ? e.message : 'حذف انجام نشد.') }
  }
  function selectNote(note: StudyNote, toggle = false) {
    if (saving) return
    if (dirty && !window.confirm('تغییرات ذخیره‌نشدهٔ یادداشت کنار گذاشته شود؟')) return
    resetNoteEditor()
    if (toggle && editing?.id === note.id) return
    setEditing(note); setDraft(note.body); setAnchorJson(note.anchorJson ?? null); setAnchorY(note.anchorY)
    if (isHtml) setNotePosition({ page, y: note.anchorY })
    requestAnimationFrame(() => document.querySelector(`[data-note-id="${note.id}"]`)?.scrollIntoView({ block: window.matchMedia('(max-width:760px)').matches ? 'start' : 'center', behavior: 'instant' }))
  }
  function placeNote(y: number, targetPage: number, anchor?: string) {
    if (saving) return false
    if (reattaching && editing && anchor !== undefined) {
      setAnchorJson(anchor); setAnchorY(y); setReattaching(false); setSaveState('پیش‌نویس روی این دستگاه')
      storeDraft(draft, y, anchor)
      return true
    }
    const targetKey = draftKeyPrefix + targetPage
    if ((dirty || (targetPage !== page && hasDraft(targetKey))) &&
        !window.confirm('تغییرات ذخیره‌نشدهٔ یادداشت کنار گذاشته شود؟')) return false
    resetNoteEditor()
    if (targetPage === page) {
      setAnchorJson(anchor ?? null); setAnchorY(y)
    } else {
      clearDraft(targetKey)
      pendingNoteAnchor.current = { page: targetPage, y }
      setPage(targetPage)
    }
    return true
  }
  function changePage(next: number) {
    if (saving || next === page) return
    setNotePosition(null); setPage(next)
    if (!isPdf) pageStage.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })
  }
  return <ReaderExperience reattaching={reattaching} startReattach={() => { if (!saving && editing) { setReattaching(true); if (window.matchMedia('(max-width:760px)').matches) setNotesOpen(false) } }} placeNote={placeNote} id={id} remote={remote} page={page} zoom={zoom} notes={notes} editing={editing} draft={draft} anchorY={anchorY} saveState={saveState} saving={saving} pageBusy={pageBusy} pageError={pageError} notesOpen={notesOpen} hidden={hidden} draftAnchor={anchorJson} sourceSections={sourceSections.map(row => row.id === sectionContent?.id ? { ...row, ...sectionContent } : row)} userName={user?.name} canvas={canvas} pageStage={pageStage} changePage={changePage} setZoom={setZoom} setNotesOpen={setNotesOpen} setAnchorY={moveNote} notePosition={notePosition} updateDraft={updateDraft} save={save} selectNote={selectNote} remove={remove} retry={() => setRetryPage(x => x + 1)}/>
}
