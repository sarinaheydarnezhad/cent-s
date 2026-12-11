/* global window, document */
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { root, browserOptions, artifact } from './environment.mjs'

assert(['localhost', '127.0.0.1'].includes(new URL(root).hostname))
const browser = await chromium.launch(browserOptions)
try {
  for (const [width, method] of [[390, 'sms'], [1440, 'password']]) {
    console.log(`Checking ${width}px ${method} flow`)
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    page.setDefaultTimeout(60000)
    const errors = [], requests = []
    page.on('pageerror', e => errors.push(e.message))
    const subjects = ['math', 'reading', 'physics', 'logic'].map((subjectId, i) => ({
      subjectId, title: ['ریاضی', 'درک مطلب انگلیسی', 'فیزیک', 'منطق'][i], available: true, trainingId: subjectId,
      plans: [{ months: 6, priceRial: 10000000, salePriceRial: subjectId === 'logic' ? 8000000 : null }],
    }))
    const packages = [{ id: 'base', title: 'بستهٔ ریاضی و درک مطلب', subjectIds: ['math', 'reading'], active: true,
      plans: [{ months: 6, priceRial: 14000000, salePriceRial: 12000000 }] },
      { id: 'all', title: 'بستهٔ کامل', subjectIds: ['math', 'reading', 'physics', 'logic'], active: true,
        plans: [{ months: 6, priceRial: 26000000, salePriceRial: null }] }]
    const questions = ['math', 'reading', 'physics'].map((subject, i) => ({ id: 'q' + i, subject, topic: 'مبحث ' + i,
      text: 'پرسش نمونهٔ ' + (i + 1), options: ['گزینه اول', 'گزینه دوم', 'گزینه سوم'], difficulty: 'easy' }))
    const user = { id: 'existing-student', name: 'دانشجوی موجود', role: 'STUDENT', hasPassword: method === 'password' }
    let attempt, answerDraft = {}, sent = false, quoteBody, claimed = false
    const outcome = { result: { attemptId: 'attempt', createdAt: new Date().toISOString(), total: 3, correct: 1, incorrect: 1, unanswered: 1, percentage: 33,
      bySubject: Object.fromEntries(questions.map((q, i) => [q.subject, { total: 1, correct: i === 0 ? 1 : 0, incorrect: i === 1 ? 1 : 0, unanswered: i === 2 ? 1 : 0, percentage: i === 0 ? 100 : 0 }])),
      byTopic: Object.fromEntries(questions.map((q, i) => [q.subject + ': ' + q.topic, { subject: q.subject, total: 1, correct: i === 0 ? 1 : 0, incorrect: i === 1 ? 1 : 0, unanswered: i === 2 ? 1 : 0, percentage: i === 0 ? 100 : 0 }])), byDifficulty: {}, answers: {} },
      analysis: { strengths: [], weaknesses: [], priorityTopics: [], recommendedStudyAreas: [], suggestedNextStep: '', personalizedExplanation: '', overallAssessment: '', status: 'COMPLETED', provider: 'rules' }, review: [] }
    const library = { trainings: [], documents: [], notes: [], progress: [], entitlements: [], subjectAccess: [], hasSubscription: false, readableTrainingIds: [] }
    await page.route('**/api/cent/v1/**', async route => {
      const req = route.request(), path = new URL(req.url()).pathname.split('/api/cent/v1')[1]
      const body = req.postDataJSON()
      requests.push({ path, body })
      let json
      if (path === '/diagnostic-journey/configuration') json = { exam: { id: 'version', title: 'آزمون', courses: subjects.map(s => ({ code: s.subjectId, title: s.title, questionCount: 1, durationMinutes: 10 })) } }
      else if (path === '/diagnostic-journey/start') {
        assert.deepEqual(body.courses, ['math', 'reading', 'physics'])
        assert.match(req.headers()['x-diagnostic-token'], /^[0-9a-f]{64}$/)
        attempt = { id: 'attempt', versionId: 'version', courses: body.courses, expiresAt: new Date(Date.now() + 1800000).toISOString(), submittedAt: null, answers: {}, questions }
        json = attempt
      } else if (path === '/diagnostic-journey/attempt') json = { ...attempt, answers: answerDraft }
      else if (path === '/diagnostic-journey/answers') { answerDraft = body.answers; return route.fulfill({ status: 204 }) }
      else if (path === '/diagnostic-journey/submit') { attempt.submittedAt = new Date().toISOString(); json = { ready: true } }
      else if (path === '/diagnostic-journey/sms/request') {
        assert(attempt.submittedAt); sent = true
        json = { challengeId: 'challenge', phone: body.phone, expiresAt: new Date(Date.now() + 120000).toISOString(), resendAt: new Date(Date.now() + 60000).toISOString(), serverTime: new Date().toISOString() }
      } else if (path === '/auth/sms/verify' || path === '/auth/password/login') json = { user, token: 'verified-session', expiresAt: new Date(Date.now() + 3600000).toISOString() }
      else if (path === '/diagnostic-journey/claim') { assert.equal(req.headers().authorization, 'Bearer verified-session'); const returningStudent = claimed; claimed = true; json = { attemptId: 'attempt', hasPassword: user.hasPassword, returningStudent } }
      else if (path === '/diagnostic-journey/eligibility') json = { firstAttempt: !claimed }
      else if (path === '/placement-exam') json = { exam: null }
      else if (path === '/me') json = user
      else if (path === '/me/library') json = library
      else if (path === '/attempts/attempt') json = outcome
      else if (path === '/catalog') json = { subjects, packages, trainings: [] }
      else if (path === '/curriculum') json = { courses: subjects.map(s => ({ code: s.subjectId, title: s.title, trainingId: s.trainingId })), chapters: [], topics: [], documents: [] }
      else if (path === '/diagnostic-journey/pages') json = [{ code: 'math', pages: 100 }, { code: 'reading', pages: 81 }, { code: 'physics', pages: 90 }, { code: 'logic', pages: 90 }]
      else if (path === '/status') json = { payments: 'DEVELOPMENT_MOCK' }
      else if (path === '/cart-quotes') {
        quoteBody = body
        json = { id: 'real-checkout-quote', subjectIds: ['math', 'reading', 'physics', 'logic'], distinctCount: 4, subtotalRial: 34000000, discountRial: 4000000, payableRial: 30000000, expiresAt: new Date(Date.now() + 900000).toISOString(), lines: [] }
      } else if (path === '/subject-quotes/real-checkout-quote') json = { id: 'real-checkout-quote', subjectIds: [], subtotalRial: 34000000, discountRial: 4000000, payableRial: 30000000, expiresAt: new Date(Date.now() + 900000).toISOString(), lines: [] }
      else json = []
      await route.fulfill({ json })
    })
    await page.goto(root + '/diagnostic/intro', { waitUntil: 'domcontentloaded', timeout: 90000 })
    console.log('Intro loaded')
    assert.equal(await page.getByRole('link', { name: 'شروع تعیین سطح', exact: true }).getAttribute('href'), new URL(root).pathname + '/diagnostic/test')
    assert.equal(await page.getByRole('link', { name: 'آزمون رایگان · ورود پس از آزمون' }).count(), 0)
    await page.getByRole('link', { name: 'شروع تعیین سطح', exact: true }).click()
    await page.getByRole('heading', { name: 'مسیرت رو با شناخت خودت شروع کن', exact: true }).waitFor()
    const selection = page.locator('.dj-selection')
    assert.equal(await selection.getByText('شروع بدون شماره موبایل؛ ورود فقط برای دیدن گزارش.', { exact: true }).count(), 0)
    const startButton = selection.getByRole('button', { name: 'شروع آزمون رایگان', exact: true })
    assert(await startButton.isDisabled())
    await selection.getByText('برای شروع، حداقل یک درس رو انتخاب کن.', { exact: true }).waitFor()
    const mathChoice = selection.getByRole('button', { name: /ریاضی.*سؤال/ })
    await mathChoice.focus()
    await page.keyboard.press('Space')
    assert.equal(await mathChoice.getAttribute('aria-pressed'), 'true')
    assert.equal(await mathChoice.locator('.dj-subject-check svg').count(), 1)
    assert.equal(await startButton.isDisabled(), false)
    await page.keyboard.press('Space')
    assert.equal(await mathChoice.getAttribute('aria-pressed'), 'false')
    assert(await startButton.isDisabled())
    assert.equal(await selection.locator('.dj-subject-icon').evaluateAll(nodes => nodes.every(node => node.getBoundingClientRect().width <= 40)), true)
    await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo({ top: 0, behavior: 'instant' }) })
    await page.screenshot({ path: artifact(`diagnostic-selection-empty-${width}.png`), fullPage: true })
    for (const name of ['ریاضی', 'درک مطلب انگلیسی', 'فیزیک']) await page.getByRole('button', { name: new RegExp(name + '.*سؤال') }).click()
    await selection.getByRole('status').getByText('۳ درس انتخاب شده', { exact: true }).waitFor()
    assert.match(await selection.locator('.dj-selection-summary').innerText(), /۳ سؤال.*۳۰ دقیقه/s)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false)
    await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo({ top: 0, behavior: 'instant' }) })
    await page.screenshot({ path: artifact(`diagnostic-selection-${width}.png`), fullPage: true })
    assert.equal(await page.locator('input[type=tel]').count(), 0)
    assert(!requests.some(r => r.path.startsWith('/auth/') || r.path.includes('/sms/')))
    await page.getByRole('button', { name: 'شروع آزمون رایگان' }).click()
    console.log('Anonymous exam started')
    await page.getByText('گزینه دوم', { exact: true }).click()
    await page.getByText('پاسخ‌ها ذخیره شده‌اند.', { exact: true }).waitFor()
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByRole('radio').nth(1).waitFor()
    assert(await page.getByRole('radio').nth(1).isChecked())
    await page.getByRole('button', { name: 'پایان آزمون', exact: true }).click()
    await page.getByRole('button', { name: 'ثبت نهایی و دیدن نتیجه' }).click()
    await page.getByRole('heading', { name: 'نتیجه‌ات آماده‌ست' }).waitFor()
    console.log('Results gate reached')
    await page.screenshot({ path: artifact(`diagnostic-gate-${width}.png`), fullPage: true })
    if (method === 'password') await page.getByRole('button', { name: 'قبلاً رمز عبور ساختی؟ ورود با رمز عبور' }).click()
    await page.getByLabel('شماره موبایل', { exact: true }).fill('۰۹۱۲۳۴۵۶۷۸۹')
    if (method === 'sms') {
      await page.getByRole('button', { name: 'دریافت کد تأیید', exact: true }).click()
      await page.getByLabel('کد تأیید', { exact: true }).fill('123456')
      assert(await page.getByRole('button', { name: /ارسال دوباره کد تا/ }).isDisabled())
      await page.getByRole('button', { name: 'نمایش نتیجه', exact: true }).click()
    } else {
      await page.getByLabel('رمز عبور', { exact: true }).fill('existing-password')
      await page.getByRole('button', { name: 'ورود و نمایش نتیجه' }).click()
      assert.equal(sent, false)
    }
    await page.getByRole('heading', { name: 'سطح فعلی تو: مقدماتی' }).waitFor()
    console.log('Report reached')
    await page.getByText(/تقریباً ۴ هفته برای ۲۷۱ صفحه/).waitFor()
    assert.equal(await page.getByText('نام مبحث در دسترس نیست', { exact: true }).count(), 0)
    const best = page.locator('.dj-best')
    await best.getByRole('heading', { name: 'بستهٔ ریاضی و درک مطلب + دورهٔ فیزیک' }).waitFor()
    const mathChip = page.locator('.dj-chips').getByRole('button', { name: 'ریاضی', exact: true })
    assert.equal(await mathChip.getAttribute('aria-pressed'), 'true')
    const selectedColor = await mathChip.evaluate(el => getComputedStyle(el).backgroundColor)
    await mathChip.click()
    assert.equal(await mathChip.getAttribute('aria-pressed'), 'false')
    assert.notEqual(await mathChip.evaluate(el => getComputedStyle(el).backgroundColor), selectedColor)
    await mathChip.click()
    assert.equal(await mathChip.getAttribute('aria-pressed'), 'true')
    await best.getByRole('heading', { name: 'بستهٔ ریاضی و درک مطلب + دورهٔ فیزیک' }).waitFor()
    assert.equal(await page.getByRole('link', { name: 'رفتن به آموزش‌ها', exact: true }).getAttribute('href'), new URL(root).pathname + '/package')
    await page.locator('.dj-offers').getByRole('heading', { name: 'بستهٔ کامل', exact: true }).waitFor()
    assert.equal(await page.locator('.dj-offers > article').count(), 2)
    assert.equal(await page.locator('.dj-single h3').filter({ hasText: /^ریاضی$/ }).count(), 0)
    await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo({ top: 0, behavior: 'instant' }) })
    await page.screenshot({ path: artifact(`diagnostic-report-${width}.png`), fullPage: true })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false)
    await best.getByRole('button', { name: 'افزودن به سبد خرید' }).click()
    assert.equal(await page.locator('.dj-cart-row').count(), 2)
    assert.equal(await page.locator('.dj-singles').count(), 0)
    assert(await best.getByRole('button', { name: '✓ در سبد خرید' }).isDisabled())
    await page.locator('.dj-cart').getByRole('button', { name: 'ادامه و پرداخت' }).click()
    await page.waitForURL('**/checkout?quote=real-checkout-quote')
    await page.getByRole('heading', { name: 'جمع‌بندی پرداخت' }).waitFor()
    assert.deepEqual(quoteBody.items, [{ id: 'base', months: 6, isPackage: true }, { id: 'physics', months: 6, isPackage: false }])
    assert.deepEqual(errors, [])
    const pdf = await page.request.get(root + '/samples/Itatest_Math_Sample.pdf')
    assert.equal(pdf.status(), 200); assert.equal((await pdf.body()).subarray(0, 4).toString(), '%PDF')
    // The same old button now selects the legacy experience for this account.
    await page.goto(root + '/diagnostic/intro')
    await page.getByRole('link', { name: 'شروع تعیین سطح', exact: true }).click()
    await page.locator('.student-exam-workspace').waitFor()
    assert.equal(await page.locator('.dj-selection').count(), 0)
    assert(requests.some(r => r.path === '/diagnostic-journey/eligibility'))
    // Browser completion history also selects legacy login after signing out.
    await page.evaluate(() => sessionStorage.clear())
    await page.goto(root + '/diagnostic/test')
    await page.waitForURL('**/login')
    assert.equal(await page.locator('.dj-selection').count(), 0)
    // Account history wins over another student's browser completion marker.
    claimed = false
    await page.evaluate(() => sessionStorage.setItem('cent:session:v1', 'verified-session'))
    await page.goto(root + '/diagnostic/test')
    await page.locator('.dj-selection').waitFor()
    assert.equal(await page.locator('input[type=tel]').count(), 0)
    // A returning account signing in through the header also saves its pending result.
    claimed = true
    await page.evaluate(() => sessionStorage.setItem('itatest:diagnostic-journey', 'a'.repeat(64)))
    await page.goto(root + '/diagnostic/test')
    await page.waitForURL('**/student/results/attempt')
    assert.equal(await page.evaluate(() => sessionStorage.getItem('itatest:diagnostic-journey')), null)
    await page.close()
  }
  console.log('Diagnostic journey: mobile SMS, desktop password, saved answers, report, live-price cart structure, checkout routing and PDF passed (UI fixtures).')
} finally { await browser.close() }
