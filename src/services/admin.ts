import { centRequest } from './cent'

export const adminRoles = ['ADMIN', 'SuperAdmin', 'UserManager', 'ContentManager', 'ExamManager', 'FinanceManager'] as const
export function isAdminRole(role?: string) { return adminRoles.some(r => r === role) }
export type Permission = 'overview' | 'users' | 'content' | 'exams' | 'finance' | 'roles' | 'settings'
export interface AdminAccess { role: string; permissions: Permission[] }
export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number }
export interface AdminUser { id: string; name: string; email: string; phone: string | null; role: string; createdAt: string; verifiedIdentity: boolean }
export interface AdminOrder { id: string; title: string; kind: string; amountRial: number; status: string; provider: string; reference: string | null; createdAt: string; paidAt: string | null; userEmail: string; userPhone: string | null }
export interface AdminResource { id: string; title: string; trainingId: string; sortOrder: number; pageCount: number; published: boolean; sourceId: string | null; originalFileName?: string | null; replacementDraft?: boolean }
export interface AdminSubscription { id: string; userId: string; orderId: string; startsAt: string; expiresAt: string | null; revokedAt: string | null; title: string; userEmail: string; userPhone: string | null }
export interface AdminQuestion { id: string; subject: string; topic: string; topicId: string | null; difficulty: 'easy' | 'medium' | 'hard'; text: string; optionsJson: string; correctAnswer: number; explanation: string; figureSvg?: string | null; imageFile?: string | null; kind: 'both' | 'diagnostic' | 'simulator' | 'practice' | 'package-only'; active: boolean; managedByRelease: boolean }
export type ImageSelection = File | null | undefined

export async function questionImageInput(selection: ImageSelection) {
  if (selection === undefined) return undefined
  if (selection === null) return { dataUrl: null }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('خواندن فایل تصویر سؤال انجام نشد.'))
    reader.readAsDataURL(selection)
  })
  return { dataUrl }
}

export interface AdminAssessment { id: string; kind?: 'diagnostic' | 'simulator'; label: string; custom?: boolean; configurationRevision: string; status: string; availableForNewStarts: boolean; syllabusRevisionId: string | null; contentReleaseId: string | null; revision: number }
export interface AdminOverview { asOf: string; users: number; resources: number; publishedResources: number; availableAssessments: number; submittedAttempts: number; finance: null | { orders: number; paid: number; pending: number; incomeRial: number; activeSubscriptions: number } }
export interface AdminReport { start: string; end: string; days: number; registrations: { year: number; month: number; day: number; count: number }[]; orders: { status: string; count: number }[]; attempts: { kind: string; started: number; submitted: number }[] }
export const adminContact = (email: string, phone?: string | null) => phone || (email && !email.toLowerCase().endsWith('@accounts.itatest.invalid') ? email : '—')
export const roleLabel = (role: string) => ({ ADMIN: 'مدیر ارشد', SuperAdmin: 'مدیر ارشد', UserManager: 'مدیر کاربران', ContentManager: 'مدیر محتوا', ExamManager: 'مدیر آزمون', FinanceManager: 'مدیر مالی', STUDENT: 'دانشجو' }[role] || 'نقش ناشناخته')
export const statusLabel = (status: string) => ({ PAID: 'تأییدشده', PENDING: 'در انتظار', FAILED: 'ناموفق', CANCELLED: 'لغوشده', DRAFT: 'پیش‌نویس', PUBLISHED: 'منتشرشده', ARCHIVED: 'بایگانی' }[status] || 'نامشخص')
export const permissionLabel = (permission: string) => ({ overview: 'نمای کلی', users: 'کاربران', content: 'محتوا و منابع', exams: 'آزمون‌ها', finance: 'مالی', roles: 'نقش‌ها و گزارش‌ها', settings: 'تنظیمات' }[permission] || permission)
export function adminPermission(path: string): Permission {
  if (/^\/admin\/(users)(\/|$)/.test(path)) return 'users'
  if (/^\/admin\/(resources|content|content-preview|subjects)(\/|$)/.test(path)) return 'content'
  if (/^\/admin\/(assessments|questions|diagnostics|simulators)(\/|$)/.test(path)) return 'exams'
  if (/^\/admin\/(orders|finance|subscriptions|packages|discounts)(\/|$)/.test(path)) return 'finance'
  if (/^\/admin\/(roles|reports|audit)(\/|$)/.test(path)) return 'roles'
  if (/^\/admin\/settings(\/|$)/.test(path)) return 'settings'
  return 'overview'
}
export const admin = {
  access: () => centRequest<AdminAccess>('/admin/access'),
  overview: () => centRequest<AdminOverview>('/admin/overview'),
  list: <T,>(path: string, page: number, search: string, status: string, size = 20, kind = '') => {
    const query = new URLSearchParams({ page: String(page), size: String(size), search, status })
    if (path === 'users') query.set('role', status)
    if (kind) query.set('kind', kind)
    return centRequest<Paged<T>>(`/admin/${path}?${query}`)
  },
  detail: <T,>(path: string, id: string) => centRequest<T>(`/admin/${path}/${encodeURIComponent(id)}`),
  reports: (days: number) => centRequest<AdminReport>(`/admin/reports?days=${days}`),
}
