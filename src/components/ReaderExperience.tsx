import { OriginalLessonViewer } from './OriginalLessonViewer'
import { PilotLesson } from './PilotLesson'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronLeft, Info, Maximize2, MessageSquare, Minimize2, Minus, PencilLine, Plus, Save, Trash2, X } from 'lucide-react'
import type { SourceSection, StudyData, StudyNote } from '../services/cent'
import { LoadState } from './CentUI'
import { Skeleton } from './UI'
import { NoteSaveFeedback, ReadingPosition } from './ReadingUI'
import { numberFa } from '../services/commerce'

const minZoom = 25
const maxZoom = 200
const zoomStep = 25
const zoomLevels = Array.from({ length: (maxZoom - minZoom) / zoomStep + 1 }, (_, index) => minZoom + index * zoomStep)
const noteLimit = 4000

interface Props {
  reattaching?: boolean
  startReattach?: () => void
  draftAnchor?: string | null
  notePosition?: { page: number; y: number } | null
  placeNote: (y: number, page: number, anchor?: string) => boolean
  id: string; remote: { data: StudyData | null; busy: boolean; error: string; reload: () => void }
  page: number; zoom: number; notes: StudyNote[]; editing: StudyNote | null; draft: string; anchorY: number
  saveState: string; saving: boolean; pageBusy: boolean; pageError: string; notesOpen: boolean; hidden: boolean
  sourceSections: SourceSection[]; userName?: string
  canvas: RefObject<HTMLCanvasElement | null>; pageStage: RefObject<HTMLDivElement | null>
  changePage: (page: number) => void; setZoom: (update: (value: number) => number) => void
  setNotesOpen: (value: boolean) => void; setAnchorY: (value: number) => void; updateDraft: (value: string) => void
  save: () => void; selectNote: (note: StudyNote, toggle?: boolean) => void; remove: (note: StudyNote) => void; retry: () => void
}

