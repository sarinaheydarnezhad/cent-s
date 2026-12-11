import { describe, expect, it } from 'vitest'
import { recommendJourney, studySchedule } from './diagnostic-journey'
import type { StorePackage, Subject } from './subjects'

const subject = (id: string, price = 1000, sale: number | null = null) => ({ subjectId: id, title: id, available: true, plans: [{ months: 6, priceRial: price, salePriceRial: sale }] } as Subject)
const pack = (id: string, subjectIds: string[], price: number) => ({ id, title: id, subjectIds, active: true, plans: [{ months: 6, priceRial: price, salePriceRial: null }] } as StorePackage)
describe('diagnostic journey recommendations', () => {
  it('covers selected subjects with a package and only uncovered single courses', () => {
    const subjects = ['math', 'logic', 'reading', 'physics'].map(id => subject(id))
    const { best } = recommendJourney(['math', 'reading', 'physics'], subjects, [pack('base', ['math', 'reading'], 1200)], 6)
    expect(best?.items).toEqual([{ id: 'base', months: 6, isPackage: true }, { id: 'physics', months: 6, isPackage: false }])
    expect(best?.price).toBe(2200)
    expect(best?.subjects).toEqual(['math', 'reading', 'physics'])
  })
  it('uses the real single-course sale prices when comparing offers', () => {
    const { best } = recommendJourney(['math', 'reading'], [subject('math', 1000, 100), subject('reading', 1000, 100)], [pack('base', ['math', 'reading'], 1500)], 6)
    expect(best?.pack).toBeNull(); expect(best?.price).toBe(200); expect(best?.list).toBe(2000)
  })
  it('keeps the first offer exact even when a broader package is cheaper, and keeps alternatives visible', () => {
    const subjects = ['math', 'reading', 'physics'].map(id => subject(id))
    const packages = [pack('broader', ['math', 'reading', 'physics'], 500), pack('expensive', ['math', 'reading'], 9000)]
    const { best, alternatives } = recommendJourney(['math', 'reading'], subjects, packages, 6)
    expect(best?.subjects).toEqual(['math', 'reading'])
    expect(best?.key).toBe('singles')
    expect(alternatives.map(o => o.key)).toEqual(['broader', 'expensive'])
  })
  it('updates recommendations when the exam subject selection changes', () => {
    const subjects = ['math', 'reading', 'physics'].map(id => subject(id))
    const packages = [pack('base', ['math', 'reading'], 1200), pack('engineering', ['math', 'reading', 'physics'], 1800)]
    expect(recommendJourney(['math', 'reading'], subjects, packages, 6).best?.key).toBe('base')
    expect(recommendJourney(['math', 'reading', 'physics'], subjects, packages, 6).best?.key).toBe('engineering')
  })
  it('excludes unavailable packages, owned subjects, duplicates, and mismatched terms', () => {
    const subjects = [subject('math'), subject('reading')]
    const p = pack('base', ['math', 'reading'], 100)
    expect(recommendJourney(['math', 'math', 'reading'], subjects, [p], 6, new Set(['math'])).best?.items).toEqual([{ id: 'reading', months: 6, isPackage: false }])
    expect(recommendJourney(['math'], subjects, [{ ...p, examsAvailable: false }], 6).best?.pack).toBeNull()
    expect(recommendJourney(['math'], subjects, [p], 12).best).toBeNull()
    expect(recommendJourney(['math'], subjects, [p], 6, new Set(['math'])).best).toBeNull()
  })
  it('keeps broader packages visible across price differences, without overlapping extras', () => {
    const subjects = ['math', 'reading', 'physics'].map(id => subject(id))
    const packages = [pack('base', ['math', 'reading'], 1200), pack('upgrade', ['math', 'reading', 'physics'], 1700)]
    expect(recommendJourney(['math', 'reading'], subjects, packages, 6).alternatives.map(o => o.key)).toContain('upgrade')
    packages[1].plans[0].priceRial = 2300
    expect(recommendJourney(['physics'], subjects, packages, 6).alternatives.some(o => o.key === 'base')).toBe(false)
  })
  it('offers one worthwhile named upgrade using actual single-course prices', () => {
    const subjects = ['math', 'reading', 'physics'].map(id => subject(id))
    const packages = [pack('بسته اقتصاد', ['math', 'reading'], 1200), pack('بسته مهندسی', ['math', 'reading', 'physics'], 1700)]
    const result = recommendJourney(['math', 'reading'], subjects, packages, 6)
    expect(result.best?.title).toBe('بسته اقتصاد')
    expect(result.upgrade?.title).toBe('بسته مهندسی')
    packages[1].plans[0].priceRial = 1900
    expect(recommendJourney(['math', 'reading'], subjects, packages, 6).upgrade).toBeNull()
    packages[1].plans[0].priceRial = 1700
    subjects[2].plans[0].salePriceRial = 400
    expect(recommendJourney(['math', 'reading'], subjects, packages, 6).upgrade).toBeNull()
  })
  it('does not present a collection of singles as a named package', () => {
    const result = recommendJourney(['math', 'reading'], [subject('math'), subject('reading')], [], 6)
    expect(result.best?.title).toBe('خرید تکی ۲ دوره')
    expect(result.best?.pack).toBeNull()
    expect(result.upgrade).toBeNull()
  })
  it('calculates weeks from actual distinct course page counts and identifies missing metadata', () => {
    expect(studySchedule([{ code: 'math', pages: 100 }, { code: 'reading', pages: 81 }], ['math', 'reading', 'math'])).toEqual({ pages: 181, weeks: 3, complete: true })
    expect(studySchedule([{ code: 'math', pages: 100 }], ['math', 'physics']).complete).toBe(false)
  })
})
