/* global sessionStorage, document */
// Real local HTTP/database integration. No route mocks and no real charges.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import process from 'node:process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { browserOptions } from './environment.mjs'

const root = process.env.CENT_COMMERCE_WEB_URL || 'http://localhost:5185/cent-s'
const api = process.env.CENT_COMMERCE_API_URL || 'http://127.0.0.1:5115/api/cent/v1'
for (const url of [root, api]) assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname))
const out = process.env.CENT_COMMERCE_OUTPUT || '../../.preview-artifacts/phase5-commerce'
mkdirSync(out, { recursive: true })
const fixtureFile = process.env.CENT_ADMIN_FIXTURES
assert.ok(fixtureFile, 'Pass the disposable Cent.Preview admin-fixtures.json path.')
const fixtures = JSON.parse(readFileSync(fixtureFile, 'utf8'))
const fixture = role => fixtures.find(user => user.role === role)
const auth = fixture('STUDENT'), admin = fixture('SuperAdmin'), token = auth.token
async function call(path, body, expected = 200, auth = token) {
  const r = await fetch(api + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text(); assert.equal(r.status, expected, `${path}: ${text}`); return text ? JSON.parse(text) : null
}
const status = await call('/status'); assert.equal(status.payments, 'DEVELOPMENT_MOCK')
const catalog = await call('/catalog')
assert.equal(catalog.subjects.length, 6)
assert.ok(catalog.subjects.filter(s => s.available).every(s => s.priceRial === 4900000 && s.reviewed.lessons > 0))
assert.ok(catalog.trainings.every(t => !/Local .* verification/.test(t.title)))
const ids = catalog.subjects.filter(s => s.available).map(s => s.subjectId)
assert.ok(['reading', 'math', 'logic', 'biology', 'physics'].every(id => ids.includes(id)))
for (let n = 1; n <= ids.length; n++) {
  const q = await call('/subject-quotes', { subjectIds: ids.slice(0, n), payableRial: 1, discountPercent: 99 })
  assert.equal(q.payableRial, 4900000 * n)
}
await call('/subject-quotes', { subjectIds: ['math', 'math'] }, 400)
await call('/subject-quotes', { subjectIds: ['unknown'] }, 400)
await call('/subject-quotes', { subjectIds: ['math'] }, 401, null)
await call('/admin/subject-offers/prepare', {}, 403)
const activation = await fetch(api + '/admin/subject-offers/math', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + admin.token }, body: JSON.stringify({ available: true }) })
assert.equal(activation.status, 200)
const adminOffers = await call('/admin/subject-offers', undefined, 200, admin.token)
const browser = await chromium.launch(browserOptions)
async function signedInContext(user) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 950 } })
  await context.addInitScript(({ token, expiresAt }) => {
    sessionStorage.setItem('cent:session:v1', token)
    sessionStorage.setItem('cent:session-expiry:v1', expiresAt)
  }, user)
  return context
}
const context = await signedInContext(auth)
const page = await context.newPage(), errors = [], checks = []
page.on('pageerror', e => errors.push(e.message))
try {
  const adminContext = await signedInContext(admin), adminPage = await adminContext.newPage()
  adminPage.on('pageerror', error => errors.push(error.message))
  await adminPage.goto(root + '/admin/packages')
  const course = catalog.subjects.find(s => s.subjectId === 'logic')
  await adminPage.getByRole('button', { name: 'ویرایش قیمت ' + adminOffers.find(s => s.subjectId === 'logic').title }).click()
  const editor = adminPage.getByRole('dialog', { name: 'ویرایش قیمت ' + adminOffers.find(s => s.subjectId === 'logic').title })
  for (const [months, price, sale] of [['1', '10000', ''], ['6', '50000', '45000'], ['0', '90000', '']]) {
    await editor.getByRole('button', { name: 'افزودن مدت' }).click()
    const options = editor.locator('.admin-pricing-plan').last()
    await options.getByLabel('مدت', { exact: true }).selectOption(months)
    await options.getByLabel('قیمت اصلی (تومان)', { exact: true }).fill(price)
    if (sale) await options.getByLabel('قیمت با تخفیف (تومان، اختیاری)').fill(sale)
  }
  await editor.getByRole('button', { name: 'ذخیره قیمت‌ها' }).click()
  await adminPage.getByText('قیمت‌های درس ثبت شد.').waitFor()
  const saved = (await call('/catalog')).subjects.find(s => s.subjectId === 'logic').plans
  assert.deepEqual(saved.map(({ months, priceRial, salePriceRial }) => [months, priceRial, salePriceRial]),
    [[1, 100000, null], [6, 500000, 450000], [12, 4900000, null], [0, 900000, null]])
  checks.push('admin can save multiple course terms with optional sale prices in toman')
  await adminPage.getByRole('button', { name: 'بستهٔ جدید' }).click()
  const packageTitle = 'بستهٔ آزمایشی درک مطلب و ریاضی'
  await adminPage.getByLabel('عنوان بسته').fill(packageTitle)
  for (const id of ['reading', 'math']) await adminPage.getByLabel(adminOffers.find(s => s.subjectId === id).title, { exact: true }).check()
  const packageForm = adminPage.locator('form').filter({ has: adminPage.getByRole('button', { name: 'ذخیره بسته' }) })
  await packageForm.getByLabel('مدت', { exact: true }).selectOption('6')
  await packageForm.getByLabel('قیمت اصلی (تومان)', { exact: true }).fill('90000')
  await packageForm.getByLabel('قیمت با تخفیف (تومان، اختیاری)').fill('75000')
  await packageForm.getByLabel('فروش بسته فعال باشد').check()
  await packageForm.getByRole('button', { name: 'ذخیره بسته' }).click()
  await adminPage.getByText('بسته ذخیره شد.').waitFor()
  await adminContext.close()

  await page.goto(root + '/package')
  await page.locator('[data-subject="reading"]').waitFor()
  assert.equal(await page.locator('[data-subject]').count(), 6)
  const pack = page.locator('article').filter({ has: page.getByRole('heading', { name: packageTitle }) })
  assert.ok((await pack.boundingBox()).y < (await page.locator('[data-subject="reading"]').boundingBox()).y)
  const cartButton = page.getByRole('button', { name: /^سبد خرید/ })
  assert.equal(await cartButton.count(), 0)
  await pack.getByRole('button', { name: 'افزودن به سبد خرید' }).click()
  await page.locator('.public-cart-toast').getByText('به سبد خرید اضافه شد.', { exact: false }).waitFor()
  await pack.getByRole('button', { name: 'افزودن به سبد خرید' }).click()
  await page.locator('.public-cart-toast').getByText('این گزینه از قبل در سبد خرید است.').waitFor()
  assert.equal(await cartButton.getAttribute('aria-label'), 'سبد خرید (۱)')
  await page.locator('[data-subject="math"]').getByRole('button', { name: 'افزودن به سبد خرید' }).click()
  await page.getByText('یکی از درس‌های این گزینه در سبد خرید است.', { exact: false }).waitFor()
  await page.locator('[data-subject="logic"]').getByRole('link', { name: 'فصل‌ها و درس‌نامه‌ها' }).click()
  await page.waitForURL('**/courses/logic')
  const single = page.getByRole('complementary')
  await single.getByRole('combobox').selectOption('0')
  await single.getByRole('button', { name: 'افزودن به سبد خرید' }).click()
  await page.getByRole('link', { name: 'بازگشت به دوره ها و بسته ها' }).click()
  await page.waitForURL('**/package?subjects=logic#shop-logic')
  await page.reload()
  await page.getByRole('button', { name: 'سبد خرید (۲)' }).click()
  const cart = page.getByRole('dialog')
  await cart.getByText('جمع سبد خرید · ۱۶۵٬۰۰۰ تومان').waitFor()
  await cart.locator('li').filter({ hasText: course.title }).getByRole('button', { name: 'حذف از سبد' }).click()
  checks.push('packages precede single courses; mixed cart persists on reload and prevents duplicate courses')
  await cart.getByRole('button', { name: 'ادامه به پرداخت' }).click()
  await page.waitForURL('**/checkout?quote=*')
  await page.getByText('۷۵٬۰۰۰ تومان', { exact: true }).first().waitFor()
  const quoteId = new URL(page.url()).searchParams.get('quote')
  await page.screenshot({ path: out + '/checkout-desktop.png', fullPage: true })
  await page.getByRole('button', { name: 'ثبت سفارش و رفتن به درگاه' }).click()
  await page.waitForURL('**/checkout/development?order=*')
  const orderId = new URL(page.url()).searchParams.get('order')
  const detail = await call('/me/orders/' + orderId)
  assert.equal(detail.order.amountRial, 750000); assert.equal(detail.order.status, 'PENDING'); assert.equal(detail.access.length, 0)
  assert.equal((await call(`/me/orders/${orderId}/verify`, {})).paid, false)
  const same = await call('/subject-checkout', { quoteId, requestId: detail.order.requestId, payableRial: 1 }); assert.equal(same.id, orderId)
  checks.push('two-subject quote, server total, persisted idempotent order, no premature access')
  await page.getByRole('button', { name: 'پرداخت موفق آزمایشی' }).click()
  await page.waitForURL('**/checkout/success?order=*')
  await page.getByRole('heading', { name: 'پرداختت تأیید شد' }).waitFor()
  const confirmations = await Promise.all(Array.from({ length: 3 }, () => call(`/me/orders/${orderId}/verify`, {})))
  assert.ok(confirmations.every(r => r.paid))
  const paid = await call('/me/orders/' + orderId); assert.equal(paid.order.status, 'PAID'); assert.equal(paid.access.length, 2)
  assert.equal((await call('/me/subject-access')).length, 2)
  checks.push('verified payment, concurrent duplicate confirmation, exactly two independent access items')
  const library = await call('/me/library'), curriculum = await call('/curriculum')
  const reading = catalog.subjects.find(s => s.subjectId === 'reading')
  assert.ok(library.readableTrainingIds.includes(reading.trainingId))
  const reviewedDoc = curriculum.documents.find(d => d.trainingId === reading.trainingId && library.readableDocumentIds.includes(d.id))
  assert.ok(reviewedDoc); await call('/documents/' + reviewedDoc.id + '/source-sections')
  assert.ok(library.readableDocumentIds.includes(reviewedDoc.id))
  const mathTraining = catalog.subjects.find(s => s.subjectId === 'math').trainingId
  const unreviewedDoc = curriculum.documents.find(d => d.trainingId === mathTraining && !library.readableDocumentIds.includes(d.id))
  if (unreviewedDoc) await call('/documents/' + unreviewedDoc.id + '/source-sections', undefined, 403)
  await call('/attempts/', { kind: 'practice', requestId: crypto.randomUUID(), course: 'reading', contentContract: 'passage-v1' })
  assert.ok(!(await call('/me/subject-access')).some(a => a.subjectId === 'biology'))
  const other = fixture('ContentManager')
  await call('/me/orders/' + orderId, undefined, 404, other.token)
  await call('/subject-quotes/' + quoteId, undefined, 404, other.token)
  await call('/documents/' + reviewedDoc.id + '/source-sections', undefined, 403, other.token)
  checks.push('paid Reading lesson and Practice, no Biology grant, foreign order/quote/content denied')
  const repeat = await call('/subject-quotes', { subjectIds: ['math', 'biology'] }, 409)
  assert.equal(repeat.code, 'already_owned')
  assert.equal((await call('/me/subject-access')).filter(a => a.subjectId === 'math').length, 1)
  checks.push('active access blocks both single and mixed quotes without creating another grant')
  for (const outcome of ['failed', 'cancelled']) {
    const subject = 'physics'
    const q = await call('/subject-quotes', { subjectIds: [subject] })
    const o = await call('/subject-checkout', { quoteId: q.id, requestId: crypto.randomUUID() })
    await call('/development/payments/' + o.id, { outcome })
    assert.equal((await call('/me/orders/' + o.id)).order.status, outcome.toUpperCase())
    assert.ok(!(await call('/me/subject-access')).some(a => a.subjectId === subject))
  }
  checks.push('failed and cancelled payments grant no access')
  const singleQuote = await call('/cart-quotes', { items: [{ id: 'logic', months: 0, isPackage: false }] })
  const singleOrder = await call('/subject-checkout', { quoteId: singleQuote.id, requestId: crypto.randomUUID() })
  await call('/development/payments/' + singleOrder.id, { outcome: 'success' })
  const singleAccess = (await call('/me/orders/' + singleOrder.id)).access
  assert.equal(singleAccess.length, 1)
  assert.equal(singleAccess[0].expiresAt, null)
  checks.push('single-course purchase grants permanent access')
  await page.goto(root + '/student/profile')
  await page.getByRole('heading', { name: 'دسترسی درس‌های من' }).waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(root + '/package'); await page.locator('[data-subject="physics"]').waitFor()
  assert.equal(await cartButton.count(), 0)
  await page.locator('[data-subject="math"]').getByRole('link', { name: 'دسترسی داری · کتابخانهٔ من' }).waitFor()
  assert.equal(await page.locator('[data-subject="math"]').getByRole('button', { name: 'افزودن به سبد خرید' }).count(), 0)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1))
  await page.screenshot({ path: out + '/catalog-mobile.png', fullPage: true })
  assert.deepEqual(errors, [])
  checks.push('purchase history, owned course purchase blocked, mobile catalog without overflow, no page errors')
  const report = { status: 'passed', checks, counts: catalog.subjects.map(({ subjectId, published, reviewed, draft }) => ({ subjectId, published, reviewed, draft })), root, api, productionPayments: false }
  writeFileSync(out + '/result.json', JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2))
} finally { await browser.close() }
