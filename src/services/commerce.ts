import { ApiError, cent, centApiBase, type Library } from './cent'

export const rial = (value: number) => `${new Intl.NumberFormat('fa-IR').format(value)} ریال`
export const numberFa = (value: number) => new Intl.NumberFormat('fa-IR').format(value)

export function openPaymentPage(url: URL) {
  if (url.origin !== 'https://gateway.zibal.ir' || !/^\/start\/[1-9]\d{0,18}$/.test(url.pathname)) {
    window.location.assign(url.href)
    return
  }
  // Zibal checks the storefront origin. Keep the rest of the checkout URL private.
  const link = document.createElement('a')
  link.referrerPolicy = 'origin'
  link.href = url.href
  link.click()
}

export function zibalCallbackUrl(query: URLSearchParams, origin: string) {
  const trackId = query.get('trackId') ?? ''
  const orderId = query.get('orderId') ?? ''
  if (!/^[1-9]\d{0,18}$/.test(trackId) || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(orderId)) return null
  const url = new URL(`${centApiBase}/payments/zibal/callback`, origin)
  url.search = new URLSearchParams({ trackId, orderId }).toString()
  return url
}

export function paymentProviderLabel(provider: string) {
  switch (provider) {
    case 'NO_PAYMENT': return 'بدون پرداخت'
    case 'MOCK': return 'پرداخت آزمایشی'
    case 'SANDBOX': return 'زرین‌پال · محیط آزمایشی'
    case 'ZARINPAL': return 'زرین‌پال'
    case 'ZIBAL_SANDBOX': return 'زیبال · محیط آزمایشی'
    case 'ZIBAL': return 'زیبال'
    default: return 'اطلاعات روش پرداخت در دسترس نیست'
  }
}
export function ownsTraining(library: Library | null, trainingId?: string | null) {
  return !!trainingId && !!library?.entitlements.some(e => e.kind === 'TRAINING' && e.trainingId === trainingId && !e.revokedAt && e.expiresAt === null)
}
export function hasCoursePurchase(library: Library | null, subjectId?: string, trainingId?: string | null, now = Date.now()) {
  return (!!trainingId && !!library?.entitlements.some(e => e.kind === 'TRAINING' && e.trainingId === trainingId &&
    !e.revokedAt && (e.expiresAt === null || Date.parse(e.expiresAt) > now))) ||
    (!!subjectId && !!library?.subjectAccess?.some(item => item.subjectId === subjectId && !item.revokedAt &&
      (item.expiresAt === null || Date.parse(item.expiresAt) > now)))
}
export function subscriptionIntervals(library: Library, now = Date.now()) {
  return library.entitlements.filter(e => e.kind === 'SUBSCRIPTION' && !e.revokedAt && e.expiresAt)
    .map(e => ({ ...e, state: Date.parse(e.startsAt) > now ? 'upcoming' : Date.parse(e.expiresAt!) <= now ? 'expired' : 'current' }))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
}
export function paymentFeedback(error: unknown): string {
  if (!(error instanceof ApiError)) return 'نتونستیم وضعیت پرداخت رو دریافت کنیم. سفارش ممکنه ثبت شده باشه؛ با همون درخواست دوباره بررسی کن.'
  if (error.status === 401) return 'برای ادامه بررسی پرداخت، دوباره وارد حسابت شو. درخواست قبلی حفظ شده.'
  if (error.status === 429) return 'درخواست‌ها زیاد شده؛ بعد از زمان انتظار دوباره وضعیت رو بررسی کن.'
  switch (error.code) {
    case 'already_owned': return 'این آموزش رو قبلاً خریده‌ای. دسترسی فعلی رو از کتابخانه بررسی کن.'
    case 'pending_subject_order': return 'برای این آموزش یک پرداخت در انتظار داری. وضعیت همان سفارش را در سوابق خرید بررسی کن.'
    case 'payments_not_configured': return 'پرداخت فعلاً در دسترس نیست. بعداً از همین سفارش ادامه بده.'
    case 'gateway_rejected': return 'درخواست اتصال به درگاه پذیرفته نشد. می‌تونی همین درخواست رو دوباره ادامه بدی.'
    case 'gateway_invalid_response': return 'پاسخ قابل تأییدی از درگاه نرسید. وضعیت سفارش رو بررسی کن؛ پرداخت تازه‌ای شروع نکن.'
    case 'mock_payment_disabled':
    case 'invalid_payment_provider': return 'ادامه این پرداخت فعلاً در دسترس نیست و به بررسی پشتیبانی نیاز داره. سفارش قبلی رو نگه دار.'
    case 'temporarily_unavailable': return 'ارتباط بررسی پرداخت موقتاً برقرار نشد. وضعیت سفارش رو دوباره بررسی کن؛ درخواست قبلی حفظ شده.'
    case 'access_required': return 'دسترسی فعلی رو از کتابخانه بررسی کن؛ تأیید پرداخت با مجوز مطالعه تفاوت داره.'
    default: return error.status === 404 ? 'این محصول یا سفارش در دسترس نیست. فهرست منابع و سوابق خریدت رو بررسی کن.' : 'ادامه این درخواست ممکن نشد. اول وضعیت سفارش رو بررسی کن و شناسه درخواست قبلی رو تغییر نده.'
  }
}
export async function checkPayment(id: string, api = cent) {
  const before = await api.orders()
  if (!before.some(order => order.id === id)) throw new ApiError('سفارش پیدا نشد.', 404)
  let verificationError: unknown = null
  try { await api.verify(id) } catch (error) { verificationError = error }
  const [orders, access] = await Promise.all([api.orders(), api.library().then(data => ({ data, error: null as unknown })).catch(error => ({ data: null, error }))])
  const order = orders.find(item => item.id === id)
  if (!order) throw new ApiError('سفارش پیدا نشد.', 404)
  return { order, library: access.data, accessError: access.error, verificationError }
}
