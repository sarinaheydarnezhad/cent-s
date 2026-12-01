import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask, TextLayer } from 'pdfjs-dist'
import { cent, type OriginalLessonFile } from '../services/cent'
import { openLessonPdf } from '../services/lesson-files'
import { Button, Notice, Skeleton } from './UI'
import './original-lesson-viewer.css'

type OriginalContent = { html: string } | { pdf: PDFDocumentProxy; TextLayer: typeof TextLayer }
type LessonSection = { title: string; startPage: number }
const normalizeTitle = (value: string) => value.normalize('NFKC').replace(/[\s\u200c]+/g, ' ').trim()

// Uploaded documents can supply their own styles and native disclosure controls.
// The iframe sandbox disables all scripts and the policy limits asset requests.
const fontCdn = 'https://cdnjs.cloudflare.com/ajax/libs/vazirmatn/33.0.3/'
const htmlPolicy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com ${fontCdn}; font-src data: https://fonts.gstatic.com ${fontCdn}; img-src data:; media-src data:; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'"><meta name="referrer" content="no-referrer">`

function prepareHtml(source: string) {
  // Place the policy before the uploaded markup, including comments and link tags.
  return '<!doctype html>' + htmlPolicy + source.replace(/^\s*<!doctype[^>]*>/i, '')
}

export function OriginalLessonViewer({ documentId, file, title, page = 1, sectionTitle, sections, navigateToPage, notePosition, onEscape, watermark, preview = false }: {
  documentId: string; file: OriginalLessonFile; title: string; page?: number; sectionTitle?: string; watermark?: string; preview?: boolean
  sections?: LessonSection[]
  navigateToPage?: (page: number) => boolean
  onEscape?: () => void
  notePosition?: { page: number; y: number } | null
}) {
  const [content, setContent] = useState<OriginalContent | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const { format, revision } = file
  const frame = useRef<HTMLIFrameElement>(null)
  const [frameDocument, setFrameDocument] = useState<Document | null>(null)
  const linkedPage = useRef<number | null>(null)

  function scrollWithinLesson(position?: number) {
    const doc = frame.current?.contentDocument
    const scroll = doc?.scrollingElement
    if (!doc || !scroll) return
    const headings = [...doc.querySelectorAll('h1,h2,h3,h4')]
    const title = normalizeTitle(sectionTitle ?? '')
    const heading = title ? headings.find(item => normalizeTitle(item.textContent ?? '') === title)
      ?? headings.find(item => normalizeTitle(item.textContent ?? '').includes(title)) : undefined
    const section = heading?.closest('section, article')
    const header = doc.querySelector('.topnav')
    const offset = header && doc.defaultView?.getComputedStyle(header).position === 'sticky' ? header.getBoundingClientRect().height : 0
    if (position === undefined && page !== 1 && !heading) return
    const start = section ? scroll.scrollTop + section.getBoundingClientRect().top : 0
    const height = section?.getBoundingClientRect().height ?? scroll.scrollHeight
    const top = position !== undefined ? start + position * height - offset
      : page === 1 || (page === 2 && heading === headings.find(item => item.matches('h2')) && !!doc.querySelector('.hero')) ? 0
      : scroll.scrollTop + (heading?.getBoundingClientRect().top ?? 0) - offset
    scroll.scrollTo({ top, behavior: 'instant' })
  }
  const alignLesson = useEffectEvent(() => {
    const cameFromLink = linkedPage.current === page
    linkedPage.current = null
    if (!cameFromLink) scrollWithinLesson(notePosition?.page === page ? notePosition.y : undefined)
  })

  useEffect(() => {
    const controller = new AbortController()
    let task: PDFDocumentLoadingTask | undefined
    async function load() {
      const blob = await cent.originalFile(documentId, controller.signal, preview)
      if (format === 'html') {
        const html = prepareHtml(await blob.text())
        if (!controller.signal.aborted) setContent({ html })
      } else {
        const opened = await openLessonPdf(blob)
        task = opened.task
        if (controller.signal.aborted) { await task.destroy(); return }
        const pdf = await task.promise
        if (!controller.signal.aborted) setContent({ pdf, TextLayer: opened.TextLayer })
      }
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setError('فایل اصلی درس باز نشد. دوباره تلاش کنید.')
    })
    return () => { controller.abort(); void task?.destroy().catch(() => {}) }
  }, [documentId, format, preview, revision, retry])

  useEffect(() => { alignLesson() }, [page, sectionTitle, notePosition])

  useEffect(() => {
    const doc = frameDocument
    if (!doc) return
    function followLink(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest?.('a[href]')
      if (!link) return
      event.preventDefault()
      const href = link.getAttribute('href') || ''
      if (!href.startsWith('#')) return
      const fragment = href.slice(1)
      let id = fragment
      try { id = decodeURIComponent(fragment) } catch { /* The raw ID may contain a literal percent sign. */ }
      const target = frameDocument?.getElementById(id)
      const scroll = frameDocument?.scrollingElement
      if (target && scroll) {
        const heading = target.matches('h1,h2,h3,h4') ? target : target.querySelector('h1,h2,h3,h4')
        const title = normalizeTitle(heading?.textContent ?? '')
        const section = title && sections?.find(item => normalizeTitle(item.title) === title)
        if (section && section.startPage !== page && navigateToPage) {
          const next = section.startPage
          if (!navigateToPage(next)) return
          linkedPage.current = next
        }
        const nav = link.closest('nav')
        const offset = nav && frameDocument?.defaultView?.getComputedStyle(nav).position === 'sticky' ? nav.getBoundingClientRect().height : 0
        scroll.scrollTo({ top: scroll.scrollTop + target.getBoundingClientRect().top - offset, behavior: 'instant' })
      }
    }
    doc.addEventListener('click', followLink)
    return () => doc.removeEventListener('click', followLink)
  }, [frameDocument, navigateToPage, page, sections])

  useEffect(() => {
    if (!frameDocument || !onEscape) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) onEscape()
    }
    frameDocument.addEventListener('keydown', handleEscape)
    return () => frameDocument.removeEventListener('keydown', handleEscape)
  }, [frameDocument, onEscape])

  function prepareFrame() {
    setFrameDocument(frame.current?.contentDocument ?? null)
    scrollWithinLesson(notePosition?.page === page ? notePosition.y : undefined)
  }

  if (error) return <Notice tone="error" live="assertive" action={<Button variant="secondary" onClick={() => {
    setError(''); setContent(null); setRetry(value => value + 1)
  }}>دوباره تلاش کنید</Button>}>{error}</Notice>
  if (!content) return <Skeleton label="در حال بارگذاری فایل اصلی…"/>
  return <div className="original-lesson-viewer">
    {'html' in content
      ? <iframe ref={frame} sandbox="allow-same-origin" referrerPolicy="no-referrer" srcDoc={content.html} title={title} onLoad={prepareFrame}/>
      : <OriginalPdfPage pdf={content.pdf} TextLayer={content.TextLayer} page={page}/>}
    {watermark && <span className="original-lesson-watermark" aria-hidden="true">{watermark}</span>}
  </div>
}

