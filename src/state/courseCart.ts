import { useMemo, useSyncExternalStore } from 'react'
import { useOutletContext } from 'react-router-dom'
import { durationLabel, type CartSelection, type StorePackage } from '../services/subjects'

const storageKey = 'itatest:course-cart'
const changedEvent = 'itatest:course-cart-changed'
export const cartQuoteKey = 'itatest:course-cart-quote'
export const cartHash = '#shopping-cart'
export const cartKey = (item: CartSelection) => (item.isPackage ? 'package:' : 'course:') + item.id
let memoryCart = '[]'
let storageWriteFailed = false

function cartSnapshot() {
  if (storageWriteFailed) return memoryCart
  try { return window.localStorage.getItem(storageKey) ?? '[]' }
  catch { return memoryCart }
}

function parseCart(snapshot: string): CartSelection[] {
  try {
    const rows: unknown = JSON.parse(snapshot)
    if (!Array.isArray(rows)) return []
    return rows.filter(row => row && typeof row.id === 'string' && typeof row.isPackage === 'boolean' &&
      Number.isInteger(row.months) && row.months >= 0 && row.months <= 12)
  } catch { return [] }
}

function subscribe(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) listener()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(changedEvent, listener)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(changedEvent, listener)
  }
}

export function useCourseCart() {
  const snapshot = useSyncExternalStore(subscribe, cartSnapshot, () => '[]')
  return useMemo(() => parseCart(snapshot), [snapshot])
}

export function updateCourseCart(update: (cart: CartSelection[]) => CartSelection[]) {
  memoryCart = JSON.stringify(update(parseCart(cartSnapshot())))
  try {
    window.localStorage.setItem(storageKey, memoryCart)
    storageWriteFailed = false
  } catch {
    storageWriteFailed = true
  }
  window.dispatchEvent(new Event(changedEvent))
}

export type CartFeedback = (text: string, tone: 'success' | 'warning') => void

export function useAddToCourseCart(packages: StorePackage[]) {
  const notify = useOutletContext<CartFeedback>()
  return (selection: CartSelection, title: string, subjectIds: string[]) => {
    let warning = ''
    const examIds = selection.isPackage ? packages.find(pack => pack.id === selection.id)?.examVersionIds ?? [] : []
    updateCourseCart(cart => {
      const key = cartKey(selection)
      if (cart.some(item => cartKey(item) === key)) {
        warning = 'این گزینه از قبل در سبد خرید است.'
        return cart
      }
      const conflict = cart.some(item => {
        const ids = item.isPackage ? packages.find(pack => pack.id === item.id && pack.active)?.subjectIds ?? [] : [item.id]
        return ids.some(id => subjectIds.includes(id))
      })
      if (conflict) {
        warning = 'یکی از درس‌های این گزینه در سبد خرید است. ابتدا گزینهٔ قبلی را حذف کن.'
        return cart
      }
      if (examIds.length > 0 && cart.some(item => item.isPackage && packages
        .find(pack => pack.id === item.id && pack.active)?.examVersionIds?.some(id => examIds.includes(id)))) {
        warning = 'یکی از آزمون‌های این بسته از قبل در سبد خرید است.'
        return cart
      }
      return [...cart, selection]
    })
    if (warning) notify(warning, 'warning')
    else notify(title + ' · ' + durationLabel(selection.months) + ' به سبد خرید اضافه شد.', 'success')
  }
}
