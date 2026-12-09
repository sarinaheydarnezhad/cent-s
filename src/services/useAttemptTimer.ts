import { useEffect, useState } from 'react'
import { cent } from './cent'

export function useAttemptTimer(id: string | undefined) {
  const [timer, setTimer] = useState<{ id: string; seconds: number; running: boolean }>()
  useEffect(() => {
    if (!id) return
    const attemptId = id
    let active = true
    let focused = document.hasFocus()
    let token: string | null = null
    let running = false
    let syncing = false
    let finished = false
    let known = false
    let milliseconds = 0
    let anchor = performance.now()
    const remaining = () => Math.max(0, milliseconds - (running ? performance.now() - anchor : 0))
    function show() {
      if (active && known) setTimer({ id: attemptId, seconds: Math.ceil(remaining() / 1000), running })
    }
    const pause = (lease: string) => void cent.examPresence(attemptId, lease, 'pause').catch(() => {})
    function leave() {
      if (token) pause(token)
      token = null
      milliseconds = remaining()
      running = false
      show()
    }
    async function sync() {
      if (!active || syncing || finished || !focused || document.hidden || !navigator.onLine) return
      const hadToken = token !== null
      const lease = token ?? crypto.randomUUID()
      token = lease
      syncing = true
      try {
        const timing = await cent.examPresence(attemptId, lease, hadToken ? 'heartbeat' : 'resume')
        if (token !== lease) { pause(lease); return }
        milliseconds = timing.remainingMilliseconds
        known = true
        anchor = performance.now()
        running = timing.running
        finished = milliseconds <= 0
        show()
      } catch {
        if (token === lease) leave()
      } finally { syncing = false }
    }
    const focus = () => { focused = true; void sync() }
    const blur = () => { focused = false; leave() }
    const visibility = () => { if (document.hidden) leave(); else void sync() }
    window.addEventListener('focus', focus)
    window.addEventListener('blur', blur)
    window.addEventListener('pagehide', leave)
    window.addEventListener('pageshow', sync)
    window.addEventListener('offline', leave)
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', visibility)
    void sync()
    const pulse = window.setInterval(sync, 5000)
    const tick = window.setInterval(() => { if (running) show() }, 250)
    return () => {
      active = false
      leave()
      window.clearInterval(pulse)
      window.clearInterval(tick)
      window.removeEventListener('focus', focus)
      window.removeEventListener('blur', blur)
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('offline', leave)
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [id])
  return timer?.id === id ? timer : undefined
}
