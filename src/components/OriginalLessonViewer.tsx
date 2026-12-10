import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { PDFDocumentProxy, PDFDocumentLoadingTask, PDFPageProxy, RenderTask, TextLayer } from 'pdfjs-dist'
import { ApiError, cent, type OriginalLessonFile } from '../services/cent'
import { openLessonPdf } from '../services/lesson-files'
import { Button, Notice, Skeleton } from './UI'
import './original-lesson-viewer.css'

type PdfLayers = Awaited<ReturnType<PDFDocumentProxy['getOptionalContentConfig']>>
type OriginalContent = { html: string } | { pdf: PDFDocumentProxy; TextLayer: typeof TextLayer; layers: PdfLayers }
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

export function OriginalLessonViewer({ documentId, file, title, page = 1, sectionTitle, sections, navigateToPage,
  onPdfPageClick, onHtmlPageClick, renderPdfPageOverlay, pdfFullscreen = false, pdfNavigationPaused = false, notePosition, onEscape, watermark, preview = false }: {
  documentId: string; file: OriginalLessonFile; title: string; page?: number; sectionTitle?: string; watermark?: string; preview?: boolean
  sections?: LessonSection[]
  navigateToPage?: (page: number) => boolean
  onPdfPageClick?: (page: number, y: number) => boolean
  onHtmlPageClick?: (y: number) => void
  renderPdfPageOverlay?: (page: number) => ReactNode
  pdfFullscreen?: boolean; pdfNavigationPaused?: boolean
  onEscape?: () => void
  notePosition?: { page: number; y: number } | null
}) {
  const [content, setContent] = useState<OriginalContent | null>(null)
  const [error, setError] = useState<{ message: string; reloadPage: boolean } | null>(null)
  const [retry, setRetry] = useState(0)
  const { format, revision } = file
  const frame = useRef<HTMLIFrameElement>(null)
  const [frameDocument, setFrameDocument] = useState<Document | null>(null)
  const linkedPage = useRef<number | null>(null)

  function lessonBounds(doc: Document) {
    const headings = [...doc.querySelectorAll('h1,h2,h3,h4')]
    const title = normalizeTitle(sectionTitle ?? '')
    const heading = title ? headings.find(item => normalizeTitle(item.textContent ?? '') === title)
      ?? headings.find(item => normalizeTitle(item.textContent ?? '').includes(title)) : undefined
    const section = heading?.closest('section, article')
    return { heading, section, firstSubheading: headings.find(item => item.matches('h2')) }
  }

  function scrollWithinLesson(position?: number) {
    const doc = frame.current?.contentDocument
    const scroll = doc?.scrollingElement
    if (!doc || !scroll) return
    const { heading, section, firstSubheading } = lessonBounds(doc)
    const header = doc.querySelector('.topnav')
    const offset = header && doc.defaultView?.getComputedStyle(header).position === 'sticky' ? header.getBoundingClientRect().height : 0
    if (position === undefined && page !== 1 && !heading) return
    const start = section ? scroll.scrollTop + section.getBoundingClientRect().top : 0
    const height = section?.getBoundingClientRect().height ?? scroll.scrollHeight
    const top = position !== undefined ? start + position * height - offset
      : page === 1 || (page === 2 && heading === firstSubheading && !!doc.querySelector('.hero')) ? 0
      : scroll.scrollTop + (heading?.getBoundingClientRect().top ?? 0) - offset
    scroll.scrollTo({ top, behavior: 'instant' })
  }
  const alignLesson = useEffectEvent(() => {
    const cameFromLink = linkedPage.current === page
    linkedPage.current = null
    if (!cameFromLink) scrollWithinLesson(notePosition?.page === page ? notePosition.y : undefined)
  })
  const placeHtmlNote = useEffectEvent((doc: Document, event: MouseEvent) => {
    const scroll = doc.scrollingElement
    if (!scroll || preview || !onHtmlPageClick || event.defaultPrevented || doc.getSelection()?.toString() ||
        (event.target as Element | null)?.closest?.('button,summary,input,select,textarea,label')) return
    const bounds = lessonBounds(doc).section?.getBoundingClientRect()
    const y = (event.clientY - (bounds?.top ?? -scroll.scrollTop)) / (bounds?.height || scroll.scrollHeight)
    onHtmlPageClick(Math.max(0, Math.min(1, y)))
  })

  useEffect(() => {
    const controller = new AbortController()
    let task: PDFDocumentLoadingTask | undefined
    async function load() {
      const bytes = await cent.readerContent(documentId, revision, controller.signal, preview)
      if (format === 'html') {
        const html = prepareHtml(new TextDecoder().decode(bytes))
        if (!controller.signal.aborted) setContent({ html })
      } else {
        const opened = await openLessonPdf(bytes)
        task = opened.task
        if (controller.signal.aborted) { await task.destroy(); return }
        const pdf = await task.promise
        const layers = await pdf.getOptionalContentConfig({ intent: 'display' })
        if (!controller.signal.aborted) setContent({ pdf, TextLayer: opened.TextLayer, layers })
      }
    }
    void load().catch(reason => {
      if (controller.signal.aborted) return
      const requestError = reason instanceof ApiError ? reason : null
      setError({
        message: requestError?.status === 429 ? 'بارگذاری درس موقتاً محدود شده است. کمی بعد دوباره تلاش کنید.'
          : requestError?.message ?? 'فایل درس باز نشد. دوباره تلاش کنید.',
        reloadPage: requestError?.code === 'lesson_revision_changed',
      })
    })
    return () => { controller.abort(); void task?.destroy().catch(() => {}) }
  }, [documentId, format, preview, revision, retry])

  useEffect(() => { alignLesson() }, [page, sectionTitle, notePosition])

  const reportHtmlPosition = useEffectEvent((doc: Document) => {
    if (preview || pdfNavigationPaused || !navigateToPage || !sections?.length) return
    const headings = [...doc.querySelectorAll('h1,h2,h3,h4')]
    const nav = doc.querySelector('.topnav')
    const offset = nav && doc.defaultView?.getComputedStyle(nav).position === 'sticky' ? nav.getBoundingClientRect().height : 0
    const positions = sections.flatMap(section => {
      const title = normalizeTitle(section.title)
      const heading = headings.find(item => normalizeTitle(item.textContent ?? '') === title)
        ?? headings.find(item => title && normalizeTitle(item.textContent ?? '').includes(title))
      return heading && heading.getClientRects().length ? [{ page: section.startPage, top: heading.getBoundingClientRect().top }] : []
    }).sort((a, b) => a.top - b.top)
    if (!positions.length) return
    const next = positions.filter(position => position.top <= offset + 80).at(-1)?.page ?? 1
    if (next === page) return
    // Scrolling has already positioned the lesson; avoid jumping back to its heading.
    linkedPage.current = next
    if (!navigateToPage(next)) linkedPage.current = null
  })
  useEffect(() => {
    if (!frameDocument || preview) return
    let scheduled = 0
    const onScroll = () => {
      if (!scheduled) scheduled = requestAnimationFrame(() => { scheduled = 0; reportHtmlPosition(frameDocument) })
    }
    frameDocument.addEventListener('scroll', onScroll, { passive: true })
    return () => { frameDocument.removeEventListener('scroll', onScroll); cancelAnimationFrame(scheduled) }
  }, [frameDocument, preview])

  useEffect(() => {
    const doc = frameDocument
    if (!doc) return
    const followLink = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href]')
      if (!link) {
        placeHtmlNote(doc, event)
        return
      }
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
    if (!frameDocument || preview) return
    const doc = frameDocument
    const protectedEvents = ['copy', 'cut', 'dragstart', 'selectstart', 'contextmenu']
    const prevent = (event: Event) => event.preventDefault()
    for (const event of protectedEvents) doc.addEventListener(event, prevent, true)
    return () => { for (const event of protectedEvents) doc.removeEventListener(event, prevent, true) }
  }, [frameDocument, preview])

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
    if (error.reloadPage) { window.location.reload(); return }
    setError(null); setContent(null); setRetry(value => value + 1)
  }}>{error.reloadPage ? 'بارگذاری دوباره صفحه' : 'دوباره تلاش کنید'}</Button>}>{error.message}</Notice>
  if (!content) return <Skeleton label="در حال بارگذاری فایل اصلی…"/>
  return <div className="original-lesson-viewer">
    {'html' in content
      ? <iframe ref={frame} sandbox="allow-same-origin" referrerPolicy="no-referrer" srcDoc={content.html} title={title} onLoad={prepareFrame}/>
      : <OriginalPdfDocument pdf={content.pdf} TextLayer={content.TextLayer} layers={content.layers} page={page} navigateToPage={navigateToPage}
        onPageClick={onPdfPageClick} renderPageOverlay={renderPdfPageOverlay} fullscreen={pdfFullscreen}
        navigationPaused={pdfNavigationPaused} selectableText={preview} watermark={watermark}/>}
    {'html' in content && watermark && <span className="original-lesson-watermark" aria-hidden="true">{watermark}</span>}
  </div>
}

