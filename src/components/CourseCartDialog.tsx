import { useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { cent, session } from '../services/cent'
import { hasCoursePurchase, numberFa } from '../services/commerce'
import { durationLabel, payablePrice, subjectsApi, toman, type CartSelection } from '../services/subjects'
import { cartHash, cartKey, cartQuoteKey, updateCourseCart } from '../state/courseCart'
import { useCommerceAccess } from '../services/useCommerceAccess'
import { useRemote } from './CentUI'
import { CommerceLoading, OnlineAccessNotice } from './CommerceUI'
import { PlanPrice } from './CoursePurchaseOptions'
import { Dialog } from './Dialog'
import { Button, Notice } from './UI'

export function CourseCartDialog({ cart, onClose }: { cart: CartSelection[]; onClose: () => void }) {
  const remote = useRemote(subjectsApi.catalog)
  const status = useRemote(cent.status)
  const access = useCommerceAccess()
  const { user } = access
  const location = useLocation()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)

  const subjects = remote.data?.subjects ?? []
  const rows = cart.map(selection => {
    const course = selection.isPackage ? null : subjects.find(item => item.subjectId === selection.id)
    const pack = selection.isPackage ? remote.data?.packages?.find(item => item.id === selection.id) : null
    const item = course ?? pack
    const available = course?.available || pack?.active && pack.subjectIds.every(id =>
      subjects.some(subject => subject.subjectId === id && subject.available))
    const subjectIds = selection.isPackage ? pack?.subjectIds ?? [] : [selection.id]
    const alreadyOwned = subjectIds.some(id =>
      hasCoursePurchase(access.library, id, subjects.find(subject => subject.subjectId === id)?.trainingId))
    return { selection, title: item?.title, alreadyOwned, plan: available ? item?.plans.find(p => p.months === selection.months) : undefined }
  })
  const canCheckout = !!remote.data && !remote.busy && (!user || !!access.library) &&
    cart.length > 0 && rows.every(row => row.plan && !row.alreadyOwned)
  const total = rows.reduce((sum, row) => sum + (row.plan ? payablePrice(row.plan) : 0), 0)

  async function quote() {
    if (!canCheckout || submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    const token = session.get()
    try {
      const result = await subjectsApi.quote(cart)
      if (session.get() === token) {
        try { localStorage.setItem(cartQuoteKey, result.id) } catch { /* Checkout can proceed without storage. */ }
        navigate('/checkout?quote=' + result.id)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'دریافت پیش‌فاکتور ممکن نشد.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return <Dialog open title={`سبد خرید (${numberFa(cart.length)})`} onClose={onClose} dismissible={!busy} actions={<>
    <Button variant="secondary" onClick={onClose} disabled={busy} data-dialog-initial>بستن</Button>
    {canCheckout && (user ?
      <Button loading={busy} onClick={quote}>{status.data?.payments === 'NO_PAYMENT' ? 'ادامهٔ سفارش' : 'ادامه به پرداخت'}<ArrowLeft size={18} aria-hidden="true"/></Button> :
      <Link className="button button-primary" to="/login" state={{ from: location.pathname + location.search + cartHash }}>ورود برای ادامهٔ خرید<ArrowLeft size={18} aria-hidden="true"/></Link>)}
  </>}>
    <CommerceLoading {...remote} retry={remote.reload}/>
    {user && !access.library && <CommerceLoading {...access} retry={access.reload}/>}
    {remote.data && <ul className="commerce-intervals course-cart-items">{rows.map(({ selection, title, plan, alreadyOwned }) =>
      <li key={cartKey(selection)}>
        <strong>{title ?? 'گزینهٔ قبلی'}</strong>
        <span>{durationLabel(selection.months)}</span>
        {alreadyOwned ? <span>به این درس یا یکی از درس‌های بسته از قبل دسترسی داری.</span> :
          plan ? <PlanPrice plan={plan}/> : <span>فعلاً قابل خرید نیست</span>}
        <Button variant="secondary" size="small" disabled={busy} onClick={() => {
          if (cart.length === 1) onClose()
          updateCourseCart(items => items.filter(item => cartKey(item) !== cartKey(selection)))
          setError('')
        }}>حذف از سبد</Button>
      </li>)}</ul>}
    {canCheckout && <p><strong>{status.data?.payments === 'NO_PAYMENT' ? 'مبلغ پرداخت · ' + toman(0) : 'جمع سبد خرید · ' + toman(total)}</strong></p>}
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
    <OnlineAccessNotice/>
  </Dialog>
}
