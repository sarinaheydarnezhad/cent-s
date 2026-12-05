import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { artifact, browserOptions, root } from './environment.mjs'

const createdAt = '2026-11-30T12:00:00Z'
const order = {
  id: 'preview', title: 'ریاضی', status: 'PAID', kind: 'SUBJECT_ORDER', provider: 'MOCK',
  reference: '12345', amountRial: 4900000, createdAt,
}
const plan = { months: 12, priceRial: 4900000, salePriceRial: null }
const training = { id: 'math-training', title: 'آمادگی ریاضی', description: 'مرور مباحث پایه' }
const course = { code: 'math', title: 'ریاضی', trainingId: training.id }
const resource = { id: 'math-doc', title: 'درس‌نامهٔ ریاضی', trainingId: training.id, courseCode: 'math', sourceId: 'math-source', pageCount: 1 }
const secondTraining = { id: 'physics-training', title: 'آمادگی فیزیک' }
const inactiveTraining = { id: 'logic-training', title: 'آمادگی منطق' }
const inactiveResource = { ...resource, id: 'logic-doc', title: 'درس‌نامهٔ منطق', trainingId: inactiveTraining.id }
const library = {
  trainings: [training, secondTraining, inactiveTraining], documents: [resource, inactiveResource], notes: [], entitlements: [],
  progress: [{ documentId: inactiveResource.id, lastPage: 1, furthestPage: 1, updatedAt: createdAt }],
  readableTrainingIds: [training.id, secondTraining.id], readableDocumentIds: [resource.id], hasSubscription: false,
}
const quote = {
  id: 'preview', expiresAt: '2090-01-01T12:00:00Z', subtotalRial: 4900000, discountRial: 0, payableRial: 4900000,
  items: [{ selection: { id: 'math', isPackage: false, months: 12 }, title: course.title, subjectIds: ['math'], plan }],
  lines: [{ subjectId: 'math', title: course.title, payableRial: 4900000, months: 12 }],
}
const counts = { chapters: 1, topics: 1, lessons: 1, exercises: 0, questions: 0 }
const endpoints = {
  '/status': { payments: 'DEVELOPMENT_MOCK' },
  '/me/library': library,
  '/me/orders': [order],
  '/me/orders/preview/verify': { paid: true },
  '/me/orders/preview': { order, quote, access: [] },
  '/subject-quotes/preview': quote,
  '/me/subject-access': [],
  '/me/notes': [],
  '/me/mastery': { courses: [] },
  '/attempts/': [],
  '/curriculum': { courses: [course], chapters: [], topics: [], documents: [resource] },
  '/documents/math-doc': { document: resource, sections: [], notes: [], progress: null, watermark: 'Preview' },
  '/documents/math-doc/source-sections': [{ id: 'math-section', heading: 'ریاضی', text: 'این یک متن نمونه برای بررسی نمایش درس‌نامه است.' }],
  '/admin/documents/math-doc/preview/': { document: resource, sections: [] },
  '/catalog': {
    trainings: [training], packages: [],
    subjects: [{ subjectId: 'math', title: course.title, available: true, plans: [plan], published: counts, draft: counts }],
  },
  '/admin/access': { role: 'SuperAdmin', permissions: ['overview', 'users', 'content', 'exams', 'finance', 'roles', 'settings'] },
  '/admin/overview': { asOf: createdAt, users: 1, resources: 1, publishedResources: 1, availableAssessments: 1, submittedAttempts: 1, finance: null },
  '/admin/orders': { page: 1, pageSize: 20, total: 1, items: [{ ...order, userEmail: 'preview@example.test' }] },
}

const routes = {
  public: [
    ['/', '.public-hero'], ['/exam', '.exam-guide-hero'], ['/diagnostic/intro', '.public-intro-copy'], ['/login', '.auth-card h1'],
    ['/page-not-found', '.public-not-found h1'],
  ],
  student: [
    ['/student', '.student-welcome'], ['/student/content', '.reading-resource'], ['/student/notes', '.panel-page-heading'],
    ['/student/preparation', '.panel-page-heading'], ['/student/analysis', '.panel-page-heading'],
    ['/student/results', '.panel-page-heading'], ['/student/profile', '.student-profile-panel'],
    ['/student/results/preview', '.panel-page-heading'], ['/student/practice', '.panel-page-heading'], ['/diagnostic/test', '.panel-page-heading'],
    ['/student/study/math-doc', '.cent-source-text h2'],
    ['/student/simulators', '.student-exam-picker h1'], ['/student/mock-exams', '.student-exam-picker h1'],
    ['/package', '.subject-course-card'], ['/courses/math', '.course-detail-hero'],
    ['/checkout?quote=preview', '.subject-checkout-payment'], ['/checkout/development?order=preview', '.panel-page-heading'],
    ['/checkout/success?order=preview', '.commerce-result-card'],
  ],
  admin: [
    ['/admin', '.admin-metric'], ['/admin/orders', '.data-table'], ['/admin/content-preview/math-doc', '.preview-section-picker'],
    ...['users', 'resources', 'content', 'assessments', 'questions', 'subscriptions', 'packages', 'reports', 'roles', 'settings']
      .map(section => [`/admin/${section}`, '.panel-page-heading']),
  ],
}