type PdfDestination = string | unknown[]
type PdfAction = { destination: PdfDestination } | { layers: { state: string[]; preserveRB: boolean } }
type PdfControl = { id: string; label: string; action: PdfAction; left: number; top: number; width: number; height: number }
type PdfPosition = { page: number; left: number; top: number }
type PdfViewport = ReturnType<PDFPageProxy['getViewport']>
const percentage = (value: number, size: number) => 100 * Math.max(0, Math.min(1, value / size))

function viewportBox(viewport: PdfViewport, x1: number, y1: number, x2: number, y2: number) {
  const [left, top] = viewport.convertToViewportPoint(x1, y1)
  const [right, bottom] = viewport.convertToViewportPoint(x2, y2)
  return {
    left: percentage(Math.min(left, right), viewport.width), top: percentage(Math.min(top, bottom), viewport.height),
    right: percentage(Math.max(left, right), viewport.width), bottom: percentage(Math.max(top, bottom), viewport.height),
  }
}

async function getPdfControls(source: PDFPageProxy, viewport: PdfViewport): Promise<PdfControl[]> {
  const annotations = await source.getAnnotations({ intent: 'display' })
  return annotations.flatMap(({ id, subtype, pushButton, dest, setOCGState, rect, overlaidText, contentsObj }) => {
    if ((subtype !== 'Link' && !pushButton) || rect?.length !== 4 || !rect.every(Number.isFinite)) return []
    const action: PdfAction | null = setOCGState ? { layers: setOCGState }
      : typeof dest === 'string' || Array.isArray(dest) ? { destination: dest } : null
    if (!action) return []
    const { left, top, right, bottom } = viewportBox(viewport, rect[0], rect[1], rect[2], rect[3])
    const width = right - left, height = bottom - top
    if (width <= 0 || height <= 0) return []
    const fallbackLabel = 'layers' in action ? 'نمایش یا پنهان کردن محتوای PDF' : 'رفتن به محل پیوند در PDF'
    return [{ id, label: overlaidText?.trim() || contentsObj?.str?.trim() || fallbackLabel, action, left, top, width, height }]
  })
}

