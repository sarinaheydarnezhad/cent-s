import { useState } from 'react'
import { CalendarDays, ChevronDown, Tag } from 'lucide-react'
import { durationLabel, payablePrice, priceLabel, toman, type SalePlan } from '../services/subjects'
import { Button } from './UI'

export function PlanPrice({ plan }: { plan: SalePlan }) {
  return <span className="commerce-plan-price">
    {plan.salePriceRial !== null && <del aria-label="قیمت اصلی">{toman(plan.priceRial)}</del>}
    <strong>{priceLabel(payablePrice(plan))}</strong>
  </span>
}

export function CoursePurchaseOptions({ title, plans, onAdd, disabled, variant }: {
  title: string; plans: SalePlan[]; onAdd: (months: number) => void; disabled?: boolean; variant?: 'package'
}) {
  const [months, setMonths] = useState(plans[0]?.months)
  const plan = plans.find(item => item.months === months) ?? plans[0]
  if (!plan) return null
  const isPackage = variant === 'package'
  const savings = plan.priceRial - payablePrice(plan)
  return <div className="commerce-plan-options">
    <label>{isPackage ? <span className="subject-package-duration"><CalendarDays size={20} aria-hidden="true"/>مدت دسترسی</span> : 'مدت دسترسی'}
      <span className="commerce-plan-select">
        <select aria-label={'مدت دسترسی ' + title} value={plan.months} onChange={event => setMonths(Number(event.target.value))}>
          {plans.map(item => <option key={item.months} value={item.months}>{durationLabel(item.months)} · {payablePrice(item) === 0 ? 'رایگان' : toman(isPackage ? item.priceRial : payablePrice(item))}</option>)}
        </select>
        <ChevronDown size={18} aria-hidden="true"/>
      </span>
    </label>
    {isPackage ? <div className="subject-package-price" aria-live="polite"><PlanPrice plan={plan}/></div> : <PlanPrice plan={plan}/>}
    <Button className={isPackage ? 'subject-package-add' : undefined} disabled={disabled} onClick={() => onAdd(plan.months)}>افزودن به سبد خرید</Button>
    {isPackage && savings > 0 && <div className="subject-package-savings"><Tag size={19} aria-hidden="true"/><span>با این مدت دسترسی، {toman(savings)} کمتر می‌پردازی.</span></div>}
  </div>
}
