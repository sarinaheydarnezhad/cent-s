import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

// Isolated UI contract check: no accounts, purchases or live backend writes.
const root = process.env.CENT_TEST_WEB_URL || 'http://127.0.0.1:5174/cent-s'
const legacyBackend = process.env.CENT_TEST_LEGACY_PRACTICE === '1'
const evidence = new URL('./artifacts/dashboard-chapter-practice/', import.meta.url)
mkdirSync(evidence, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1448, height: 1086 }, reducedMotion: 'reduce' })
await context.addInitScript(() => sessionStorage.setItem('cent:session:v1', 'isolated-ui-test'))
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
const date = new Date().toISOString()
const grant = { startsAt: '2026-01-01T00:00:00Z', expiresAt: null, revokedAt: null }
const doc = { id: 'doc', trainingId: 'math-training', courseCode: 'math', sourceId: 'math-source', title: 'پایه‌های محاسباتی', pageCount: 114, sortOrder: 0 }
const curriculum = {
  courses: [{ code: 'math', title: 'ریاضی', trainingId: 'math-training' }, { code: 'physics', title: 'فیزیک', trainingId: 'physics-training' }],
  chapters: [{ id: 'chapter-one', courseCode: 'math', sourceId: 'math-source', title: 'پایه‌های محاسباتی' }, { id: 'chapter-two', courseCode: 'math', sourceId: 'math-source', title: 'توابع و نمودارها' }, { id: 'old', courseCode: 'math', sourceId: 'unpublished', title: 'فصل نامرتبط' }],
  topics: [{ id: 'topic-one', chapterId: 'chapter-one', courseCode: 'math', title: 'اعداد', questionCount: 3, contentContract: 'passage-v1' }, { id: 'topic-two', chapterId: 'chapter-two', courseCode: 'math', title: 'توابع', questionCount: 3 }],
  documents: [doc, { ...doc, id: 'doc-two', title: 'توابع و نمودارها' },
    { ...doc, id: 'uploaded-doc', sourceId: null, title: 'درس‌نامهٔ بارگذاری‌شده', sortOrder: 2 },
    { ...doc, id: 'draft-doc', title: 'درس‌نامهٔ پیش‌نویس', published: false }],
}
const result = { total: 20, correct: 9, incorrect: 11, unanswered: 0, percentage: 45, answers: {}, bySubject: { math: { total: 20, correct: 9, incorrect: 11, unanswered: 0, percentage: 45 } }, byTopic: {}, byDifficulty: {} }
const outcome = { result, analysis: { status: 'COMPLETED', suggestedNextStep: 'تمرین فصل‌ها را ادامه بده.', priorityTopics: ['math:اعداد', 'math:توابع'] }, review: [] }
let practiced = []
let furthestPage = 73
let starts = 0
await page.route('**/api/cent/v1/**', async route => {
  const path = new URL(route.request().url()).pathname.split('/api/cent/v1')[1]
  let data
  if (path === '/me') data = { id: 'user', name: 'سارینا', role: 'STUDENT', email: 'ui@example.invalid' }
  else if (path === '/me/library') data = { trainings: [{ id: 'math-training', title: 'آموزش ریاضی', description: '', includedInSubscription: false }], documents: curriculum.documents, notes: [{ documentId: 'doc', count: 2 }], progress: [{ documentId: 'doc', lastPage: 51, furthestPage, updatedAt: date }], entitlements: [], subjectAccess: [{ ...grant, subjectId: 'math' }], readableTrainingIds: ['math-training'] }
  else if (path === '/curriculum') data = curriculum
  else if (path === '/me/chapter-practice') {
    if (legacyBackend) return route.fulfill({ status: 404, json: { title: 'Not Found', status: 404 } })
    data = { chapterIds: practiced }
  }
  else if (path === '/attempts/' && route.request().method() === 'POST') {
    const body = route.request().postDataJSON()
    assert.equal(body.chapterId, 'chapter-one')
    assert.equal(body.course, 'math')
    assert.equal(body.contentContract, 'passage-v1')
    assert.equal(body.topicId, undefined)
    starts++
    data = { id: 'new-attempt', kind: 'practice', expiresAt: new Date(Date.now() + 3600000).toISOString(), questions: [{ id: 'q', subject: 'math', topic: 'اعداد', topicId: 'topic-one', text: 'دو به اضافه دو؟', options: ['چهار', 'پنج'], difficulty: 'easy' }] }
  } else if (path === '/attempts/new-attempt/submit') { practiced = ['chapter-one']; data = outcome }
  else if (path === '/attempts/') data = [
    { id: 'latest', kind: 'diagnostic', createdAt: date, resultJson: JSON.stringify(result) },
    ...(practiced.length ? [{ id: 'practice', kind: 'practice', createdAt: date, resultJson: JSON.stringify({ ...result,
      byTopic: { 'math: اعداد': { total: 1, correct: 0, incorrect: 1, unanswered: 0, subject: 'math' } },
    }) }] : []),
  ]
  else if (path.startsWith('/attempts/')) data = outcome
  else if (path === '/placement-exam') data = { exam: null }
  else if (path.endsWith('/resume')) data = { attemptId: null }
  else if (path.startsWith('/assessment/mock-attempts')) data = { items: [], nextCursor: null }
  else if (path === '/me/orders' || path === '/reviewed-assessments/') data = []
  else if (path === '/me/notes') data = []
  else data = {}
  await route.fulfill({ json: data })
})
async function settle() {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  if (new URL(page.url()).pathname.endsWith('/student/preparation')) {
    await page.locator('[data-readiness-course]').first().waitFor()
    for (const details of await page.locator('.readiness-lessons').all()) {
      assert.equal(await details.getAttribute('open'), null)
      await details.locator('summary').click()
      assert.notEqual(await details.getAttribute('open'), null)
    }
  }
  if (new URL(page.url()).pathname.endsWith('/student')) await page.locator('[data-dashboard-progress] .student-course').first().waitFor()
  if (new URL(page.url()).pathname.endsWith('/student/practice') && !new URL(page.url()).searchParams.has('chapter')) {
    await page.getByRole('option', { name: 'ریاضی', exact: true }).waitFor({ state: 'attached' })
  }
  await page.waitForFunction(() => !document.querySelector('.ui-skeleton,.cent-loading'))
}
async function noOverflow() { assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)) }
try {
  await page.goto(root + '/student'); await settle()
  const dashboardReading = page.locator('[data-dashboard-progress] [role=progressbar]')
  assert.equal(await dashboardReading.getAttribute('aria-valuenow'), '21')
  assert.equal(await dashboardReading.getAttribute('aria-valuetext'), '۷۳ از ۳۴۲ صفحه')
  assert.equal(await page.getByRole('link', { name: 'تحلیل شخصی', exact: true }).count(), 0)
  await page.screenshot({ path: new URL('dashboard-desktop.png', evidence).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true })
  await noOverflow()
  await page.getByRole('link', { name: 'جزئیات مطالعه' }).click(); await settle()
  assert.ok(page.url().endsWith('/student/content'))
  await page.goto(root + '/student/preparation'); await settle()
  await page.locator('.readiness-lessons > summary').click()
  assert.equal(await page.getByRole('link', { name: 'مطالعه: پایه‌های محاسباتی' }).isVisible(), false)
  await page.screenshot({ path: new URL('readiness-closed.png', evidence).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true })
  await page.locator('.readiness-lessons > summary').click()
  await page.screenshot({ path: new URL('readiness-open.png', evidence).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true })
  assert.equal(await page.locator('.readiness-lessons > summary').innerText(), 'فصل‌ها')
  assert.equal(await page.getByText('با ثبت پاسخ در تمرین هر فصل، پیشرفت درس بیشتر می‌شه. هر وقت خواستی می‌تونی دوباره تمرین کنی.').count(), 0)
  assert.equal(await page.locator('[data-readiness-course]').count(), 1)
  assert.equal(await page.locator('[data-readiness-chapter]').count(), 2)
  assert.equal(await page.locator('[data-readiness-lesson]').count(), 3)
  assert.equal(await page.getByText('درس‌نامهٔ پیش‌نویس').count(), 0)
  assert.equal(await page.getByRole('link', { name: 'مطالعه: درس‌نامهٔ بارگذاری‌شده' }).getAttribute('href'), '/cent-s/student/study/uploaded-doc')
  assert.equal(await page.getByRole('link', { name: 'تمرین درس‌نامه: درس‌نامهٔ بارگذاری‌شده' }).getAttribute('href'), '/cent-s/student/practice?course=math')
  assert.equal(await page.getByText('فصل‌ها و مطالعه', { exact: true }).count(), 0)
  await page.getByRole('link', { name: 'تمرین درس‌نامه: درس‌نامهٔ بارگذاری‌شده' }).click(); await settle()
  await page.getByRole('heading', { name: 'تمرین مبحث', exact: true }).waitFor()
  assert.equal(await page.getByRole('combobox', { name: 'انتخاب درس' }).inputValue(), 'math')
  await page.goto(root + '/student/preparation'); await settle()
  assert.equal(await page.getByText('فصل نامرتبط').count(), 0)
  assert.equal(await page.getByText('سنجش مبحث').count(), 0)
  assert.equal(await page.getByText('سنجش این درس').count(), 0)
  assert.equal(await page.getByRole('link', { name: 'شروع ارزیابی سطح' }).count(), 0)
  assert.equal(await page.getByText('تمرین نشده', { exact: true }).count(), 2)
  await page.getByRole('link', { name: 'تمرین: پایه‌های محاسباتی', exact: true }).click(); await settle()
  assert.equal(await page.getByRole('combobox').count(), 3)
  await page.getByRole('button', { name: 'شروع آزمون', exact: true }).click()
  await page.getByRole('button', { name: /چهار/ }).click()
  await page.getByRole('button', { name: 'ثبت و دیدن نتیجه' }).click(); await settle()
  await page.goto(root + '/student/preparation'); await settle()
  assert.equal(await page.getByText('تمرین شده', { exact: true }).count(), 1)
  assert.equal(await page.getByText('تمرین نشده', { exact: true }).count(), 1)
  assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'), '50')
  await page.goto(root + '/student'); await settle()
  assert.equal(await dashboardReading.getAttribute('aria-valuenow'), '21')
  furthestPage = 100
  await page.reload(); await settle()
  assert.equal(await dashboardReading.getAttribute('aria-valuenow'), '29')
  assert.equal(await dashboardReading.getAttribute('aria-valuetext'), '۱۰۰ از ۳۴۲ صفحه')
  await page.goto(root + '/student/preparation'); await settle()
  await page.reload(); await settle()
  await page.getByRole('link', { name: 'تمرین دوباره: پایه‌های محاسباتی', exact: true }).click(); await settle()
  await page.getByRole('button', { name: 'شروع آزمون', exact: true }).click()
  await page.getByRole('button', { name: /چهار/ }).waitFor()
  assert.equal(starts, 2)
  await page.goto(root + '/student/results'); await settle()
  assert.equal(await page.getByText('پیشرفت درس‌های من', { exact: true }).count(), 0)
  await page.goto(root + '/student/analysis'); await settle()
  assert.ok(page.url().endsWith('/student/preparation'))
  for (const width of [390, 768, 1024, 1448]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto(root + '/student'); await settle(); await noOverflow()
    await page.goto(root + '/student/preparation'); await settle(); await noOverflow()
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(root + '/student'); await settle()
  await page.screenshot({ path: new URL('dashboard-mobile.png', evidence).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true })
  // Uploaded lessons currently have no imported source identity on the deployed API.
  // They must still appear even when there are no linked question-bank chapters.
  await page.route('**/api/cent/v1/curriculum', route => route.fulfill({ json: { ...curriculum,
    documents: curriculum.documents.map(document => ({ ...document, sourceId: null })),
  } }))
  await page.goto(root + '/student/preparation'); await settle()
  assert.equal(await page.locator('[data-readiness-lesson]').count(), 3)
  assert.equal(await page.locator('[data-readiness-chapter]').count(), 0)
  assert.equal(await page.getByText('هنوز فصلی برای این درس منتشر نشده.').count(), 0)
  await page.locator('.assessment-actions').getByRole('link', { name: 'تمرین', exact: true }).click(); await settle()
  await page.getByRole('heading', { name: 'تمرین مبحث', exact: true }).waitFor()
  assert.equal(await page.getByRole('combobox', { name: 'انتخاب درس' }).inputValue(), 'math')
  await page.goto(root + '/student/content'); await settle()
  await page.getByRole('heading', { name: 'آموزش ریاضی', exact: true }).waitFor()
  assert.equal(await page.getByText('دورهٔ ریاضی', { exact: true }).count(), 0)
  assert.equal(await page.getByText(/دورهٔ در دسترس/).count(), 0)
  assert.equal(await page.getByText(/یادداشت‌ها و سوابق یادگیری بعد از پایان دسترسی/).count(), 0)
  await page.goto(root + '/student/notes'); await settle()
  await page.getByText('نکته‌هایی که کنار صفحه‌ها نوشتی، برای مرور اینجان.', { exact: true }).waitFor()
  assert.equal(await page.getByText(/حتی بعد از پایان اشتراک/).count(), 0)
  assert.deepEqual(errors, [])
  console.log(`PASS (${legacyBackend ? 'legacy backend: chapter endpoint returns 404' : 'chapter endpoint available'}): reading progress, chapter practice, navigation, results and four responsive widths`)
} catch (error) {
  console.log(await page.locator('main').innerText())
  throw error
} finally { await browser.close() }
