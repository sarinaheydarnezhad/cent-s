import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { artifact } from './environment.mjs'

const root = process.env.CENT_TEST_WEB_URL || 'http://127.0.0.1:5173/cent-s'
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true })
const codes = ['math', 'biology', 'chemistry', 'physics', 'logic', 'reading']
const titles = ['ریاضی', 'زیست‌شناسی', 'شیمی', 'فیزیک', 'منطق و تحلیل داده', 'درک مطلب انگلیسی']
const courses = codes.map((code, index) => ({ code, title: titles[index], trainingId: code }))
const grants = codes.map(subjectId => ({ id: subjectId, subjectId, orderId: 'order', startsAt: '2026-01-01', expiresAt: '2030-01-01', revokedAt: null }))
const library = { trainings: [], documents: [{ id: 'book', trainingId: 'math', title: 'Math', pageCount: 400, published: true }], notes: [], progress: [{ documentId: 'book', furthestPage: 100 }], entitlements: [], subjectAccess: grants, hasSubscription: false, readableTrainingIds: ['math'], readableDocumentIds: ['book'] }
const order = { id: 'order', title: 'بستهٔ آمادگی آزمون', kind: 'SUBJECT_ORDER', amountRial: 0, status: 'PAID', provider: 'NO_PAYMENT', reference: null, createdAt: '2026-01-01' }
let goal = { dailyPages: 10, studyDays: [0, 1, 2, 3, 4, 5], examDate: null }
let user = { id: 'profile-fixture', role: 'STUDENT', name: 'سارینا', phone: '+989123456789', hasPassword: true }
let failSave = false, failLoad = false
const errors = []
const context = await browser.newContext()
await context.addInitScript(() => sessionStorage.setItem('cent:session:v1', 'isolated-profile-test'))
await context.route('**/api/cent/v1/**', async route => {
  const path = new URL(route.request().url()).pathname.split('/api/cent/v1')[1]
  const send = (json, status = 200) => route.fulfill({ json, status })
  if (path === '/me/study-goal') {
    if (failLoad && route.request().method() === 'GET') return send({ message: 'Load failed' }, 503)
    if (route.request().method() === 'PUT') {
      if (failSave) return send({ message: 'Save failed' }, 503)
      goal = route.request().postDataJSON()
    }
    return send(goal)
  }
  if (path === '/me') { if (route.request().method() === 'PATCH') user = { ...user, ...route.request().postDataJSON() }; return send(user) }
  return send(path === '/me/library' ? library : path === '/me/subject-access' ? grants : path === '/courses' ? { courses } : path === '/me/orders' ? [order] : path === '/curriculum' ? { courses, chapters: [], topics: [], documents: [] } : [])
})
const page = await context.newPage()
page.on('pageerror', error => errors.push(error.message))
try {
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto(`${root}/student/profile`)
    const goalCard = page.locator('.profile-goal')
    await goalCard.getByRole('button', { name: 'ذخیره هدف', exact: true }).waitFor()
    assert.ok(await goalCard.getByRole('button', { name: 'ذخیره هدف', exact: true }).evaluate(button =>
      getComputedStyle(button).color === getComputedStyle(button.querySelector('.button-label')).color), 'Primary action label preserves its button contrast')
    for (const heading of ['هدف مطالعه', 'دسترسی درس‌های من', 'اطلاعات شخصی', 'روش‌های ورود', 'سوابق خرید']) await page.getByRole('heading', { name: heading, exact: true }).waitFor()
    assert.equal(await page.locator('.student-profile-access li').count(), 6)
    assert.equal(await page.locator('.student-profile-meta').count(), 0)
    const art = page.locator('.student-profile-banner-art')
    await art.evaluate(image => image.decode())
    assert.ok(await art.evaluate(image => image.naturalWidth > 0))
    const artworkBounds = await art.boundingBox()
    const actionBounds = await page.locator('.student-profile-hero-actions').boundingBox()
    assert.ok(artworkBounds.x < actionBounds.x + actionBounds.width && artworkBounds.x + artworkBounds.width > actionBounds.x
      && artworkBounds.y < actionBounds.y + actionBounds.height && artworkBounds.y + artworkBounds.height > actionBounds.y,
    'Buttons overlap the Italian illustration inside the banner')
    assert.ok((await art.getAttribute('src')).endsWith('/images/admin-colosseum.webp'))
    assert.equal(await art.evaluate(image => getComputedStyle(image).position), 'absolute')
    await goalCard.getByRole('button', { name: '۲۰', exact: true }).click()
    await goalCard.getByRole('button', { name: 'جمعه', exact: true }).click()
    await page.getByLabel('تا آزمون چند روز مونده؟').fill('120')
    assert.ok((await goalCard.locator('.profile-goal-tip').innerText()).includes('۳۰۰ صفحه'))
    await goalCard.getByRole('button', { name: 'استفاده از پیشنهاد', exact: true }).click()
    assert.equal(await goalCard.locator('output').innerText(), '۳')
    await goalCard.getByRole('button', { name: '۲۰', exact: true }).click()
    await goalCard.getByRole('button', { name: 'ذخیره هدف', exact: true }).click()
    await goalCard.locator('.profile-goal-saved').waitFor()
    assert.equal(goal.dailyPages, 20)
    assert.ok(goal.examDate && goal.studyDays.length >= 5)
    await page.reload()
    await goalCard.getByRole('button', { name: '۲۰', exact: true }).waitFor()
    assert.equal(await goalCard.getByRole('button', { name: '۲۰', exact: true }).getAttribute('aria-pressed'), 'true')
    assert.equal(await page.getByLabel('تا آزمون چند روز مونده؟').inputValue(), '120')
    // At least one study day must remain selected.
    for (const day of ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']) {
      const chip = goalCard.getByRole('button', { name: day, exact: true })
      if (await chip.getAttribute('aria-pressed') === 'true' && !(await chip.isDisabled())) await chip.click()
    }
    assert.equal(await goalCard.locator('.profile-goal-days button[aria-pressed="true"]').count(), 1)
    const name = page.getByLabel('نام و نام خانوادگی')
    await name.fill('سارینا احمدی')
    await page.getByRole('button', { name: 'ذخیره نام', exact: true }).click()
    await page.locator('.profile-save-toast').getByText('نامت ذخیره شد.').waitFor()
    assert.equal(await page.locator('.student-profile-hero h1').innerText(), 'سارینا احمدی')
    await page.locator('.commerce-order summary').click()
    await page.locator('.commerce-order-facts').waitFor({ state: 'visible' })
    await page.reload()
    await goalCard.getByRole('button', { name: 'ذخیره هدف', exact: true }).waitFor()
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: artifact(`profile-redesign-${width}.png`), fullPage: true })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `No overflow at ${width}`)
    await page.locator('.appearance-toggle').click()
    await page.screenshot({ path: artifact(`profile-redesign-${width}-dark.png`), fullPage: true })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    await page.locator('.appearance-toggle').click()
    // Reset fixtures between viewports.
    goal = { dailyPages: 10, studyDays: [0, 1, 2, 3, 4, 5], examDate: null }
    user = { ...user, name: 'سارینا' }
  }
  failSave = true
  await page.reload()
  await page.getByRole('button', { name: 'ذخیره هدف', exact: true }).click()
  await page.getByText('ذخیره هدف ممکن نشد. دوباره تلاش کن.').waitFor()
  failSave = false; failLoad = true
  await page.reload()
  const unavailable = page.getByRole('region', { name: 'هدف مطالعه', exact: true })
  await unavailable.getByRole('button', { name: 'دوباره تلاش کن' }).waitFor()
  failLoad = false
  await unavailable.getByRole('button', { name: 'دوباره تلاش کن' }).click()
  await page.locator('.profile-goal').waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS: desktop/mobile light/dark profile, saved goal reload, page estimates, weekday guard, name update, purchase details, save errors and load retry.')
} finally { await browser.close() }