const styles = (page, selector, properties) => page.locator(selector).first().evaluate((element, properties) => {
  const computed = getComputedStyle(element)
  return properties.map(property => computed.getPropertyValue(property))
}, properties)

const browser = await chromium.launch(browserOptions)
try {
  for (const [mode, canvas] of [['light', 'rgb(241, 244, 243)'], ['dark', 'rgb(24, 34, 31)']]) {
    let panel, heading, topbar, primaryAction, themeToggle
    for (const [area, pages] of Object.entries(routes)) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', colorScheme: mode })
      await context.addInitScript(area => {
        if (area !== 'public') sessionStorage.setItem('cent:session:v1', 'theme-preview')
      }, area)
      await context.route('**/api/cent/v1/**', route => {
        const path = new URL(route.request().url()).pathname.split('/api/cent/v1')[1]
        if (path === '/me') return route.fulfill({ json: { id: 'preview', name: 'Preview', role: area === 'admin' ? 'SuperAdmin' : 'STUDENT' } })
        if (Object.hasOwn(endpoints, path)) return route.fulfill({ json: endpoints[path] })
        return route.fulfill({ status: 503, json: { message: 'Fixture unavailable' } })
      })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      for (const [path, ready] of pages) {
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(root + path)
        await page.locator(ready).first().waitFor({ timeout: 8000 }).catch(error => {
          throw new Error(`${mode} ${path} failed to render ${ready}`, { cause: error })
        })
        assert.equal(await page.locator('html').getAttribute('data-theme'), mode)
        const shell = page.locator('.admin-app, .dashboard-main, .reading-workspace, .public-standalone, .student-exam-workspace, .site-shell .public-route').first()
        assert.equal(await shell.evaluate(element => getComputedStyle(element).backgroundColor), canvas, path)
        const title = page.locator('.panel-heading-text h1')
        if (await title.count()) {
          const currentPanel = await styles(page, '.panel-page-heading', ['background-color', 'border-radius', 'border-top-color'])
          const currentHeading = await styles(page, '.panel-heading-text h1', ['font-size', 'color', 'line-height'])
          panel ??= currentPanel
          heading ??= currentHeading
          assert.deepEqual(currentPanel, panel, path)
          assert.deepEqual(currentHeading, heading, path)
        }
        const topbarSelector = '.public-header, .public-standalone-header, .dashboard-topbar, .admin-header, .cent-reader-header'
        if (await page.locator(topbarSelector).count()) {
          const currentTopbar = await styles(page, topbarSelector, ['background-color', 'border-bottom-color'])
          topbar ??= currentTopbar
          assert.deepEqual(currentTopbar, topbar, path)
        }
        if (await page.locator('.appearance-toggle').count()) {
          const currentToggle = await styles(page, '.appearance-toggle', ['width', 'height', 'background-color', 'border-radius', 'color'])
          themeToggle ??= currentToggle
          assert.deepEqual(currentToggle, themeToggle, path)
        }
        if (['/student/profile', '/checkout?quote=preview', '/admin/orders'].includes(path)) {
          const currentAction = await styles(page, '.button-primary:not(:disabled)', ['background-color', 'color', 'border-radius'])
          primaryAction ??= currentAction
          assert.deepEqual(currentAction, primaryAction, path)
        }
        if (path === '/admin/orders') {
          assert.equal(await page.locator('.data-table th[scope=col]').count(), 7)
          assert.equal((await styles(page, '.data-table', ['background-color']))[0], panel[0])
          assert.notEqual((await styles(page, '.data-table th', ['background-color']))[0], panel[0])
        }
        if (path === '/student/content') {
          assert.deepEqual(await page.locator('.reading-collection h2').allTextContents(), [training.title, secondTraining.title])
          await page.getByText('۲ دورهٔ در دسترس', { exact: true }).waitFor()
          await page.getByText('دورهٔ ریاضی', { exact: true }).waitFor()
          assert.equal(await page.locator('.reading-resume').count(), 0)
        }
        for (const width of [1440, 768, 360, 320]) {
          await page.setViewportSize({ width, height: 900 })
          const actualWidth = await page.evaluate(() => document.documentElement.scrollWidth)
          assert.ok(actualWidth <= width, `${mode} ${path} overflows at ${width}px (${actualWidth}px)`)
          if (process.env.ITATEST_TEST_EVIDENCE && [1440, 360].includes(width) && ['/student/profile', '/checkout?quote=preview', '/checkout/success?order=preview', '/admin/orders'].includes(path)) {
            const name = path.split('?')[0].slice(1).replaceAll('/', '-')
            await page.screenshot({ path: artifact(`${mode}-${name}-${width}.png`) })
          }
        }
      }
      assert.deepEqual(errors, [], `${mode} ${area}`)
      await context.close()
    }
  }
  const routeCount = Object.values(routes).reduce((total, pages) => total + pages.length, 0)
  console.log(`Shared theme verified on ${routeCount} routes at four viewport widths in light and dark mode.`)
} finally {
  await browser.close()
}
