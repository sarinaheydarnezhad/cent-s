import type { AIAnalysis, DiagnosticResult, SessionUser } from '../types'

export interface Training { id: string; title: string; description: string; includedInSubscription: boolean; published: boolean }
export interface StudyGoal { dailyPages: number; studyDays: number[]; examDate: string | null }
export interface StudyActivity { streakDays: number; studiedToday: boolean }
export interface StudyDocument { id: string; trainingId: string; sourceId?: string | null; courseCode?: string; title: string; pageCount: number; sortOrder: number; published?: boolean }
export interface StudyNote { id: string; documentId: string; documentTitle?: string; page: number; anchorY: number; anchorJson?: string | null; body: string; revision: number; updatedAt: string }
export interface StudyProgress { documentId: string; lastPage: number; furthestPage: number; updatedAt: string }
export interface Entitlement { id: string; orderId?: string; kind: 'TRAINING' | 'SUBSCRIPTION' | 'SUBJECT_ORDER'; trainingId: string | null; startsAt: string; expiresAt: string | null; revokedAt: string | null }
export interface Library { trainings: Training[]; documents: StudyDocument[]; notes: { documentId: string; count: number }[]; progress: StudyProgress[]; entitlements: Entitlement[]; subjectAccess?: { subjectId: string; startsAt: string; expiresAt: string | null; revokedAt: string | null }[]; hasSubscription: boolean; readableTrainingIds: string[]; readableDocumentIds?: string[] }
export interface PurchaseOrder { id: string; title: string; kind: string; amountRial: number; status: string; provider: string; reference: string | null; createdAt: string; paidAt?: string | null; productId?: string | null; requestId?: string; trainingId?: string | null; durationDays?: number | null }
export interface CheckoutResponse { id: string; redirectUrl: string; status?: string; amountRial?: number; provider?: string }
export interface OriginalLessonFile { name: string; format: 'html' | 'pdf'; revision: string }
interface ReaderContent { revision: string; payload: string }
export interface StudyData { document: StudyDocument; sections: { title: string; startPage: number }[]; notes: StudyNote[]; progress: StudyProgress | null; watermark: string; originalFile?: OriginalLessonFile | null }
export interface ExamQuestion { id: string; subject: string; topic: string; topicId?: string; sourceSectionId?: string; figureSvg?: string; imageFile?: string | null; passageId?: string | null; difficulty: 'easy' | 'medium' | 'hard'; text: string; options: string[] }
export interface ExamAttempt { id: string; kind: string; expiresAt: string; questions: ExamQuestion[]; contentContract?: 'passage-v1' | null; passages?: { id: string; text: string }[] }
export interface PlacementExam {
  id: string
  title: string
  courses: { code: string; title: string; questionCount: number; durationMinutes: number }[]
  priceRial: number
  discountPriceRial: number | null
  subscriptionOnly: boolean
  canStart: boolean
  canPurchase: boolean
  requestId: string | null
}
export interface ExamOutcome { result: DiagnosticResult; analysis: AIAnalysis; contentContract?: 'passage-v1' | null; passages?: { id: string; text: string }[]; review: { id: string; topic: string; correctAnswer: number; explanation: string; text?: string; options?: string[]; passageId?: string | null; figureSvg?: string | null; imageFile?: string | null }[] }
export interface CourseDirectory {
  courses: { code: string; title: string; englishTitle: string; sortOrder: number; active: boolean }[]
  topics: { id: string; courseCode: string; title: string }[] | null
}
export function courseTitle(directory: CourseDirectory | null, code: string) {
  return directory?.courses.find(course => course.code === code)?.title ?? code
}