async function resolvePdfPosition(pdf: PDFDocumentProxy, destination: PdfDestination): Promise<PdfPosition | null> {
  const target = typeof destination === 'string' ? await pdf.getDestination(destination) : destination
  if (!target) return null
  const [ref, mode, first, second, third, fourth] = target
  const index = ref && typeof ref === 'object' && 'num' in ref && 'gen' in ref && typeof ref.num === 'number' && typeof ref.gen === 'number'
    ? await pdf.getPageIndex({ num: ref.num, gen: ref.gen }) : ref
  if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= pdf.numPages) return null
  const page = index + 1
  const name = mode && typeof mode === 'object' && 'name' in mode ? mode.name : null
  if (typeof name !== 'string' || !['XYZ', 'FitH', 'FitBH', 'FitV', 'FitBV', 'FitR'].includes(name)) return { page, left: 0, top: 0 }

  const source = await pdf.getPage(page)
  const viewport = source.getViewport({ scale: 1 })
  const [pageLeft, , , pageTop] = source.view
  const horizontalFit = name === 'FitH' || name === 'FitBH'
  const x = !horizontalFit && typeof first === 'number' ? first : pageLeft
  const targetY = horizontalFit ? first : second
  const y = typeof targetY === 'number' ? targetY : pageTop
  const { left, top } = viewportBox(viewport, x, y,
    name === 'FitR' && typeof third === 'number' ? third : x,
    name === 'FitR' && typeof fourth === 'number' ? fourth : y)
  return { page, left, top }
}

