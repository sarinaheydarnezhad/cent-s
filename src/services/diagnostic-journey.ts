import { centRequest, type ExamQuestion } from './cent'
import { payablePrice, type CartSelection, type SalePlan, type StorePackage, type Subject } from './subjects'
import type { SmsChallenge } from './sms-auth'

export const journeyStorage = 'itatest:diagnostic-journey'
export const diagnosticCompletedStorage = 'itatest:diagnostic-completed'
export function markDiagnosticCompleted() {
  try { localStorage.setItem(diagnosticCompletedStorage, 'yes') } catch { /* Account history remains authoritative. */ }
}
export function hasCompletedDiagnostic() {
  try { return localStorage.getItem(diagnosticCompletedStorage) === 'yes' && !sessionStorage.getItem(journeyStorage) } catch { return false }
}
export const randomJourneyToken = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('')
let memoryDevice = ''
function device() {
  if (memoryDevice) return memoryDevice
  try {
    const stored = localStorage.getItem('itatest:diagnostic-device')
    memoryDevice = stored && /^[0-9a-f]{64}$/.test(stored) ? stored : randomJourneyToken()
    localStorage.setItem('itatest:diagnostic-device', memoryDevice)
  } catch { memoryDevice = randomJourneyToken() }
  return memoryDevice
}
export interface JourneyExam { id: string; title: string; courses: { code: string; title: string; questionCount: number; durationMinutes: number }[] }
export interface JourneyAttempt { id: string; versionId: string; courses: string[]; expiresAt: string; submittedAt: string | null; questions: ExamQuestion[]; answers: Record<string, number | null> | null }
const request = <T>(token: string, path: string, body?: unknown) => centRequest<T>('/diagnostic-journey' + path, {
  headers: { 'X-Diagnostic-Token': token, 'X-Diagnostic-Device': device() },
  ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
})
export const journeyApi = {
  eligibility: () => centRequest<{ firstAttempt: boolean }>('/diagnostic-journey/eligibility'),
  configuration: () => request<{ exam: JourneyExam | null }>('', '/configuration'),
  pages: () => centRequest<{ code: string; pages: number }[]>('/diagnostic-journey/pages'),
  start: (token: string, versionId: string, courses: string[]) => request<JourneyAttempt>(token, '/start', { versionId, courses }),
  resume: (token: string) => request<JourneyAttempt>(token, '/attempt'),
  save: (token: string, answers: Record<string, number | null>) => request<void>(token, '/answers', { answers }),
  submit: (token: string, answers: Record<string, number | null>) => request<{ ready: boolean }>(token, '/submit', { answers }),
  sms: (token: string, phone: string) => request<SmsChallenge>(token, '/sms/request', { phone }),
  claim: (token: string) => request<{ attemptId: string; hasPassword: boolean; returningStudent: boolean }>(token, '/claim', {}),
  profile: (password: string, name: string) => request<void>('', '/profile', { password, name }),
}

export interface JourneyOffer {
  key: string; title: string; pack: StorePackage | null; extras: Subject[]; subjects: string[]
  items: CartSelection[]; price: number; list: number; months: number
}
export function recommendJourney(need: string[], subjects: Subject[], packages: StorePackage[], months: number, owned = new Set<string>()) {
  const wanted = [...new Set(need)].filter(id => !owned.has(id))
  const plan = (plans: SalePlan[]) => plans.find(p => p.months === months)
  const available = subjects.filter(s => s.available && plan(s.plans) && !owned.has(s.subjectId))
  const make = (pack: StorePackage | null): JourneyOffer | null => {
    const extras = wanted.filter(id => !pack?.subjectIds.includes(id)).map(id => available.find(s => s.subjectId === id))
    if (extras.some(s => !s)) return null
    const courses = extras as Subject[]
    const plans = [...(pack ? [plan(pack.plans)!] : []), ...courses.map(s => plan(s.plans)!)]
    return { key: pack?.id ?? 'singles', title: pack ? pack.title + (courses.length ? ' + دورهٔ ' + courses.map(s => s.title).join('، ') : '') : courses.length === 1 ? 'دورهٔ ' + courses[0].title : `خرید تکی ${courses.length.toLocaleString('fa-IR')} دوره`,
      pack, extras: courses, subjects: [...new Set([...(pack?.subjectIds ?? []), ...courses.map(s => s.subjectId)])],
      items: [...(pack ? [{ id: pack.id, months, isPackage: true }] : []), ...courses.map(s => ({ id: s.subjectId, months, isPackage: false }))],
      price: plans.reduce((sum, p) => sum + payablePrice(p), 0), list: plans.reduce((sum, p) => sum + p.priceRial, 0), months }
  }
  if (!wanted.length) return { best: null, upgrade: null, alternatives: [] as JourneyOffer[] }
  const offers = [make(null), ...packages.filter(p => p.active && p.examsAvailable !== false && plan(p.plans) &&
    p.subjectIds.some(id => wanted.includes(id)) &&
    p.subjectIds.every(id => subjects.some(s => s.subjectId === id && s.available) && !owned.has(id))).map(make)]
    .filter((o): o is JourneyOffer => !!o).sort((a, b) => a.price - b.price || a.items.length - b.items.length || a.subjects.length - b.subjects.length)
  // The first recommendation contains exactly the requested subjects. A cheaper
  // broader package stays visible as an alternative rather than adding subjects.
  const best = offers.find(o => o.subjects.length === wanted.length && wanted.every(id => o.subjects.includes(id))) ?? null
  const alternatives = offers.filter(o => o.key !== best?.key)
  const upgrade = best ? alternatives.find(offer => {
    if (!offer.pack || offer.subjects.length <= best.subjects.length || !best.subjects.every(id => offer.subjects.includes(id))) return false
    const extraSubjects = offer.subjects.filter(id => !best.subjects.includes(id))
    if (extraSubjects.some(id => !available.some(s => s.subjectId === id))) return false
    const separatePrice = extraSubjects.reduce((sum, id) => sum + payablePrice(plan(available.find(s => s.subjectId === id)!.plans)!), 0)
    const step = offer.price - best.price
    return step < separatePrice && step <= best.price * 0.5
  }) ?? null : null
  return { best, upgrade, alternatives }
}

export function studySchedule(pages: { code: string; pages: number }[], subjectIds: string[], dailyPages = 15, days = 6) {
  const unique = [...new Set(subjectIds)]
  const total = unique.reduce((sum, id) => sum + (pages.find(p => p.code === id)?.pages ?? 0), 0)
  return { pages: total, weeks: Math.ceil(total / (dailyPages * days)), complete: unique.every(id => (pages.find(p => p.code === id)?.pages ?? 0) > 0) }
}
