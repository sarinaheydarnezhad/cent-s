/* global window, document, getComputedStyle */
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { root, browserOptions } from './environment.mjs'

assert(['localhost', '127.0.0.1'].includes(new URL(root).hostname))
const browser = await chromium.launch(browserOptions)
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/api/cent/v1/**', route => {
      const path = new URL(route.request().url()).pathname.split('/api/cent/v1')[1]
      const fixtures = {
        '/curriculum': { courses: [], chapters: [], topics: [], documents: [] },
        '/catalog': { subjects: [], packages: [], trainings: [], products: [] },
        '/status': { payments: 'DEVELOPMENT_MOCK' },
      }
      return route.fulfill({ json: fixtures[path] ?? [] })
    })
    await page.goto(root + '/', { waitUntil: 'domcontentloaded' })
    await page.locator('.public-route h1').waitFor()
    async function staticControl(control, hoverFeedback = false) {
      await page.mouse.move(0, 0)
      const style = () => control.evaluate(element => {
        const style = getComputedStyle(element)
        return { transform: style.transform, shadow: style.boxShadow, background: style.backgroundColor, transition: style.transitionDuration }
      })
      const before = await style()
      await control.hover()
      const after = await style()
      if (hoverFeedback) {
        assert.notEqual(after.background, before.background)
        assert.deepEqual({ ...after, background: before.background }, before)
      } else assert.deepEqual(after, before)
      assert.equal(before.transform, 'none')
      assert.equal(before.transition, '0s')
    }
    await staticControl(page.getByRole('link', { name: 'آشنایی با مسیر آمادگی', exact: true }), true)
    for (const path of ['/exam', '/diagnostic/intro', '/package', '/login', '/']) {
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
      const scrolled = await page.evaluate(() => ({ y:window.scrollY, max:document.documentElement.scrollHeight - window.innerHeight }))
      if (scrolled.max > 100) assert(scrolled.y > 100, `Expected scroll before ${path} at ${width}: ${JSON.stringify(scrolled)}`)
      await page.locator(path === '/' ? '.footer .brand' : `.footer a[href="${new URL(root).pathname}${path}"]`).first().click()
      await page.waitForURL(path === '/' ? root : root + path)
      await page.waitForFunction(() => window.scrollY === 0)
    }
    await page.evaluate(() => window.scrollTo({ top: 350, behavior: 'instant' }))
    await page.evaluate(() => { window.location.hash = 'cart' })
    assert.equal(await page.evaluate(() => window.scrollY), 350, 'Hash changes must preserve scroll')
    await page.goBack()
    await page.waitForURL(root)
    await page.goBack()
    await page.waitForURL(root + '/login')
    await page.waitForFunction(() => window.scrollY === 0)
    const recovery = page.getByRole('button', { name: 'رمز عبورت رو فراموش کردی؟', exact: true })
    await staticControl(recovery)
    await recovery.click()
    const back = page.getByRole('button', { name: 'بازگشت به ورود', exact: true })
    await staticControl(back)
    await back.click()

    const button = page.getByRole('button', { name: 'ورود با رمز عبور', exact: true })
    await button.hover()
    if (width === 1440) {
      await page.waitForFunction(() => {
        const button = document.querySelector('.cent-form .button-primary')
        return button && getComputedStyle(button).transform !== 'none'
      })
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    assert.equal(await page.locator('.public-route').evaluate(element => getComputedStyle(element).animationName), 'none')
    assert.equal(await button.evaluate(element => getComputedStyle(element).transform), 'none')
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('PASS: public navigation and browser Back reset to top; hash changes preserve scroll; button hover feedback; reduced motion; mobile/desktop; no runtime errors.')
} finally {
  await browser.close()
}