function OriginalPdfPage({ pdf, TextLayer: Layer, page }: { pdf: PDFDocumentProxy; TextLayer: typeof TextLayer; page: number }) {
  const host = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const element = host.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const surface = canvas.current, layer = text.current
    if (!width || !surface || !layer) return
    let done = false
    let render: RenderTask | undefined
    let textLayer: TextLayer | undefined
    async function draw(surface: HTMLCanvasElement, layer: HTMLDivElement) {
      const source = await pdf.getPage(page)
      if (done) return
      setFailed(false)
      const scale = width / source.getViewport({ scale: 1 }).width
      const viewport = source.getViewport({ scale })
      const ratio = Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(viewport.width, viewport.height))
      surface.width = Math.ceil(viewport.width * ratio)
      surface.height = Math.ceil(viewport.height * ratio)
      const scratch = document.createElement('canvas')
      scratch.width = surface.width
      scratch.height = surface.height
      render = source.render({ canvas: scratch, viewport, transform: [ratio, 0, 0, ratio, 0, 0], background: '#fff' })
      await render.promise
      if (done) return
      surface.getContext('2d')?.drawImage(scratch, 0, 0)
      layer.replaceChildren()
      layer.style.setProperty('--total-scale-factor', String(scale * source.userUnit))
      textLayer = new Layer({ textContentSource: source.streamTextContent(), container: layer, viewport })
      await textLayer.render()
    }
    void draw(surface, layer).catch(() => { if (!done) setFailed(true) })
    return () => { done = true; render?.cancel(); textLayer?.cancel(); layer.replaceChildren() }
  }, [pdf, Layer, page, width])

  return <div ref={host} className="original-pdf-page">
    <canvas ref={canvas} role="img" aria-label={`صفحه ${page} از فایل اصلی`}/>
    <div ref={text} className="original-pdf-text"/>
    {failed && <Notice tone="error" live="assertive">این صفحه از فایل PDF باز نشد.</Notice>}
  </div>
}