function OriginalPdfDocument({ pdf, TextLayer: Layer, layers, page, navigateToPage, onPageClick, renderPageOverlay, fullscreen, navigationPaused, selectableText, watermark }: {
  pdf: PDFDocumentProxy; TextLayer: typeof TextLayer; page: number; navigateToPage?: (page: number) => boolean
  onPageClick?: (page: number, y: number) => boolean; renderPageOverlay?: (page: number) => ReactNode; watermark?: string
  layers: PdfLayers; fullscreen: boolean; navigationPaused: boolean; selectableText: boolean
}) {
  const stack = useRef<HTMLDivElement>(null)
  const activeNavigation = useRef<AbortController | null>(null)
  const syncedPage = useRef(1)
  const lastFullscreen = useRef(fullscreen)
  const lastScrollTop = useRef<number | null>(null)
  const readingPosition = useRef<PdfPosition>({ page: 1, left: 0, top: 0 })
  const [dimensions, setDimensions] = useState<number[] | null>(null)
  const [nearbyPages, setNearbyPages] = useState<Set<number>>(() => new Set())
  const [width, setWidth] = useState(0)
  const [layerConfig, setLayerConfig] = useState(() => Promise.resolve(layers))

  function scrollToPosition(position: PdfPosition, focus = false) {
    const root = stack.current
    const target = root?.children[position.page - 1] as HTMLElement | undefined
    const marker = target?.querySelector<HTMLElement>('.original-pdf-destination')
    if (!root || !target || !marker) return
    marker.style.left = `${position.left}%`
    marker.style.top = `${position.top}%`
    marker.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' })
    lastScrollTop.current = root.getBoundingClientRect().top
    readingPosition.current = position
    if (focus) target.focus({ preventScroll: true })
  }

  async function activateControl(action: PdfAction) {
    if ('layers' in action) {
      layers.setOCGState(action.layers)
      setLayerConfig(Promise.resolve(layers))
      return
    }
    activeNavigation.current?.abort()
    const controller = new AbortController()
    activeNavigation.current = controller
    const position = await resolvePdfPosition(pdf, action.destination).catch(() => null)
    if (!position || controller.signal.aborted) return
    if (navigateToPage && !navigateToPage(position.page)) return
    syncedPage.current = position.page
    scrollToPosition(position, true)
  }

  useEffect(() => {
    let active = true
    void Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
      try {
        const viewport = (await pdf.getPage(index + 1)).getViewport({ scale: 1 })
        return viewport.width / viewport.height
      } catch { return 1 / Math.SQRT2 }
    })).then(sizes => { if (active) setDimensions(sizes) })
    return () => { active = false; activeNavigation.current?.abort() }
  }, [pdf])

  useLayoutEffect(() => {
    if (!dimensions || (syncedPage.current === page && lastFullscreen.current === fullscreen)) return
    activeNavigation.current?.abort()
    syncedPage.current = page
    lastFullscreen.current = fullscreen
    scrollToPosition(readingPosition.current.page === page ? readingPosition.current : { page, left: 0, top: 0 })
  }, [dimensions, fullscreen, page])

  const reportVisiblePage = useEffectEvent((next: number) => {
    if (next !== syncedPage.current && navigateToPage?.(next)) syncedPage.current = next
  })

  useEffect(() => {
    const root = stack.current
    if (!root || !dimensions) return
    const pages = Array.from(root.children)
    let measuredWidth = 0
    const resize = new ResizeObserver(([entry]) => {
      const nextWidth = Math.floor(entry.contentRect.width)
      if (measuredWidth && nextWidth && measuredWidth !== nextWidth && lastScrollTop.current !== null) {
        scrollToPosition(readingPosition.current)
      }
      measuredWidth = nextWidth
      setWidth(nextWidth)
    })
    resize.observe(root)
    const observer = new IntersectionObserver(entries => {
      setNearbyPages(previous => {
        const next = new Set(previous)
        for (const entry of entries) {
          const index = Number((entry.target as HTMLElement).dataset.pdfPage)
          if (entry.isIntersecting) next.add(index)
          else next.delete(index)
        }
        return next
      })
    }, { root: fullscreen ? root.closest('.reading-page-pan') : null, rootMargin: '350px 0px' })
    pages.forEach(element => observer.observe(element))
    return () => { resize.disconnect(); observer.disconnect() }
  }, [dimensions, fullscreen])

  useEffect(() => {
    const root = stack.current
    if (!root || !dimensions || navigationPaused) return
    const pages = Array.from(root.children)
    const toolbar = root.closest('.reading-workspace')?.querySelector('.cent-reader-toolbar')
    const pan = root.closest('.reading-page-pan')
    let frame = 0
    function updatePage() {
      frame = 0
      const position = root!.getBoundingClientRect()
      if (lastScrollTop.current === position.top) return
      const pane = fullscreen ? pan?.getBoundingClientRect() : null
      const top = pane?.top ?? Math.max(0, toolbar?.getBoundingClientRect().bottom ?? 0)
      const bottom = pane?.bottom ?? window.innerHeight
      if (position.bottom <= top || position.top >= bottom) return
      lastScrollTop.current = position.top
      const endOfDocument = position.top < top && position.bottom <= bottom
      const line = endOfDocument ? position.bottom - 1 : Math.min(position.bottom - 1, top + (bottom - top) / 4)
      const next = pages.findIndex(element => element.getBoundingClientRect().bottom > line)
      if (next === -1) return
      const bounds = pages[next].getBoundingClientRect()
      readingPosition.current = { page: next + 1, left: 0, top: percentage(top - bounds.top, bounds.height) }
      reportVisiblePage(next + 1)
    }
    function onScroll() {
      if (!frame) frame = requestAnimationFrame(updatePage)
    }
    window.addEventListener('scroll', onScroll, { capture: true, passive: true })
    onScroll()
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [dimensions, fullscreen, navigationPaused])

  if (!dimensions) return <Skeleton label="در حال آماده‌سازی صفحات PDF…"/>
  return <div ref={stack} className="original-pdf-stack">
    {dimensions.map((ratio, index) => {
      const number = index + 1
      return <div key={number} className="original-pdf-page" data-pdf-page={number} style={{ aspectRatio: ratio }} tabIndex={-1}
        onClick={event => {
          if (!onPageClick || window.getSelection()?.toString()) return
          const bounds = event.currentTarget.getBoundingClientRect()
          const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height))
          if (onPageClick(number, y) && syncedPage.current !== number) {
            syncedPage.current = number
            readingPosition.current = { page: number, left: 0, top: 0 }
          }
        }}>
        {width > 0 && nearbyPages.has(number) && <OriginalPdfPage pdf={pdf} TextLayer={Layer} page={number} width={width}
          layerConfig={layerConfig} activateControl={activateControl} selectableText={selectableText} watermark={watermark}/>}
        <div className="original-pdf-destination" aria-hidden="true"/>
        {watermark && <span className="original-lesson-watermark" aria-hidden="true">{watermark}</span>}
        {renderPageOverlay?.(number)}
      </div>
    })}
  </div>
}

