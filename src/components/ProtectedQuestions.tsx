import { useEffect, useRef, type ReactNode, type SyntheticEvent } from 'react'

const prevent = (event: SyntheticEvent) => event.preventDefault()

export function ProtectedQuestions({ attemptId, children }: { attemptId?: string; children: ReactNode }) {
  const surface = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = surface.current
    if (!node) return
    let captureTimer: number | undefined
    let capture = false
    let focused = document.hasFocus()
    const update = () => {
      node.toggleAttribute('data-concealed', document.hidden || !focused || capture)
    }
    const blur = () => { focused = false; update() }
    const focus = () => { focused = true; update() }
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'PrintScreen') return
      event.preventDefault()
      capture = true
      update()
      window.clearTimeout(captureTimer)
      captureTimer = window.setTimeout(() => { capture = false; update() }, 1200)
    }
    document.addEventListener('visibilitychange', update)
    window.addEventListener('blur', blur)
    window.addEventListener('focus', focus)
    window.addEventListener('keydown', key, true)
    update()
    return () => {
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('blur', blur)
      window.removeEventListener('focus', focus)
      window.removeEventListener('keydown', key, true)
      window.clearTimeout(captureTimer)
    }
  }, [])

  const mark = attemptId ? `IT-${attemptId.replaceAll('-', '').slice(0, 12).toUpperCase()}` : null
  return <div ref={surface} className="protected-questions" onCopyCapture={prevent} onCutCapture={prevent}
    onContextMenuCapture={prevent} onDragStartCapture={prevent}>
    <div className="protected-questions-body">
      {children}
      {mark && <div className="protected-questions-watermarks" aria-hidden="true" dir="ltr">
        <span>{mark}</span><span>{mark}</span><span>{mark}</span>
      </div>}
    </div>
    <p className="protected-questions-cover" lang="fa" dir="rtl">برای دیدن سؤال‌ها به این پنجره برگرد.</p>
  </div>
}