export interface Curriculum { syllabusRevisionId?: string | null; courses: { code: string; title: string; trainingId: string; supportsLegacyAssessment?: boolean; sampleFileName?: string | null }[]; chapters: { id: string; title: string; courseCode: string; sourceId?: string; sortOrder?: number; questionCount?: number; practiceOnly?: boolean }[]; topics: { id: string; chapterId: string; courseCode: string; title: string; questionCount: number; contentContract?: 'passage-v1' | null; practiceOnly?: boolean }[]; documents: StudyDocument[] }
export interface MasteryTopic { id: string; chapterId: string; title: string; evidenceQuestions: number; availableQuestions: number; accuracyPercentage: number | null; masteryPercentage: number | null; status: string }
export interface MasteryReport { courses: { code: string; title: string; totalTopics: number; assessedTopics: number; coveragePercentage: number; confirmedProgressPercentage: number; assessedAccuracyPercentage: number | null; topics: MasteryTopic[] }[] }
export interface SourceSection { id: string; topicId: string | null; heading: string; sortOrder: number; text: string; pilotHtml?: string | null; delivery?: string | null; pilot?: boolean; contentRevision?: string; watermark?: string; assets?: { id: string; mime: string; alt: string }[]; findings?: string[]; subject?: string }
export interface AuthSession { token: string; expiresAt: string; user: SessionUser }

