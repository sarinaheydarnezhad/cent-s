import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { artifact } from './environment.mjs'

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
let fresh = false, failLibrary = false, failActivity = false, failGoal = false
const errors = []
const context = await browser.newContext({ reducedMotion: 'reduce' })
await context.addInitScript(() => sessionStorage.setItem('cent:session:v1', 'dashboard-fixture'))
await context.route('**/api/cent/v1/**', async route => {
  const path = new URL(route.request().url()).pathname.split('/api/cent/v1')[1]
  const send = (json, status = 200) => route.fulfill({ json, status })
  if (path === '/me') return send({ id: 'dashboard-user', role: 'STUDENT', name: 'سارینا احمدی', phone: '+989123456789', hasPassword: true })
  if (path === '/me/library') return failLibrary ? send({ message: 'Library unavailable' }, 503) : send(fresh ? { ...library, progress: [], notes: [] } : library)
  if (path === '/me/study-goal') return failGoal ? send({ message: 'Unavailable' }, 503) : send({ dailyPages: 10, studyDays: [0, 1, 2, 3, 4], examDate: '2027-04-10' })
  if (path === '/me/study-activity') return failActivity ? send({ message: 'Unavailable' }, 503) : send({ streakDays: fresh ? 0 : 4, studiedToday: !fresh })
  if (path === '/curriculum') return send(curriculum)
  if (path === '/courses') return send({ courses })
  if (path === '/attempts/') return send(fresh ? [] : [attempt])
  if (path === '/attempts/assessment') return send(outcome)
  return send([])
})
const page = await context.newPage()
page.on('pageerror', error => errors.push(error.message))
const settle = async () => { await page.waitForLoadState('networkidle'); await page.evaluate(() => document.fonts.ready) }
try {
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto(`${root}/student`); await settle()
    assert.equal(await page.locator('.student-course').count(), 6)
    assert.equal(await page.locator('.dashboard-stats > *').count(), 4)
    assert.equal(await page.locator('.dashboard-streak strong').innerText(), '۴ روز')
    assert.equal(await page.getByRole('progressbar', { name: 'پیشرفت این منبع', exact: true }).getAttribute('aria-valuenow'), '40')
    assert.equal(await page.locator('.dashboard-goal-days .selected').count(), 5)
    assert.ok((await page.locator('.dashboard-goal-footer').innerText()).includes('۵۰ صفحه'))
    assert.ok((await page.locator('.dashboard-stats').innerText()).includes('۴۰ از ۶۰۰ صفحه'))
    assert.equal(await page.locator('.dashboard-course-action').first().getAttribute('href'), '/cent-s/student/study/math')
    assert.equal(await page.locator('[data-dashboard-assessment] > a').getAttribute('href'), '/cent-s/student/results/assessment')
    assert.equal(await page.locator('.dashboard-goal .student-section-head a').getAttribute('href'), '/cent-s/student/profile')
    for (const theme of ['light', 'dark']) {
      await page.evaluate(theme => { localStorage.setItem('itatest:appearance:v1', theme); document.documentElement.dataset.theme = theme }, theme)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${theme}: no horizontal overflow at ${width}`)
      if ([1440, 390, 320].includes(width)) await page.screenshot({ path: artifact(`dashboard-redesign-${width}-${theme}.png`), fullPage: true })
    }
    if (width === 1440) {
      const resume = await page.locator('[data-dashboard-resume]').boundingBox()
      const recommendation = await page.locator('[data-dashboard-recommendation]').boundingBox()
      assert.equal(Math.round(resume.y), Math.round(recommendation.y))
    }
  }
  fresh = true
  await page.reload(); await settle()
  assert.equal(await page.locator('.dashboard-streak strong').innerText(), '۰ روز')
  assert.equal(await page.locator('.student-score-ring').count(), 0)
  assert.equal(await page.locator('.student-recent').count(), 0)
  await page.locator('[data-dashboard-recommendation] a[href$="/diagnostic/test"]').waitFor()
  await page.screenshot({ path: artifact('dashboard-redesign-new-320.png'), fullPage: true })
  fresh = false; failLibrary = true; failActivity = true; failGoal = true
  await page.reload(); await settle()
  await page.locator('.dashboard-streak button').waitFor()
  await page.locator('.dashboard-goal').getByRole('button', { name: 'دوباره تلاش کن' }).waitFor()
  assert.equal(await page.locator('.dashboard-streak strong').innerText(), '—')
  assert.equal(await page.locator('[data-dashboard-resume] .empty-state').count(), 0)
  await page.locator('[data-dashboard-resume] [role=alert]').waitFor()
  failLibrary = false; failActivity = false; failGoal = false
  await page.locator('[data-dashboard-resume]').getByRole('button', { name: 'دوباره تلاش کن' }).click()
  await page.locator('.dashboard-streak button').click()
  await page.locator('.dashboard-goal').getByRole('button', { name: 'دوباره تلاش کن' }).click()
  await settle()
  assert.equal(await page.locator('.dashboard-streak strong').innerText(), '۴ روز')
  await page.getByRole('progressbar', { name: 'پیشرفت این منبع', exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS: responsive desktop/tablet/mobile, light/dark, real progress and streak, saved goals, destination links, fresh learner, API errors and retry.')
} finally { await browser.close() }
