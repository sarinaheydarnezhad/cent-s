import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const root = process.env.CENT_TEST_WEB_URL || 'http://127.0.0.1:5173/cent-s'
const evidence = new URL('./artifacts/result-report-v2/', import.meta.url)
await mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true })
const context = await browser.newContext()
await context.addInitScript(() => sessionStorage.setItem('cent:session:v1', 'isolated-result-test'))
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
const score = (total, correct, incorrect = 0) => ({ total, correct, incorrect, unanswered: total - correct - incorrect, percentage: total ? Math.round(correct / total * 100) : 0 })
const curriculum = { courses: [{ code: 'math', title: 'ریاضی', trainingId: 'math' }, { code: 'logic', title: 'منطق و تحلیل داده', trainingId: 'logic' }, { code: 'reading', title: 'درک مطلب انگلیسی', trainingId: 'reading' }], chapters: [], documents: [], topics: [{ id: 'percent', title: 'درصد و درصد تغییر', courseCode: 'math', chapterId: 'chapter', questionCount: 5 }, { id: 'powers', title: 'قوانین توان‌ها', courseCode: 'math', chapterId: 'chapter', questionCount: 4 }] }
const wrong = new Set([7, 10, 13, 16, 21])
const answers = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [String(i + 1), i + 1 === 19 ? 0 : wrong.has(i + 1) ? 1 : null]))
const outcome = {
  result: { ...score(24, 1, 5), attemptId: 'fixture', createdAt: '2026-12-10', bySubject: { math: score(9, 1, 2), logic: score(9, 0, 2), reading: score(6, 0, 1) }, byTopic: { 'math:percent': { ...score(5, 0, 1), subject: 'math' }, 'math:powers': { ...score(4, 1, 1), subject: 'math' } }, byDifficulty: {}, answers },
  analysis: { strengths: [], weaknesses: ['math:missing'], priorityTopics: ['math:missing', 'math:percent', 'math:powers'], recommendedStudyAreas: [], suggestedNextStep: 'مرور math:missing', personalizedExplanation: 'این پیشنهاد با قواعد آموزشی ثابت و بدون ارسال اطلاعات شما به سرویس خارجی تهیه شده است.', provider: 'rules', status: 'COMPLETED', overallAssessment: '' },
  review: Array.from({ length: 24 }, (_, i) => ({ id: String(i + 1), topic: 'درصد', text: `Report review question ${i + 1}`, options: ['First', 'Second'], correctAnswer: 0, explanation: `Review explanation ${i + 1}`, ...(i === 6 ? { passageId: 'passage' } : {}) })),
  passages: [{ id: 'passage', text: 'A real passage supplied by the outcome API.' }],
}
await page.route('**/api/cent/v1/**', async route => {
  const path = new URL(route.request().url()).pathname.split('/api/cent/v1')[1]
  const data = path === '/me' ? { id: 'fixture', role: 'STUDENT', name: 'سارینا' }
    : path === '/curriculum' ? curriculum : path === '/attempts/fixture' ? outcome : []
  await route.fulfill({ json: data })
})
try {
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto(`${root}/student/results/fixture`)
    await page.getByRole('heading', { name: 'نتیجه کلی آزمون', exact: true }).waitFor()
    for (const name of ['قدم بعدی تو', 'عملکرد درس‌ها و مباحث', 'مرور پاسخ‌ها']) await page.getByRole('heading', { name, exact: true }).waitFor()
    const guidance = page.locator('.rr-next')
    assert.equal(await guidance.getByRole('link', { name: /درصد و درصد تغییر.*ریاضی/ }).getAttribute('href'), '/cent-s/student/practice?course=math&topic=percent')
    assert.equal(await guidance.getByRole('link', { name: 'شروع مطالعه' }).getAttribute('href'), '/cent-s/student/practice?course=math&topic=percent')
    assert.equal(await page.getByRole('link', { name: 'همه نتایج', exact: true }).getAttribute('href'), '/cent-s/student/results')
    const text = await page.locator('body').innerText()
    for (const removed of ['این پیشنهاد با قواعد آموزشی ثابت', 'math:missing', 'پیش‌نمایش نمونه', 'پس از اتصال به بانک']) assert.ok(!text.includes(removed))
    assert.ok(text.includes('نقاط قوت') && text.includes('نقاط نیازمند تقویت'))
    const review = page.locator('.rr-review')
    const grid = review.getByRole('group', { name: 'شماره سؤال‌ها' })
    const filters = review.getByRole('group', { name: 'فیلتر وضعیت پاسخ' })
    assert.equal(await grid.getByRole('button').count(), 24)
    await review.getByText('Report review question 1', { exact: true }).waitFor()
    await review.getByRole('button', { name: 'سؤال قبلی', exact: true }).isDisabled().then(value => assert.equal(value, true))
    await review.getByRole('button', { name: 'سؤال بعدی', exact: true }).click()
    await review.getByText('Report review question 2', { exact: true }).waitFor()
    await filters.getByRole('button', { name: /^نادرست/ }).click()
    assert.equal(await grid.getByRole('button').count(), 5)
    await review.getByText('Report review question 7', { exact: true }).waitFor()
    await review.getByText('A real passage supplied by the outcome API.', { exact: true }).waitFor()
    await review.getByText('Review explanation 7', { exact: true }).waitFor()
    assert.equal(await review.locator('li[data-answer-selected]:not([data-answer-correct])').count(), 1)
    await filters.getByRole('button', { name: /^صحیح/ }).click()
    assert.equal(await grid.getByRole('button').count(), 1)
    await review.getByText('Report review question 19', { exact: true }).waitFor()
    assert.ok(await review.getByRole('button', { name: 'سؤال بعدی', exact: true }).isDisabled())
    await filters.getByRole('button', { name: /^بدون پاسخ/ }).click()
    assert.equal(await grid.getByRole('button').count(), 18)
    await filters.getByRole('button', { name: /^همه/ }).focus()
    await page.keyboard.press('Enter')
    assert.equal(await grid.getByRole('button').count(), 24)
    await grid.getByRole('button').first().click()
    assert.equal(await page.getByText('جزئیات عملکرد مباحث', { exact: true }).count(), 0)
    const performance = page.locator('.rr-performance')
    assert.equal(await performance.getByRole('progressbar').count(), 3)
    assert.equal(await performance.locator('.rr-subject-icon').count(), 3)
    assert.equal(await performance.locator('.analysis-insights li').count(), 2)
    await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo({ top: 0, behavior: 'instant' }) })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `No overflow at ${width}`)
    await page.screenshot({ path: new URL(`report-${width}.png`, evidence).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true })
  }
  // No matching questions is a valid filter state; unresolved priorities fall back to scored subjects.
  outcome.analysis.priorityTopics = ['math:missing']
  outcome.review = outcome.review.slice(0, 1)
  await page.reload()
  await page.locator('.rr-next').getByRole('link', { name: /مرور و تمرین منطق و تحلیل داده/ }).waitFor()
  await page.locator('.rr-filters').getByRole('button', { name: /^صحیح/ }).click()
  await page.getByRole('status').getByText('سؤالی با این وضعیت وجود نداره.', { exact: true }).waitFor()
  const returnTo = '/student/study/11111111-2222-3333-4444-555555555555?page=9'
  await page.goto(`${root}/student/results/fixture?returnTo=${encodeURIComponent(returnTo)}`)
  assert.equal(await page.getByRole('link', { name: 'بازگشت به مطالعه' }).getAttribute('href'), `/cent-s${returnTo}`)
  outcome.review = []
  await page.reload()
  await page.getByText('جزئیات سؤال‌های این آزمون در دسترس نیست.', { exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS: responsive four-card report, real counts, priority links, answer filters, question navigation, passage/answer review, keyboard, empty states, safe reader return, and no overflow or browser errors.')
} finally { await browser.close() }
