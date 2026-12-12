import { centRequest, type CheckoutResponse, type PurchaseOrder, type Training } from './cent'

export interface ContentCounts { chapters: number; topics: number; lessons: number; exercises: number; questions: number }
export interface SalePlan { months: number; priceRial: number; salePriceRial: number | null }
export interface StorePackage { id: string; title: string; subjectIds: string[]; plans: SalePlan[]; active: boolean; examVersionIds?: string[]; examTitles?: string[]; examsAvailable?: boolean }
export interface CartSelection { id: string; months: number; isPackage: boolean }
export interface CartItem { selection: CartSelection; title: string; subjectIds: string[]; plan: SalePlan; examVersionIds?: string[] | null }
export interface Subject { subjectId: string; title: string; englishTitle: string; description: string; trainingId: string | null; priceRial: number; available: boolean; status: string; published: ContentCounts; reviewed: ContentCounts; draft: ContentCounts; plans: SalePlan[] }
export interface SubjectAccess { id: string; subjectId: string; orderId: string; startsAt: string; expiresAt: string | null; revokedAt: string | null }
export interface AppliedDiscount { id: string; code: string; amountRial: number }
export interface SubjectQuote { id: string; subjectIds: string[]; distinctCount: number; subtotalRial: number; discountPercent: number; discountRial: number; payableRial: number; currency: string; pricingVersion: string; termPolicy: string; expiresAt: string; items?: CartItem[] | null; codeDiscount?: AppliedDiscount | null; lines: { subjectId: string; title: string; listRial: number; discountRial: number; payableRial: number; currentAccessEnd: string | null; months?: number }[] }
const post = <T>(path: string, body: unknown) => centRequest<T>(path, { method: 'POST', body: JSON.stringify(body) })
export const toman = (rial: number) => `${new Intl.NumberFormat('fa-IR').format(rial / 10)} تومان`
export const durationLabel = (months: number) => months === 0 ? 'دائمی' : `${months.toLocaleString('fa-IR')} ماه`
export const priceLabel = (amountRial: number) => amountRial === 0 ? 'رایگان' : toman(amountRial)
export const payablePrice = (plan: SalePlan) => plan.salePriceRial ?? plan.priceRial
export const subjectState = (a: SubjectAccess, now = Date.now()) => a.revokedAt ? 'لغوشده' : a.expiresAt && Date.parse(a.expiresAt) <= now ? 'پایان‌یافته' : Date.parse(a.startsAt) > now ? 'دورهٔ بعدی' : 'فعال'
export const subjectsApi = {
  catalog: () => centRequest<{ subjects: Subject[]; packages: StorePackage[]; trainings?: Training[] }>('/catalog'),
  access: () => centRequest<SubjectAccess[]>('/me/subject-access'),
  quote: (items: CartSelection[]) => post<SubjectQuote>('/cart-quotes', { items }),
  readQuote: (id: string) => centRequest<SubjectQuote>(`/subject-quotes/${id}`),
  applyDiscount: (id: string, code: string) => post<SubjectQuote>(`/subject-quotes/${id}/discount`, { code }),
  checkout: (quoteId: string, requestId: string) => post<CheckoutResponse>('/subject-checkout', { quoteId, requestId }),
  resume: (id: string) => post<CheckoutResponse>(`/me/orders/${id}/resume`, {}),
  detail: (id: string) => centRequest<{ order: PurchaseOrder; quote: SubjectQuote | null; access: SubjectAccess[] }>(`/me/orders/${id}`),
  developmentPayment: (id: string, outcome: string) => post<{ redirectUrl: string }>(`/development/payments/${id}`, { outcome }),
}
