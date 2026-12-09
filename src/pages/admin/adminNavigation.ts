import { BookOpen, ClipboardList, CreditCard, FileChartColumn, Files, Gauge, Layers3, Package, Settings2, ShieldCheck, Tag, Users } from 'lucide-react'

export const adminNavigation = [
  ['/admin', 'نمای کلی', 'overview', Gauge],
  ['/admin/users', 'کاربران', 'users', Users],
  ['/admin/resources', 'منابع آموزشی', 'content', BookOpen],
  ['/admin/content', 'نقشه محتوا', 'content', Layers3],
  ['/admin/assessments', 'آزمون‌ها', 'exams', ClipboardList],
  ['/admin/questions', 'بانک سؤال', 'exams', Files],
  ['/admin/orders', 'سفارش‌ها و پرداخت‌ها', 'finance', CreditCard],
  ['/admin/subscriptions', 'اشتراک‌ها', 'finance', ClipboardList],
  ['/admin/packages', 'محصولات', 'finance', Package],
  ['/admin/discounts', 'کدهای تخفیف', 'finance', Tag],
  ['/admin/reports', 'گزارش‌ها', 'roles', FileChartColumn],
  ['/admin/roles', 'نقش‌ها و دسترسی', 'roles', ShieldCheck],
  ['/admin/settings', 'تنظیمات', 'settings', Settings2],
] as const

export function adminSection(pathname: string) {
  const path = pathname.startsWith('/admin/content-preview/') ? '/admin/resources' : pathname.replace(/\/$/, '')
  return adminNavigation.find(([route]) => route === path) ?? adminNavigation[0]
}