export const centApiBase = (import.meta.env.VITE_CENT_API_URL || '/api/cent/v1').replace(/\/$/, '')
const tokenKey = 'cent:session:v1'
const expiryKey = 'cent:session-expiry:v1'
function readSession(key: string): string | null {
  try { return sessionStorage.getItem(key) } catch { return null }
}
export const session = {
  get: () => {
    const expiresAt = readSession(expiryKey)
    if (expiresAt && (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now())) {
      session.clear()
      return null
    }
    return readSession(tokenKey)
  },
  expiresAt: () => readSession(expiryKey),
  set: (token: string, expiresAt?: string) => {
    if (expiresAt !== undefined && (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now())) {
      throw new Error('مهلت ورود پایان یافته است؛ دوباره وارد شوید.')
    }
    try {
      if (expiresAt) sessionStorage.setItem(expiryKey, expiresAt)
      else sessionStorage.removeItem(expiryKey)
      sessionStorage.setItem(tokenKey, token)
    } catch (error) { session.clear(); throw error }
  },
  clear: () => {
    try { sessionStorage.removeItem(tokenKey); sessionStorage.removeItem(expiryKey) } catch { /* Storage may be blocked by the browser. */ }
  },
}
export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string, public retryAfterMs?: number) { super(message) }
}
export async function centRequest<T>(path: string, init: RequestInit & { asBlob?: boolean } = {}, retry = 0): Promise<T> {
  const { asBlob, ...request } = init
  const token = session.get()
  const headers = new Headers(init.headers)
  if (!(init.body instanceof Blob) && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(centApiBase + path, { ...request, headers, cache: 'no-store', credentials: 'omit' })
  if (!response.ok) {
    const sectionDelivery = /^\/documents\/[^/]+\/(source-sections\/[^/]+(\/assets\/[a-f0-9]+)?|pages\/\d+)$/i.test(path) || /^\/admin\/documents\/[^/]+\/preview\/[^/]+(\/assets\/[a-f0-9]+)?$/i.test(path)
    const delaySeconds = Number(response.headers.get('Retry-After')) || 1
    const retryableRead = !init.method || init.method === 'GET' ||
      (init.method === 'POST' && path.endsWith('/reader-content') && delaySeconds <= 5)
    // Long pilot cooldowns go to the retry UI; never retry earlier than the server permits.
    if (retryableRead && [429, 503].includes(response.status) && retry < 2 && !init.signal?.aborted && (!sectionDelivery || delaySeconds <= 120)) {
      const delay = Math.min(sectionDelivery ? 120 : 5, delaySeconds) * 1000
      await new Promise(resolve => setTimeout(resolve, delay))
      if (session.get() === token) return centRequest<T>(path, init, retry + 1)
    }
    const payload = await response.json().catch(() => ({}))
    if (response.status === 401 && token && session.get() === token && !path.startsWith('/auth/')) window.dispatchEvent(new Event('cent:session-expired'))
    const retryAfter = response.headers.get('Retry-After')
    const retryAfterMs = retryAfter === null ? undefined : /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Math.max(0, Date.parse(retryAfter) - Date.now())
    throw new ApiError(payload.message || (response.status === 429 ? 'درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.' : 'ارتباط با سرویس برقرار نشد.'), response.status, payload.code, Number.isFinite(retryAfterMs) ? retryAfterMs : undefined)
  }
  if (response.status === 204) return undefined as T
  if (asBlob || response.headers.get('Content-Type')?.startsWith('image/')) return await response.blob() as T
  return response.json() as Promise<T>
}
const post = <T>(path: string, body: unknown) => centRequest<T>(path, { method: 'POST', body: JSON.stringify(body) })

async function loadReaderContent(id: string, revision: string, signal: AbortSignal, preview: boolean) {
  const path = preview ? `/admin/documents/${id}/preview/reader-content` : `/documents/${id}/reader-content`
  const data = await centRequest<ReaderContent>(path, { method: 'POST', signal })
  if (typeof data?.payload !== 'string' || !data.payload) {
    throw new ApiError('محتوای درس به مرورگر نرسید. افزونه‌های دانلود خودکار را بررسی کنید و دوباره تلاش کنید.', 502, 'reader_content_empty')
  }
  if (data.revision !== revision) {
    throw new ApiError('فایل درس تغییر کرده است. صفحه را دوباره بارگذاری کنید.', 409, 'lesson_revision_changed')
  }
  const decoded = atob(data.payload)
  const bytes = new Uint8Array(decoded.length)
  for (let index = 0; index < decoded.length; index++) bytes[index] = decoded.charCodeAt(index)
  return bytes
}

async function loadCurriculum(): Promise<Curriculum> {
  const data = await centRequest<Curriculum>('/curriculum')
  if (!data || ![data.courses, data.chapters, data.topics, data.documents].every(Array.isArray)) {
    throw new ApiError('فهرست درس‌ها موقتاً در دسترس نیست. کمی بعد دوباره تلاش کنید.', 503, 'curriculum_unavailable')
  }
  return data
}
// Keep navigation back to the dashboard behind any last-position save in flight.
let pendingStudyProgress: Promise<unknown> = Promise.resolve()
function saveStudyProgress(id: string, page: number) {
  const token = session.get()
  const request = pendingStudyProgress.then(() => {
    if (session.get() !== token) throw new Error('Study session changed before progress was saved.')
    return centRequest<StudyProgress>(`/documents/${id}/progress`, {
      method: 'PUT', body: JSON.stringify({ page }), keepalive: true,
    })
  })
  pendingStudyProgress = request.catch(() => {})
  void request.then(() => window.dispatchEvent(new Event('cent:study-progress')), () => {})
  return request
}

export const cent = {
  me: () => centRequest<SessionUser>('/me'),
  studyGoal: () => centRequest<StudyGoal>('/me/study-goal'),
  studyActivity: () => centRequest<StudyActivity>('/me/study-activity'),
  saveStudyGoal: (goal: StudyGoal) => centRequest<StudyGoal>('/me/study-goal', { method: 'PUT', body: JSON.stringify(goal) }),
  updateName: (name: string) => centRequest<SessionUser>('/me', {
    method: 'PATCH', body: JSON.stringify({ name }), signal: AbortSignal.timeout(15_000),
  }),
  logout: () => post<void>('/auth/logout', {}),
  status: () => centRequest<{ payments: string }>('/status'),
  library: async () => { await pendingStudyProgress; return centRequest<Library>('/me/library') },
  orders: () => centRequest<PurchaseOrder[]>('/me/orders'),
  notes: () => centRequest<StudyNote[]>('/me/notes'),
  document: (id: string) => centRequest<StudyData>(`/documents/${id}`),
  contentPreview: (id: string) => centRequest<{ document: StudyDocument; sections: { id: string; heading: string; sortOrder: number }[]; originalFile?: OriginalLessonFile | null }>(`/admin/documents/${id}/preview/`),
  readerContent: loadReaderContent,
  previewSection: (id: string, section: string) => centRequest<SourceSection>(`/admin/documents/${id}/preview/${section}`),
  sourceSection: (id: string, section: string, signal?: AbortSignal) => centRequest<SourceSection>(`/documents/${id}/source-sections/${section}`, { signal }),
  asset: (id: string, section: string, asset: string, signal: AbortSignal, preview = false) => centRequest<Blob>(preview ? `/admin/documents/${id}/preview/${section}/assets/${asset}` : `/documents/${id}/source-sections/${section}/assets/${asset}`, { signal }),
  sourceSections: (id: string) => centRequest<SourceSection[]>(`/documents/${id}/source-sections`),
  courses: () => centRequest<CourseDirectory>('/courses'),
  coursesWithTopics: () => centRequest<CourseDirectory>('/courses?includeTopics=true'),
  curriculum: loadCurriculum,
  chapterPractice: () => centRequest<{ chapterIds: string[] }>('/me/chapter-practice'),
  mastery: async () => {
    const curriculum = await loadCurriculum()
    return centRequest<MasteryReport>(`/me/mastery${curriculum.syllabusRevisionId ? `?syllabusRevisionId=${encodeURIComponent(curriculum.syllabusRevisionId)}` : ''}`)
  },
  page: (id: string, page: number, signal: AbortSignal) => centRequest<Blob>(`/documents/${id}/pages/${page}`, { signal }),
  saveNote: (note: Pick<StudyNote, 'id' | 'documentId' | 'page' | 'anchorY' | 'anchorJson' | 'body' | 'revision'>) => centRequest<StudyNote>(`/notes/${note.id}`, { method: 'PUT', body: JSON.stringify(note) }),
  deleteNote: (note: StudyNote) => centRequest<void>(`/notes/${note.id}?revision=${note.revision}`, { method: 'DELETE' }),
  progress: saveStudyProgress,
  verify: (id: string) => post<{ paid: boolean }>(`/me/orders/${id}/verify`, {}),
  placementExam: () => centRequest<{ exam: PlacementExam | null }>('/placement-exam'),
  startExam: async (kind: string, requestId: string, courseSelection?: string | string[], topicId?: string, versionId?: string, chapterId?: string) => {
    const course = typeof courseSelection === 'string' ? courseSelection : undefined
    const courses = Array.isArray(courseSelection) ? courseSelection : undefined
    const curriculum = kind === 'practice' ? await loadCurriculum() : null
    const passageAware = !!chapterId || curriculum?.topics.some(t => (!course || t.courseCode === course) && (!topicId || t.id === topicId) && (!chapterId || t.chapterId === chapterId) && t.contentContract === 'passage-v1')
    return post<ExamAttempt>('/attempts/', { kind, requestId, course, courses, topicId, versionId, chapterId, pauseWhenAway: true, ...(passageAware ? { contentContract: 'passage-v1' } : {}) })
  },
  submitExam: (id: string, answers: Record<string, number | null>) => post<ExamOutcome>(`/attempts/${id}/submit`, { answers }),
  resumeExam: (id: string, signal?: AbortSignal) => centRequest<ExamAttempt>(`/attempts/${encodeURIComponent(id)}/resume`, { signal }),
  examPresence: (id: string, presenceId: string, action: 'resume' | 'heartbeat' | 'pause') =>
    centRequest<{ remainingMilliseconds: number; running: boolean }>(`/attempts/${encodeURIComponent(id)}/presence`, {
      method: 'POST', body: JSON.stringify({ presenceId, action }), keepalive: action === 'pause',
    }),
  reviewedAssessments: () => centRequest<{ id: string; subject: string; title: string; durationMinutes: number; questionCount: number }[]>('/reviewed-assessments/'),
  startReviewedAssessment: (id: string, requestId: string) => post<ExamAttempt>(`/reviewed-assessments/${encodeURIComponent(id)}/start`, { requestId, pauseWhenAway: true }),
  outcome: (id: string) => centRequest<ExamOutcome>(`/attempts/${id}`),
  attempts: () => centRequest<{ id: string; kind: string; createdAt: string; resultJson: string }[]>('/attempts/'),
}
export const toman = (rial: number) => `${new Intl.NumberFormat('fa-IR').format(rial / 10)} تومان`
export const dateFa = (value: string) => new Date(value).toLocaleDateString('fa-IR')
