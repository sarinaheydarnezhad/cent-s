import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CreditCard } from 'lucide-react'
import { session } from '../services/cent'
import { openPaymentPage } from '../services/commerce'
import { mockExams, type ExamDiscount } from '../services/mock-exams'
import { toman } from '../services/subjects'
import { DiscountCodeForm } from './DiscountCodeForm'
import { Button, Notice } from './UI'

export function ExamPurchase({ examId, priceRial, noPayment = false, onPaying, repeatable = false }: {
  examId: string
  priceRial: number
  noPayment?: boolean
  onPaying?: (busy: boolean) => void
  repeatable?: boolean
}) {
  const navigate = useNavigate()
  const submitting = useRef(false)
  const [paying, setPaying] = useState(false)
  const [applying, setApplying] = useState(false)
  const [applied, setApplied] = useState<ExamDiscount>()
  const [error, setError] = useState('')
  const payable = noPayment ? 0 : applied?.payableRial ?? priceRial

  async function apply(code: string) {
    if (submitting.current) return
    const token = session.get()
    submitting.current = true; setApplying(true); setError('')
    try {
      const preview = await mockExams.applyDiscount(examId, code)
      if (session.get() === token) setApplied(preview)
    } finally { submitting.current = false; setApplying(false) }
  }

  async function checkout() {
    if (submitting.current) return
    const token = session.get()
    submitting.current = true; setPaying(true); setError(''); onPaying?.(true)
    try {
      const order = await mockExams.checkout(examId, applied)
      if (session.get() !== token) return
      if (order.provider === 'NO_PAYMENT') navigate(`/checkout/success?order=${order.id}`)
      else openPaymentPage(new URL(order.redirectUrl))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ورود به درگاه پرداخت ممکن نشد.')
    } finally { submitting.current = false; setPaying(false); onPaying?.(false) }
  }

  return <div className="exam-purchase">
    <DiscountCodeForm appliedCode={applied?.discount.code} disabled={paying} apply={apply}
      remove={() => { setApplied(undefined); setError('') }}/>
    {applied && <p>تخفیف با کد <strong>{toman(applied.discount.amountRial)}</strong></p>}
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
    <Button loading={paying} disabled={applying} onClick={() => void checkout()}>
      <CreditCard size={19} aria-hidden="true"/>
      {repeatable
        ? payable === 0 ? 'فعال‌سازی دسترسی بدون پرداخت' : `خرید دسترسی به آزمون · ${toman(payable)}`
        : payable === 0 ? 'ثبت یک بار شرکت بدون پرداخت' : `خرید یک بار شرکت · ${toman(payable)}`}
    </Button>
  </div>
}
