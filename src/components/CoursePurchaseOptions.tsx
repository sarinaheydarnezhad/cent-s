import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { durationLabel, payablePrice, toman, type SalePlan } from '../services/subjects'
import { Button } from './UI'

export function PlanPrice({ plan }: { plan: SalePlan }) {
  return <span className="commerce-plan-price">
    {plan.salePriceRial !== null && <del aria-label="قیمت اصلی">{toman(plan.priceRial)}</del>}
    <strong>{toman(payablePrice(plan))}</strong>
  </span>
}

export function CoursePurchaseOptions({ title, plans, onAdd, disabled }: {
  title: string; plans: SalePlan[]; onAdd: (months: number) => void; disabled?: boolean
}) {
  const [months, setMonths] = useState(plans[0]?.months)
  const plan = plans.find(item => item.months === months) ?? plans[0]
  if (!plan) return null
  return <div className="commerce-plan-options">
    <label>مدت دسترسی
      <span className="commerce-plan-select">
      <select aria-label={'مدت دسترسی ' + title} value={plan.months} onChange={event => setMonths(Number(event.target.value))}>
        {plans.map(item => <option key={item.months} value={item.months}>{durationLabel(item.months)} · {toman(payablePrice(item))}</option>)}
      </select>
      <ChevronDown size={18} aria-hidden="true"/>
      </span>
    </label>
    <PlanPrice plan={plan}/>
    <Button disabled={disabled} onClick={() => onAdd(plan.months)}>افزودن به سبد خرید</Button>
  </div>
}