function drawPdfWatermark(surface: HTMLCanvasElement, watermark: string) {
  const ctx = surface.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = 'rgba(38, 55, 74, .19)'
  ctx.font = `${Math.max(11, Math.round(surface.width / 52))}px Arial`
  ctx.textAlign = 'center'
  for (let y = surface.height * 0.18; y < surface.height * 0.95; y += surface.height / 4) {
    ctx.save()
    ctx.translate(surface.width / 2, y)
    ctx.rotate(-Math.PI / 7)
    ctx.fillText(watermark, 0, 0, surface.width * 0.86)
    ctx.restore()
  }
}

function OriginalPdfPage({ pdf, TextLayer: Layer, page, width, layerConfig, activateControl, selectableText, watermark }: {
  pdf: PDFDocumentProxy; TextLayer: typeof TextLayer; page: number; width: number; layerConfig: Promise<PdfLayers>
  activateControl: (action: PdfAction) => Promise<void>
  selectableText: boolean; watermark?: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [controls, setControls] = useState<PdfControl[]>([])

  useEffect(() => {
    const surface = canvas.current, layer = text.current
    if (!width || !surface) return
    let done = false
    let render: RenderTask | undefined
    let textLayer: TextLayer | undefined
    async function draw(surface: HTMLCanvasElement) {
      const source = await pdf.getPage(page)
      if (done) return
      setFailed(false)
      const scale = width / source.getViewport({ scale: 1 }).width
      const viewport = source.getViewport({ scale })
      const ratio = Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(viewport.width, viewport.height))
      const scratch = document.createElement('canvas')
      scratch.width = Math.ceil(viewport.width * ratio)
      scratch.height = Math.ceil(viewport.height * ratio)
      render = source.render({ canvas: scratch, viewport, transform: [ratio, 0, 0, ratio, 0, 0], background: '#fff', optionalContentConfigPromise: layerConfig })
      await render.promise
      if (done) return
      if (watermark) drawPdfWatermark(scratch, watermark)
      surface.width = scratch.width
      surface.height = scratch.height
      surface.getContext('2d')?.drawImage(scratch, 0, 0)
      void getPdfControls(source, viewport).then(items => {
        if (!done) setControls(items)
      }).catch(() => {
        if (!done) setControls([])
      })
      if (!layer) return
      layer.replaceChildren()
      layer.style.setProperty('--total-scale-factor', String(scale * source.userUnit))
      textLayer = new Layer({ textContentSource: source.streamTextContent(), container: layer, viewport })
      await textLayer.render()
    }
    void draw(surface).catch(() => { if (!done) setFailed(true) })
    return () => { done = true; render?.cancel(); textLayer?.cancel(); layer?.replaceChildren() }
  }, [pdf, Layer, page, width, layerConfig, selectableText, watermark])

  return <>
    <canvas ref={canvas} role="img" aria-label={`صفحه ${page} از فایل اصلی`}/>
    {selectableText && <div ref={text} className="original-pdf-text"/>}
    {!failed && controls.map(({ id, label, action, left, top, width, height }) => (
      <button key={id} type="button" className="original-pdf-link" aria-label={label}
        style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
        onClick={event => { event.stopPropagation(); void activateControl(action) }}/>
    ))}
    {failed && <Notice tone="error" live="assertive">این صفحه از فایل PDF باز نشد.</Notice>}
  </>
}