export function ReaderExperience(props: Props) {
  const { id, remote, page, notes, editing, draft, anchorY, saveState, saving, pageBusy, pageError, notesOpen, hidden, sourceSections, userName, canvas, pageStage, changePage, setNotesOpen, setAnchorY, updateDraft, save, selectNote, remove, retry } = props
  const workspace = useRef<HTMLDivElement>(null)
  const fullscreenToggle = useRef<HTMLButtonElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [fullscreenZoom, setFullscreenZoom] = useState(100)
  const zoom = fullscreen ? fullscreenZoom : props.zoom
  const setZoom = fullscreen ? setFullscreenZoom : props.setZoom
  const fullscreenLabel = fullscreen ? 'خروج از تمام‌صفحه' : 'نمایش تمام‌صفحه'

  const leaveFullscreen = useCallback(() => {
    setFullscreen(false)
    if (workspace.current && document.fullscreenElement === workspace.current) {
      void document.exitFullscreen().catch(() => {})
    }
    fullscreenToggle.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    if (!fullscreen) return
    const element = workspace.current
    let nativeFullscreen = document.fullscreenElement === element
    function syncFullscreen() {
      if (document.fullscreenElement === element) nativeFullscreen = true
      else if (nativeFullscreen) leaveFullscreen()
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) leaveFullscreen()
    }
    document.addEventListener('fullscreenchange', syncFullscreen)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [fullscreen, leaveFullscreen])

  function toggleFullscreen() {
    if (fullscreen) { leaveFullscreen(); return }
    setFullscreenZoom(100)
    setFullscreen(true)
    // Keep the viewport-sized view when the browser denies native fullscreen.
    void workspace.current?.requestFullscreen?.()?.catch(() => {})
  }
  const notesPanel = useRef<HTMLElement>(null)
  const notesToggle = useRef<HTMLButtonElement>(null)
  const noteBody = useRef<HTMLTextAreaElement>(null)
  const focusRequested = useRef(false)
  function focusNotes() {
    notesPanel.current?.focus({ preventScroll: true })
    notesPanel.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }
  function openNotes() {
    if (notesOpen) focusNotes()
    else { focusRequested.current = true; setNotesOpen(true) }
  }
  function beginNote(y: number, targetPage = page, anchor?: string) {
    if (!props.placeNote(y, targetPage, anchor)) return false
    openNotes()
    requestAnimationFrame(() => noteBody.current?.focus({ preventScroll: true }))
    return true
  }
  function closeNotes() { setNotesOpen(false); notesToggle.current?.focus({ preventScroll: true }) }
  useEffect(() => { if (notesOpen && focusRequested.current) { focusRequested.current = false; focusNotes() } }, [notesOpen])
  const data = remote.data
  const sourceId = data?.document.sourceId
  const original = data?.originalFile
  const activeSection = data?.sections.filter(section => section.startPage <= page).at(-1)
  const pilot = !original && sourceSections[page - 1]?.pilotHtml
  const currentNotes = useMemo(() => notes.filter(n => n.page === page).sort((a, b) => a.anchorY - b.anchorY), [notes, page])
  const notePins = currentNotes.map((note, i) => <button key={note.id} className={`cent-note-pin ${editing?.id === note.id ? 'selected' : ''}`} style={{ top: `${note.anchorY * 100}%` }} aria-label={`یادداشت ${i + 1}`} aria-pressed={editing?.id === note.id} onClick={e => { e.stopPropagation(); selectNote(note); openNotes() }}>{i + 1}</button>)
  return <div ref={workspace} className={`cent-reader reading-workspace student-space ${notesOpen ? '' : 'notes-closed'} ${pilot ? 'reader-pilot-active' : ''}`} data-reading-fullscreen={fullscreen || undefined} data-original-format={original?.format}>
    <a className="reading-skip" href="#reading-document">رفتن به صفحه مطالعه</a>
    <header className="cent-reader-header">
      <Link to="/student/content" aria-label="کتابخانه من" title="کتابخانه من" className="reading-library-link">
        <ArrowRight size={19} aria-hidden="true"/><span>کتابخانه من</span>
      </Link>
      <ChevronLeft className="reading-breadcrumb-divider" size={17} aria-hidden="true"/>
      <div className="reading-title"><h1 dir="auto">{data?.document.title || 'فضای مطالعه'}</h1>
        {pilot && <small className="pilot-header-trace" dir="ltr">{sourceSections[page - 1].watermark || data?.watermark}</small>}
      </div>
      <div className="reading-header-actions">
        <button ref={notesToggle} className="button button-secondary button-small" aria-expanded={notesOpen} aria-controls="reading-notes-panel" onClick={() => notesOpen ? closeNotes() : openNotes()} aria-label="یادداشت‌ها">
          <MessageSquare size={18} aria-hidden="true"/><span>یادداشت‌ها</span>
        </button>
      </div>
    </header>
    <div className="reading-load">{remote.busy ? <Skeleton label="در حال آماده‌سازی فضای مطالعه…" lines={4}/> : <LoadState {...remote} retry={remote.reload}/>}{remote.error && <Link className="button button-secondary" to="/package">خرید یا تمدید دسترسی</Link>}</div>
    {data && <>
      <div className="cent-reader-toolbar" aria-label="ابزار مطالعه">
        <div className="cent-reader-pagination">
          <button title="صفحه قبل" aria-label="صفحه قبل" disabled={page <= 1 || saving} onClick={() => changePage(page - 1)}><ArrowRight size={18} aria-hidden="true"/></button>
          <label><span>صفحه</span><select disabled={saving} aria-label="انتخاب صفحه" value={page} onChange={e => changePage(Number(e.target.value))}>
            {Array.from({ length: data.document.pageCount }, (_, i) => <option key={i + 1} value={i + 1}>{numberFa(i + 1)}</option>)}
          </select><span>از {numberFa(data.document.pageCount)}</span></label>
          <button title="صفحه بعد" aria-label="صفحه بعد" disabled={page >= data.document.pageCount || saving} onClick={() => changePage(page + 1)}><ArrowLeft size={18} aria-hidden="true"/></button>
        </div>
        <div className="cent-reader-zoom" role="group" aria-label="اندازه صفحه">
          <div className="reading-zoom-stepper">
            <button title="بزرگ‌نمایی" aria-label="بزرگ‌نمایی" disabled={zoom >= maxZoom} onClick={() => setZoom(z => Math.min(maxZoom, z + zoomStep))}><Plus size={18} aria-hidden="true"/></button>
            <select aria-label="درصد بزرگ‌نمایی" value={zoom} onChange={event => {
              const level = Number(event.currentTarget.value)
              setZoom(() => level)
            }}>
              {zoomLevels.map(level => <option key={level} value={level}>{numberFa(level)}٪</option>)}
            </select>
            <button title="کوچک‌نمایی" aria-label="کوچک‌نمایی" disabled={zoom <= minZoom} onClick={() => setZoom(z => Math.max(minZoom, z - zoomStep))}><Minus size={18} aria-hidden="true"/></button>
          </div>
          <button ref={fullscreenToggle} className="reading-fullscreen-toggle" title={fullscreenLabel} aria-label={fullscreenLabel} aria-keyshortcuts={fullscreen ? 'Escape' : undefined} onClick={toggleFullscreen}>
            {fullscreen ? <Minimize2 size={18} aria-hidden="true"/> : <Maximize2 size={18} aria-hidden="true"/>}
          </button>
        </div>
      </div>
      {data.document.published === false && <p role="status" className="reading-preview-notice">بازبینی محلی پیش‌نویس؛ این محتوا هنوز منتشر یا از نظر علمی تأیید نشده است.</p>}
      <div className="cent-reader-layout"><main className="cent-reading-area" ref={pageStage} id="reading-document" tabIndex={-1} aria-label="صفحه مطالعه"><div className="reading-page-pan"><div className="cent-page-shell" style={{ width: `${zoom}%`, ...(pilot ? { '--pilot-scale': zoom / 100 } : {}) }} onContextMenu={e => e.preventDefault()}><div className={`cent-page-content ${hidden || pageBusy || pageError ? 'concealed' : ''}`} onClick={e => {
        if (fullscreen || pilot || original || hidden || pageBusy || pageError ||
            (e.target as Element).closest('a,button') || window.getSelection()?.toString()) return
        const bounds = e.currentTarget.getBoundingClientRect()
        beginNote(Math.max(0, Math.min(1, (e.clientY - bounds.top) / bounds.height)))
      }}>{pilot && <PilotLesson documentId={id} assets={sourceSections[page - 1].assets} reattaching={props.reattaching} startReattach={saving ? undefined : props.startReattach} selectedId={editing?.id} draftAnchor={props.draftAnchor} revision={sourceSections[page - 1].contentRevision} html={pilot} sectionId={sourceSections[page - 1].id} notes={currentNotes} watermark={sourceSections[page - 1].watermark || data.watermark} selectNote={note => { selectNote(note); openNotes() }} placeNote={(anchor, y) => beginNote(y, page, anchor)}/>} {pilot && sourceSections[page - 1]?.topicId && <Link className="button button-secondary" to={`/student/practice?topic=${sourceSections[page - 1].topicId}&returnTo=${encodeURIComponent(`/student/study/${id}?page=${page}`)}`}>{'\u062a\u0645\u0631\u06cc\u0646 \u0627\u06cc\u0646 \u0645\u0628\u062d\u062b'}</Link>} {sourceId && !pilot && !original && <article className="cent-source-text"><small>{sourceSections[page - 1]?.watermark || data.watermark}</small><h2>{sourceSections[page - 1]?.heading}</h2><div>{sourceSections[page - 1]?.text}</div>{sourceSections[page - 1]?.topicId && <Link className="button button-secondary" to={`/student/practice?topic=${sourceSections[page - 1].topicId}&returnTo=${encodeURIComponent(`/student/study/${id}?page=${page}`)}`}>تمرین این مبحث</Link>}</article>}{original && page > 0 && <OriginalLessonViewer key={original.revision} documentId={id} file={original} title={data.document.title} page={page} sectionTitle={activeSection?.title} sections={data.sections} navigateToPage={next => { if (saving) return false; changePage(next); return true }}
        onPdfPageClick={(next, y) => !fullscreen && beginNote(y, next)}
        onHtmlPageClick={y => { if (!fullscreen) beginNote(y) }}
        renderPdfPageOverlay={next => next === page ? notePins : null}
        pdfFullscreen={fullscreen} pdfNavigationPaused={saving} notePosition={props.notePosition} onEscape={fullscreen ? leaveFullscreen : undefined} watermark={data.watermark}/>}<canvas hidden={!!sourceId || !!original} ref={canvas} role="img" aria-label={`صفحه ${page} از ${data.document.title}`} draggable={false}/>{!pilot && !original && notePins}</div>{(pageBusy || pageError) && <div className="cent-page-overlay">{pageBusy ? <Skeleton label="در حال بارگذاری صفحه…" lines={3}/> : <LoadState busy={false} error={pageError} retry={retry}/>} {pageError && <Link to="/package">بررسی دسترسی</Link>}</div>}</div></div><div className="cent-page-footer"><span><BookOpen size={16} aria-hidden="true"/> صفحه {numberFa(page)} · برای ثبت نکته روی بخش موردنظر بزن</span><span>نمایش شخصی برای {userName}</span></div>{data.progress && <details className="reading-saved-position"><summary>محل مطالعه ثبت‌شده</summary><ReadingPosition progress={data.progress} pageCount={data.document.pageCount}/><p>این محل پیش از باز کردن این صفحه ثبت شده؛ جابه‌جایی‌هات مثل قبل ذخیره می‌شن.</p></details>}</main>
        <aside className="cent-reader-notes" id="reading-notes-panel" ref={notesPanel} tabIndex={-1} aria-labelledby="reading-notes-title"><div className="cent-reader-notes-title"><div><MessageSquare size={19} aria-hidden="true"/><h2 id="reading-notes-title">کنار این صفحه</h2><span>{numberFa(currentNotes.length)}</span></div><button className="icon-button" title="بستن یادداشت‌ها" aria-label="بستن یادداشت‌ها" onClick={closeNotes}><X size={18} aria-hidden="true"/></button></div>
          {data.sections.length > 0 && <label className="cent-section-select">فهرست درس<select disabled={saving} value={activeSection?.startPage || ''} onChange={e => changePage(Number(e.target.value))}><option value="" disabled>انتخاب بخش</option>{data.sections.map(s => <option key={`${s.startPage}:${s.title}`} value={s.startPage}>{s.title} · صفحه {s.startPage}</option>)}</select></label>}
          <div className="cent-note-editor">
            <label className="eyebrow reading-editor-title" htmlFor="reading-note-body">
              <span>{editing ? 'ویرایش یادداشت' : 'نکته تازه'} · صفحه {page}</span><PencilLine size={17} aria-hidden="true"/>
            </label>
            <div className="reading-note-field">
              <textarea ref={noteBody} id="reading-note-body" disabled={saving} aria-label="متن یادداشت" placeholder="نکته یا سؤالت رو اینجا بنویس…" maxLength={noteLimit} value={draft} onChange={e => updateDraft(e.target.value)}/>
              <span className="reading-note-length" dir="ltr" aria-hidden="true">{numberFa(draft.length)} / {numberFa(noteLimit)}</span>
            </div>
            {!pilot && <label className="cent-anchor-label">محل یادداشت روی صفحه
              <input disabled={saving} type="range" min="0" max="100" value={Math.round(anchorY * 100)} onChange={e => setAnchorY(Number(e.target.value) / 100)}/>
            </label>}
            <div className="cent-note-editor-actions">
              <button className="button button-primary button-small" disabled={!draft.trim() || saving} onClick={save}>
                {saveState === 'در حساب شما ذخیره شد' ? <Check size={16} aria-hidden="true"/> : <Save size={16} aria-hidden="true"/>}
                {saving ? 'در حال ثبت…' : editing ? 'ویرایش یادداشت' : 'ثبت یادداشت'}
              </button>
            </div>
            {saveState && <NoteSaveFeedback value={saveState}/>}
            <p className="reading-note-privacy"><Info size={16} aria-hidden="true"/>یادداشت‌ها فقط برای خودت قابل مشاهده‌اند.</p>
          </div>
          <div className="cent-page-notes">{currentNotes.length === 0 && <div className="cent-notes-empty"><p>یادداشت ثبت‌شده‌ای برای این صفحه نیست.</p></div>}{currentNotes.map((note, i) => <article key={note.id} className={editing?.id === note.id ? 'active' : ''}><button className="cent-note-text" aria-pressed={editing?.id === note.id} disabled={saving} onClick={() => selectNote(note, true)}><span>یادداشت {i + 1} · صفحه {note.page}{editing?.id === note.id && ' · در حال ویرایش'}</span><p dir="auto">{note.body}</p></button><button className="cent-note-delete" disabled={saving} title="حذف یادداشت" aria-label="حذف یادداشت" onClick={() => remove(note)}><Trash2 size={18} aria-hidden="true"/></button></article>)}</div><Link className="button button-secondary" to="/student/notes">همه یادداشت‌های من</Link>
        </aside></div>
    </>}
  </div>
}
