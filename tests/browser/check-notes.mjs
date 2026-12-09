/* global fetch, crypto, console, sessionStorage, document */
import { chromium } from 'playwright'
import process from 'node:process'
import { URL } from 'node:url'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { api, root, artifact, browserOptions, requireLocalPreview } from './environment.mjs'

await requireLocalPreview()
async function request(path, token, method = 'GET', body) {
  const response = await fetch(api + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined })
  assert.ok(response.ok, `${path}: ${response.status} ${response.ok ? '' : await response.text()}`)
  return response.status === 204 ? null : response.json()
}
assert.ok(process.env.CENT_ADMIN_FIXTURES, 'Use an isolated Cent.Preview database with student fixtures and sandbox offers.')
const learner = JSON.parse(readFileSync(process.env.CENT_ADMIN_FIXTURES, 'utf8')).find(fixture => fixture.role === 'STUDENT')
assert.ok(learner)
const { subjects } = await request('/catalog')
const course = subjects.find(subject => subject.subjectId === 'math')
assert.ok(course?.plans.length, 'Import the curriculum and prepare sandbox offers before running this check.')
let library = await request('/me/library', learner.token)
if (!library.readableTrainingIds.includes(course.trainingId)) {
  const quote = await request('/cart-quotes', learner.token, 'POST', {
    items: [{ id: course.subjectId, months: course.plans[0].months, isPackage: false }],
  })
  const order = await request('/subject-checkout', learner.token, 'POST', { quoteId: quote.id, requestId: crypto.randomUUID() })
  await request(`/development/payments/${order.id}`, learner.token, 'POST', { outcome: 'success' })
  library = await request('/me/library', learner.token)
}
const doc = library.documents.find(document => document.trainingId === course.trainingId && library.readableDocumentIds.includes(document.id))
assert.ok(doc, 'Expected a readable math resource.')
const browser = await chromium.launch(browserOptions)
try {
  const page = await browser.newPage({ viewport: { width: 1365, height: 950 } })
  const errors = [], savedIds = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(root + '/')
  await page.evaluate(token => sessionStorage.setItem('cent:session:v1', token), learner.token)
  await page.goto(`${root}/student/study/${doc.id}?page=1`)
  const editor = page.getByLabel('متن یادداشت')
  const saveButton = page.getByRole('button', { name: 'ثبت یادداشت', exact: true })
  const editButton = page.getByRole('button', { name: 'ویرایش یادداشت', exact: true })
  const noteText = '.cent-page-notes .cent-note-text p'
  async function save(text, action = saveButton) {
    await editor.fill(text)
    const response = page.waitForResponse(r => r.request().method() === 'PUT' && new URL(r.url()).pathname.includes('/notes/'))
    await action.click()
    const saved = await response
    assert.equal(saved.status(), 200, `Saving '${text}': ${await saved.text()}`)
    const note = await saved.json()
    await page.locator('.cent-save-status').filter({ hasText: 'در حساب شما ذخیره شد' }).waitFor()
    assert.equal(await editor.inputValue(), '')
    assert.equal(await saveButton.isDisabled(), true)
    assert.equal(await page.getByRole('button', { name: 'یادداشت جدید', exact: true }).count(), 0)
    return note
  }
  await editor.waitFor()
  assert.equal(await page.locator(noteText).count(), 0, 'Use a fresh disposable student account.')
  const anchor = page.getByRole('slider', { name: 'محل یادداشت روی صفحه' })
  if (await anchor.isVisible()) {
    await anchor.focus()
    await anchor.press('Home')
    await anchor.press('ArrowUp')
  }
  let firstNote
  for (let i = 1; i <= 3; i++) {
    const note = await save(`Consecutive note ${i}`)
    if (i === 1) firstNote = note
    savedIds.push(note.id)
    assert.equal(await page.locator(noteText).count(), i)
  }
  assert.equal(new Set(savedIds).size, 3)
  // Updating a selected note must edit that note, without replacing another one.
  const firstItem = page.locator('.cent-note-text').filter({ hasText: 'Consecutive note 1' })
  await firstItem.click()
  assert.equal(await editor.inputValue(), firstNote.body)
  assert.equal(await saveButton.count(), 0)
  if (await anchor.isVisible()) assert.equal(Number(await anchor.inputValue()), Math.round(firstNote.anchorY * 100))
  const edited = await save('Consecutive note 1 edited', editButton)
  assert.equal(edited.id, firstNote.id)
  assert.equal(edited.revision, firstNote.revision + 1)
  assert.equal(edited.anchorY, firstNote.anchorY)
  // A page click after selecting an existing note starts a different note.
  await firstItem.click()
  assert.equal(await editor.inputValue(), edited.body)
  const uploadedHtml = page.locator('.original-lesson-viewer iframe')
  const content = await uploadedHtml.isVisible()
    ? uploadedHtml.contentFrame().locator('p:visible,h1:visible,h2:visible').first()
    : page.locator('.pilot-content [data-block]:visible, .original-pdf-page[data-pdf-page="1"], .cent-page-content:not(.concealed) > canvas:visible, .cent-source-text > div').first()
  await content.click({ position: { x: 8, y: 8 } })
  assert.equal(await editor.inputValue(), '')
  assert.equal(await editButton.count(), 0)
  savedIds.push((await save('New note after editing')).id)
  assert.equal(new Set(savedIds).size, 4)
  // A failed request keeps its creation ID and draft even after a reload.
  let retryId
  await page.route('**/notes/*', async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    retryId = route.request().url().split('/').at(-1)
    return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Temporary notes check failure' }) })
  }, { times: 1 })
  await editor.fill('Note after retry')
  await saveButton.click()
  await page.getByText('Temporary notes check failure', { exact: true }).waitFor()
  assert.equal(await editor.inputValue(), 'Note after retry')
  const acceptReload = dialog => dialog.accept()
  page.once('dialog', acceptReload)
  await page.reload()
  page.off('dialog', acceptReload)
  await page.waitForFunction(() => document.getElementById('reading-note-body')?.value === 'Note after retry')
  savedIds.push((await save('Note after retry')).id)
  assert.equal(savedIds.at(-1), retryId)
  assert.equal(new Set(savedIds).size, 5)
  // Deleting the selected note must also leave the editor ready for a fresh note.
  await page.locator('.cent-note-text').filter({ hasText: 'Note after retry' }).click()
  page.once('dialog', dialog => dialog.accept())
  const deletion = page.waitForResponse(r => r.request().method() === 'DELETE' && r.url().includes('/notes/'))
  await page.locator('.cent-page-notes article').filter({ hasText: 'Note after retry' }).getByRole('button', { name: 'حذف یادداشت' }).click()
  assert.equal((await deletion).status(), 204)
  await page.locator('.cent-save-status').filter({ hasText: 'یادداشت حذف شد' }).waitFor()
  const afterDelete = await save('New note after deletion')
  assert.ok(!savedIds.includes(afterDelete.id))
  await page.reload()
  await page.locator(noteText).filter({ hasText: 'New note after deletion' }).waitFor()
  const texts = await page.locator(noteText).allTextContents()
  assert.deepEqual(texts.sort(), ['Consecutive note 1 edited', 'Consecutive note 2', 'Consecutive note 3', 'New note after editing', 'New note after deletion'].sort())
  const stored = await request(`/documents/${doc.id}`, learner.token)
  assert.equal(stored.notes.length, 5)
  assert.equal(new Set(stored.notes.map(n => n.id)).size, 5)
  assert.deepEqual(errors, [])
  if (process.env.ITATEST_TEST_CAPTURE !== '0') await page.screenshot({ path: artifact('consecutive-notes.png'), fullPage: true })
  writeFileSync(artifact('consecutive-notes-result.json'), JSON.stringify({ success: true, persistedNotes: 5, checked: ['three consecutive creations', 'edit then create', 'failed request retry', 'delete then create', 'reload persistence'], browserErrors: errors }, null, 2))
  console.log('Notes checks passed: consecutive notes, editing, retry, deletion and five distinct notes persisted after reload.')
} finally { await browser.close() }
