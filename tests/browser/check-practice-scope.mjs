import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const root = process.env.CENT_TEST_WEB_URL || 'http://127.0.0.1:5173/cent-s'
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true })
const context = await browser.newContext()
await context.addInitScript(() => sessionStorage.setItem('cent:session:v1', 'isolated-practice-test'))
const page = await context.newPage()
const subjects = ['biology', 'chemistry', 'reading', 'math', 'physics', 'logic']
const curriculum = {
  courses: subjects.map(code => ({ code, title: code, trainingId: code })), documents: [],
  chapters: subjects.flatMap(code => [1, 2].map(n => ({ id: `${code}-${n}`, title: `Lesson ${n}`, sortOrder: n, courseCode: code, sourceId: `practice-source-${code}`, questionCount: 3, practiceOnly: true }))).concat({ id: 'source-lesson', courseCode: 'logic', title: 'Source outline', questionCount: 0 }),
  topics: subjects.flatMap(code => [1, 2].flatMap(n => [
    { id: `${code}-${n}-topic`, title: `Chapter ${n}: Skill ${n}`, chapterId: `${code}-${n}`, courseCode: code, questionCount: 3, contentContract: 'passage-v1' },
    { id: `${code}-${n}-empty`, title: 'No practice', chapterId: `${code}-${n}`, courseCode: code, questionCount: 0 },
  ])),
}
const starts = [], errors = []
page.on('pageerror', e => errors.push(e.message))
await page.route('**/api/cent/v1/**', async route => {
  const path = new URL(route.request().url()).pathname.split('/api/cent/v1')[1]
  let data = {}
  if (path === '/me') data = { id: 'fixture', role: 'STUDENT', name: 'Practice fixture', email: 'fixture@example.invalid' }
  else if (path === '/curriculum') data = curriculum
  else if (path === '/me/library') data = { trainings: [], documents: [], entitlements: [], readableTrainingIds: subjects,
    subjectAccess: subjects.map(subjectId => ({ subjectId, startsAt: '2026-01-01T00:00:00Z', expiresAt: null, revokedAt: null })) }
  else if (path === '/me/chapter-practice') data = { chapterIds: [] }
  else if (path === '/reviewed-assessments/' || path === '/me/orders' || path === '/attempts/') {
    data = []
    if (path === '/attempts/' && route.request().method() === 'POST') {
      const body = route.request().postDataJSON(); starts.push(body)
      data = { id: 'issued-' + starts.length, kind: 'practice', contentContract: 'passage-v1', expiresAt: new Date(Date.now() + 3600000).toISOString(), questions: [
        { id: 'q', subject: body.course, topic: 'Skill', difficulty: 'easy', text: 'Practice fixture', options: ['A', 'B', 'C'] },
      ] }
    }
  } else if (path.includes('/presence')) data = { remainingMilliseconds: 3600000, running: true }
  await route.fulfill({ json: data })
})
const subject = page.getByRole('combobox', { name: 'انتخاب درس' })
const chapter = page.getByRole('combobox', { name: 'انتخاب فصل' })
const topic = page.getByRole('combobox', { name: 'انتخاب مبحث' })
const start = page.getByRole('button', { name: 'شروع آزمون', exact: true })
try {
  for (const code of subjects) {
    await page.goto(`${root}/student/practice?course=${code}`)
    await subject.waitFor()
    assert.equal(await page.getByRole('combobox').count(), 3)
    assert.equal(await chapter.locator('option').count(), 3)
    assert.equal(await start.isDisabled(), true)
    await chapter.selectOption(`${code}-1`)
    assert.equal(await topic.inputValue(), '')
    assert.equal(await start.isEnabled(), true)
    assert.match(await chapter.locator('option').nth(1).innerText(), /فصل ۱:/)
    const specific = ['math', 'physics', 'logic'].includes(code)
    assert.equal(await topic.locator('option').count(), specific ? 2 : 1)
    if (specific) {
      assert.equal(await topic.locator('option').nth(1).innerText(), 'Skill 1')
      await topic.selectOption(`${code}-1-topic`)
      await chapter.selectOption(`${code}-2`)
      assert.equal(await topic.inputValue(), '')
      assert.equal(await topic.locator('option').nth(1).getAttribute('value'), `${code}-2-topic`)
      await chapter.selectOption(`${code}-1`)
    }
    await start.click()
    await page.getByRole('heading', { name: 'Practice fixture' }).waitFor()
    assert.equal(starts.at(-1).course, code)
    assert.equal(starts.at(-1).chapterId, `${code}-1`)
    assert.equal(starts.at(-1).topicId, undefined)
    assert.equal(starts.at(-1).contentContract, 'passage-v1')
  }
  await page.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith('cent:exam:')).forEach(k => sessionStorage.removeItem(k)))
  await page.goto(`${root}/student/practice?course=math`)
  await chapter.selectOption('math-1'); await topic.selectOption('math-1-topic')
  await start.click(); await page.getByRole('heading', { name: 'Practice fixture' }).waitFor()
  assert.equal(starts.at(-1).topicId, 'math-1-topic')
  await page.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith('cent:exam:')).forEach(k => sessionStorage.removeItem(k)))
  await page.goto(`${root}/student/practice?course=math&chapter=math-1`)
  await topic.selectOption('math-1-topic')
  await subject.selectOption('biology')
  assert.equal(await chapter.inputValue(), '')
  assert.equal(await topic.inputValue(), '')
  assert.equal(await topic.isDisabled(), true)
  assert.equal(await start.isDisabled(), true)
  await page.goto(`${root}/student/preparation`)
  await page.locator('[data-readiness-course]').first().waitFor()
  assert.equal(await page.locator('[data-readiness-course]').count(), 6)
  assert.equal(await page.locator('[data-readiness-chapter]').count(), 12)
  assert.equal(await page.getByText('Source outline').count(), 0)
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(`${root}/student/practice?course=biology&chapter=biology-1`)
    await chapter.waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    assert.equal(await topic.locator('option').count(), 1)
  }
  assert.deepEqual(errors, [])
  console.log('PASS: all six subjects, automatic All Topics, eligible topics, chapter/subject resets, chapter-only deep link, seven API start requests, canonical chapters on My Preparation, and mobile/desktop widths.')
} finally { await browser.close() }
