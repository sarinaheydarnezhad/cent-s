import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const root = process.env.CENT_TEST_WEB_URL || 'http://127.0.0.1:5173/cent-s'
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true })
const context = await browser.newContext()
await context.addInitScript(() => sessionStorage.setItem('cent:session:v1', 'isolated-result-test'))
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
const score = percentage => ({ total: 5, correct: percentage / 20, incorrect: 5 - percentage / 20, unanswered: 0, percentage })
const curriculum = { courses: [{ code: 'math', title: 'ریاضی', trainingId: 'math' }, { code: 'biology', title: 'زیست‌شناسی', trainingId: 'biology' }], chapters: [], documents: [], topics: [{ id: 'algebra', title: 'جبر', courseCode: 'math', chapterId: 'chapter', questionCount: 5 }] }
const outcome = {
  result: { ...score(40), attemptId: 'fixture', createdAt: '2026-12-10', bySubject: { math: score(40), biology: score(80) }, byTopic: { 'math:algebra': { ...score(40), subject: 'math' } }, byDifficulty: {}, answers: { q: 1 } },
  analysis: { strengths: [], weaknesses: ['math:missing'], priorityTopics: ['math:missing', 'math:algebra'], recommendedStudyAreas: [], suggestedNextStep: 'مرور math:missing', personalizedExplanation: 'این پیشنهاد با قواعد آموزشی ثابت و بدون ارسال اطلاعات شما به سرویس خارجی تهیه شده است.', provider: 'rules', status: 'COMPLETED', overallAssessment: '' },
  review: [{ id: 'q', topic: 'جبر', text: 'Report review question', options: ['First', 'Second'], correctAnswer: 0, explanation: 'Review explanation' }],
}
await page.route('**/api/cent/v1/**', async route => {
  const path = new URL(route.request().url()).pathname.split('/api/cent/v1')[1]
  const data = path === '/me' ? { id: 'fixture', role: 'STUDENT', name: 'Report fixture' }
    : path === '/curriculum' ? curriculum : path === '/attempts/fixture' ? outcome : []
  await route.fulfill({ json: data })
})
try {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(`${root}/student/results/fixture`)
    const performance = page.getByRole('button', { name: 'عملکرد درس‌ها و مباحث', exact: true })
    const review = page.getByRole('button', { name: 'مرور پاسخ‌ها', exact: true })
    await performance.waitFor()
    const guidance = page.locator('.assessment-guidance')
    assert.equal(await guidance.getByRole('link', { name: 'جبر', exact: true }).getAttribute('href'), '/cent-s/student/practice?course=math&topic=algebra')
    const text = await page.locator('body').innerText()
    for (const removed of ['نام بعضی مباحث', 'جزئیات مباحث نامشخص', 'این پیشنهاد با قواعد آموزشی ثابت', 'math:missing']) assert.ok(!text.includes(removed))
    assert.ok(text.includes('نقاط قوت') && text.includes('زیست‌شناسی · 80٪'))
    assert.ok(text.includes('نقاط نیازمند تقویت') && text.includes('ریاضی · 40٪'))
    for (const toggle of [performance, review]) {
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
      await toggle.click()
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true')
    }
    await page.getByText('سؤال 1', { exact: true }).click()
    await page.getByText('Report review question', { exact: true }).waitFor()
    await page.getByText('Review explanation', { exact: true }).waitFor()
    await review.click()
    assert.equal(await review.getAttribute('aria-expanded'), 'false')
    const content = page.locator(`[id="${await review.getAttribute('aria-controls')}"]`)
    assert.equal(await content.getAttribute('inert'), '')
    await performance.focus()
    await page.keyboard.press('Enter')
    assert.equal(await performance.getAttribute('aria-expanded'), 'false')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  }
  // When every old topic is unresolved, use the actual subject scores for next steps.
  outcome.analysis.priorityTopics = ['math:missing']
  await page.reload()
  await page.locator('.assessment-guidance').getByRole('link', { name: 'مرور و تمرین ریاضی' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS: desktop/mobile recommendations, removed messages, scored strengths/weaknesses, slide toggles, keyboard access, nested answer review, and subject fallback.')
} finally { await browser.close() }
