import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const root = process.env.CENT_TEST_WEB_URL || 'http://127.0.0.1:5173/cent-s'
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true })
const codes = ['math', 'biology', 'chemistry', 'physics', 'logic', 'reading']
const titles = ['ریاضی', 'زیست‌شناسی', 'شیمی', 'فیزیک', 'منطق و تحلیل داده', 'درک مطلب انگلیسی']
const courses = codes.map((code, index) => ({ code, title: titles[index], trainingId: code }))
const documents = codes.map((code, index) => ({ id: code, trainingId: code, title: ['پایه‌های محاسباتی', 'مولکول‌های زیستی', 'ماده و مخلوط‌ها', 'کمیت‌ها و اندازه‌گیری', 'منطق و استدلال', 'مهارت‌های پایه'][index], pageCount: 100, sortOrder: index, published: true }))
const progress = [{ documentId: 'math', lastPage: 20, furthestPage: 40, updatedAt: '2026-12-10T09:00:00Z' }]
const library = { trainings: [], documents, notes: [{ documentId: 'math', count: 3 }], progress, entitlements: [], subjectAccess: codes.map(subjectId => ({ subjectId, startsAt: '2026-01-01', expiresAt: '2030-01-01', revokedAt: null })), readableTrainingIds: codes, readableDocumentIds: codes, hasSubscription: false }
const curriculum = { courses, chapters: [{ id: 'chapter', courseCode: 'math', title: 'اعداد و عبارت‌های جبری' }], topics: [{ id: 'topic', chapterId: 'chapter', courseCode: 'math', title: 'درصد و درصد تغییر', questionCount: 10 }], documents }
const attempt = { id: 'assessment', kind: 'diagnostic', createdAt: '2026-12-10T10:00:00Z', resultJson: '{}' }
const outcome = { result: { correct: 7, total: 24, percentage: 29, bySubject: {}, byTopic: {} }, analysis: { status: 'READY', suggestedNextStep: 'درصد و درصد تغییر را مرور کن.', priorityTopics: ['درصد و درصد تغییر'] }, review: [] }
const errors = []
const context = await browser.newContext({ reducedMotion: 'reduce' })
await context.addInitScript(() => sessionStorage.setItem('cent:session:v1', 'dashboard-fixture'))
await context.route('**/api/cent/v1/**', async route => {
  const path = new URL(route.request().url()).pathname.split('/api/cent/v1')[1]
  const send = (json, status = 200) => route.fulfill({ json, status })
  if (path === '/me') return send({ id: 'dashboard-user', role: 'STUDENT', name: 'سارینا احمدی', phone: '+989123456789', hasPassword: true })
  if (path === '/me/library') return send(library)
  if (path === '/me/study-goal') return send({ dailyPages: 10, studyDays: [0, 1, 2, 3, 4], examDate: '2027-04-10' })
  if (path === '/me/study-activity') return send({ streakDays: 4, studiedToday: true })
  if (path === '/curriculum') return send(curriculum)
  if (path === '/courses') return send({ courses })
  if (path === '/attempts/') return send([attempt])
  if (path === '/attempts/assessment') return send(outcome)
  if (path === '/documents/math') return send({ document: documents[0], sections: [{ title: 'Introduction', startPage: 1 }, { title: 'Middle', startPage: 40 }, { title: 'Final', startPage: 80 }], notes: [], progress: progress[0], watermark: 'Test student', originalFile: { name: 'lesson.html', format: 'html', revision: 'v1' } })
  if (path === '/documents/math/reader-content') return send({ revision: 'v1', payload: Buffer.from('<html><body style="margin:0"><section style="height:1800px"><h2>Introduction</h2></section><section style="height:1800px"><h2>Middle</h2></section><section style="height:1800px"><h2>Final</h2></section></body></html>').toString('base64') })
  if (path === '/documents/math/progress') {
    const { page: lastPage } = route.request().postDataJSON()
    await new Promise(resolve => setTimeout(resolve, 300))
    Object.assign(progress[0], { lastPage, furthestPage: Math.max(progress[0].furthestPage, lastPage), updatedAt: new Date().toISOString() })
    return send(progress[0])
  }
  return send([])
})
const page = await context.newPage()
page.on('pageerror', error => errors.push(error.message))
const settle = async () => { await page.waitForLoadState('networkidle'); await page.evaluate(() => document.fonts.ready) }
try {
  await page.goto(`${root}/student`); await settle()
  const chart = () => page.getByRole('progressbar', { name: '\u067e\u06cc\u0634\u0631\u0641\u062a \u0627\u06cc\u0646 \u0645\u0646\u0628\u0639', exact: true })
  assert.equal(await chart().getAttribute('aria-valuenow'), '40')
  await page.locator('[data-dashboard-resume] a.button-primary').click()
  const frame = page.frameLocator('.original-lesson-viewer iframe')
  await frame.locator('h2').first().waitFor()
  await frame.locator('h2').last().evaluate(el => el.scrollIntoView())
  await page.waitForFunction(() => document.querySelector('.cent-reader-pagination select')?.value === '80')
  // Leave before the 1.2 second debounce. The pending save must survive unmount.
  await page.locator('.reading-library-link').click()
  await page.locator('a[href="/cent-s/student"]').first().click()
  await chart().waitFor()
  assert.equal(await chart().getAttribute('aria-valuenow'), '80')
  assert.equal(progress[0].lastPage, 80)
  // Read backwards: resume position changes, furthest reading progress must remain.
  await page.locator('[data-dashboard-resume] a.button-primary').click()
  await frame.locator('h2').first().waitFor()
  await page.locator('.cent-reader-pagination select').selectOption('40')
  await page.locator('.reading-library-link').click()
  await page.locator('a[href="/cent-s/student"]').first().click()
  await chart().waitFor()
  assert.equal(await chart().getAttribute('aria-valuenow'), '80')
  assert.equal(progress[0].lastPage, 40)
  // A dashboard left open refreshes when the learner comes back to the tab.
  Object.assign(progress[0], { lastPage: 100, furthestPage: 100 })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.waitForFunction(() => document.querySelector('.dashboard-resume-progress [role="progressbar"]')?.getAttribute('aria-valuenow') === '100')
  assert.deepEqual(errors, [])
  console.log('PASS: HTML scrolling updates progress; quick reader exit waits for save; returning to an earlier section preserves furthest progress; dashboard refreshes on focus.')
} finally { await browser.close() }
