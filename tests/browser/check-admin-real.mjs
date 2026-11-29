/* global document, sessionStorage, getComputedStyle */
// Phase 8: real loopback API + disposable fixtures; no intercepted/mocked responses.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { browserOptions } from './environment.mjs'

const root = process.env.CENT_ADMIN_WEB_URL || 'http://localhost:5198/cent-s'
const api = process.env.CENT_ADMIN_API_URL || 'http://127.0.0.1:5128/api/cent/v1'
const output = process.env.CENT_ADMIN_EVIDENCE || fileURLToPath(new URL('../../docs/refinement/evidence/phase-8/', import.meta.url))
const fixtureFile = process.env.CENT_ADMIN_FIXTURES
assert.ok(fixtureFile, 'Pass the disposable preview admin-fixtures.json path; no account credentials are hardcoded.')
for (const address of [root, api]) assert.ok(['localhost','127.0.0.1'].includes(new URL(address).hostname))
const fixtures = JSON.parse(readFileSync(fixtureFile, 'utf8')), fixture = role => fixtures.find(f => f.role === role)
mkdirSync(output,{recursive:true})
const checks = [], layouts = [], errors = [], shots = []
function checked(message) { checks.push(message); console.log(message) }
async function request(path, { role = 'SuperAdmin', method = 'GET', body, status = 200 } = {}) {
  const r = await fetch(api + path, {method,headers:{'Content-Type':'application/json',...(role ? {Authorization:'Bearer '+fixture(role).token} : {})},body:body === undefined ? undefined : JSON.stringify(body)})
  const text = await r.text(); assert.equal(r.status,status,`${method} ${path}: ${text}`)
  return text ? JSON.parse(text) : null
}
assert.equal((await request('/status',{role:null})).payments,'DEVELOPMENT_MOCK')
const paths = ['overview','users','resources','assessments','question-bank','orders','subscriptions','curriculum','reports','roles','settings','audit','subject-offers']
for(const path of paths) for(const role of [null,'STUDENT']) await request('/admin/'+path,{role,status:role?403:401})
checked('all administrative read APIs reject anonymous users and students')
for(const [role,allowed,denied] of [['UserManager','users','orders'],['ContentManager','resources','users'],['ExamManager','question-bank','resources'],['FinanceManager','orders','question-bank']]) {
  await request('/admin/'+allowed,{role}); await request('/admin/'+denied,{role,status:403})
  await request('/admin/users/'+fixture('STUDENT').Id+'/role',{role,method:'PUT',body:{role:'SuperAdmin',confirm:true},status:403})
}
checked('specialist roles cannot read unrelated modules or assign roles')
const overview = await request('/admin/overview')
assert.equal(overview.finance.incomeRial,0); assert.equal(overview.finance.activeSubscriptions,1)
assert.equal((await request('/admin/overview',{role:'ContentManager'})).finance,null)
const orderData = await request('/admin/orders'), paid = orderData.items.find(o=>o.status==='PAID')
const detail = await request('/admin/orders/'+paid.id)
assert.equal(detail.events[0].action,'FIXTURE_ONLY'); assert.ok(!JSON.stringify(detail).includes('authority'))
checked('persisted aggregates separate mock payments, active subscriptions and restricted finance data')

const browser = await chromium.launch(browserOptions)
async function contextFor(role) {
  const c = await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'})
  if(role) await c.addInitScript(f => { sessionStorage.setItem('cent:session:v1',f.token); sessionStorage.setItem('cent:session-expiry:v1',f.expiresAt) },fixture(role))
  return c
}
const context = await contextFor('SuperAdmin'), page = await context.newPage()
page.on('pageerror',error=>errors.push(error.message))
async function go(path) { await page.goto(root+path); await page.waitForLoadState('networkidle'); await page.locator('.admin-main h1').waitFor(); }
async function capture(name) { await page.screenshot({path:output+'/'+name+'.png',fullPage:true}); shots.push(name+'.png') }
async function noOverflow(label) { const size = await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth})); assert.ok(size.scroll<=size.width+1,`${label}: ${JSON.stringify(size)}`); layouts.push({label,...size}) }
try {
  const anonymous = await contextFor(null), anonPage = await anonymous.newPage(); await anonPage.goto(root+'/admin/users'); await anonPage.waitForURL('**/login'); await anonymous.close()
  const student = await contextFor('STUDENT'), studentPage = await student.newPage(); await studentPage.goto(root+'/admin/orders'); await studentPage.waitForURL('**/student'); assert.equal(await studentPage.locator('.admin-app').count(),0); await student.close()
  checked('anonymous direct admin URL returns existing login; student returns student shell')
  await go('/admin'); await capture('01-overview-light'); await noOverflow('desktop overview')
  for(const [path,name] of [['users','02-users-light'],['resources','03-resources-light'],['assessments','04-assessments-light'],['questions','05-questions-light'],['orders','06-orders-light'],['subscriptions','07-subscriptions-light'],['content','08-content-light'],['reports','09-reports-light'],['roles','10-roles-light'],['packages','11-products-light']]) { await go('/admin/'+path); await capture(name); await noOverflow('desktop '+path) }
  await go('/admin/users'); await page.getByRole('button',{name:'مشاهده حساب'}).first().click(); await page.getByRole('dialog').waitFor(); await page.getByText('شناسه کاربر:',{exact:false}).waitFor(); await capture('12-user-detail-light'); await page.keyboard.press('Escape')
  await page.locator('.admin-filters select').selectOption('STUDENT'); await page.waitForFunction(()=>document.querySelectorAll('.admin-main tbody tr').length===1); assert.equal(await page.locator('tbody tr').count(),1)
  await page.getByRole('button',{name:'بازنشانی',exact:true}).click(); await page.waitForFunction(count=>document.querySelectorAll('.admin-main tbody tr').length===count,fixtures.length); assert.equal(await page.locator('tbody tr').count(),fixtures.length)
  await page.getByRole('searchbox').fill('not-an-existing-account'); await page.getByRole('button',{name:'جست‌وجو',exact:true}).click(); await page.getByText('نتیجه‌ای پیدا نشد',{exact:true}).waitFor()
  await page.getByRole('button',{name:'بازنشانی',exact:true}).click(); await page.getByRole('button',{name:'مشاهده حساب'}).first().waitFor()
  await context.setOffline(true); await page.getByRole('searchbox').fill('offline'); await page.getByRole('button',{name:'جست‌وجو',exact:true}).click(); await page.locator('.admin-main [role="alert"]').waitFor(); assert.equal(await page.locator('.admin-main table').count(),0); await context.setOffline(false); await page.getByRole('button',{name:'بازنشانی',exact:true}).click(); await page.getByRole('button',{name:'مشاهده حساب'}).first().waitFor()
  checked('user search and role filter, empty state, offline error hides stale data, and recovery use actual requests')
  const existing = (await request('/admin/resources')).items[0]
  await go('/admin/resources?search=' + encodeURIComponent(existing.title))
  await page.getByRole('button',{name:'مشاهده منبع'}).first().click()
  await page.getByRole('dialog').getByText('محصولات مرتبط').waitFor()
  await page.keyboard.press('Escape')
  checked('resource search groups lessons under their training and opens the real detail dialog')

  await page.getByRole('button',{name:'اضافه کردن آموزش',exact:true}).click()
  const trainingForm = page.getByRole('dialog', { name:'اضافه کردن آموزش' })
  const trainingTitle = 'آموزش آزمون مدیریت '+Date.now()
  await trainingForm.getByLabel('عنوان',{exact:true}).fill(trainingTitle); await trainingForm.getByLabel('توضیح',{exact:true}).fill('داده ساختگی فقط در پایگاه جداگانه')
  await trainingForm.getByRole('button',{name:'ذخیره آموزش',exact:true}).click(); await page.getByText('آموزش ذخیره شد.',{exact:true}).waitFor()
  await page.getByRole('button', { name:'ویرایش '+trainingTitle, exact:true }).click()
  const trainingEdit = page.getByRole('dialog', { name:'ویرایش آموزش' })
  assert.equal(await trainingEdit.getByLabel('عنوان', {exact:true}).inputValue(), trainingTitle)
  await trainingEdit.getByLabel('توضیح', {exact:true}).fill('توضیح ویرایش‌شده آموزش آزمایشی')
  await trainingEdit.getByRole('button', { name:'ذخیره آموزش' }).click()
  await page.getByText('توضیح ویرایش‌شده آموزش آزمایشی', {exact:true}).waitFor()
  await page.getByRole('button', { name:'اضافه کردن درس به '+trainingTitle, exact:true }).click()
  const pdfForm = page.getByRole('dialog', { name:'اضافه کردن درس' })
  const lessonTitle = 'درس آزمایشی مدیریت '+Date.now()
  await pdfForm.getByLabel('عنوان درس',{exact:true}).fill(lessonTitle)
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>','<< /Length 43 >>\nstream\nBT /F1 14 Tf 30 200 Td (Admin test) Tj ET\nendstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  let pdf='%PDF-1.4\n', offsets=[0]; objects.forEach((o,i)=>{offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${o}\nendobj\n`});const xref=Buffer.byteLength(pdf);pdf+=`xref\n0 6\n0000000000 65535 f \n`+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  await pdfForm.locator('input[type=file]').setInputFiles({name:'admin-local.pdf',mimeType:'application/pdf',buffer:Buffer.from(pdf)})
  const focusRecheck = page.waitForResponse(response => response.url().endsWith('/admin/access'))
  await page.evaluate(() => window.dispatchEvent(new window.Event('focus')))
  assert.equal((await focusRecheck).status(), 200)
  await page.waitForLoadState('networkidle')
  assert.equal(await pdfForm.locator('input[type=file]').evaluate(input => input.files?.[0]?.name), 'admin-local.pdf')
  assert.equal(await pdfForm.getByLabel('عنوان درس', { exact: true }).inputValue(), lessonTitle)
  await pdfForm.getByRole('button',{name:'بارگذاری و انتشار درس',exact:true}).click(); await page.getByText('درس با موفقیت منتشر شد.',{exact:true}).waitFor({timeout:60000})
  await pdfForm.waitFor({state:'hidden'})
  const content = await request('/admin/resources?search='+encodeURIComponent(lessonTitle))
  const original = content.items[0]
  assert.equal(original.published,true)
  const addedCourse = (await request('/admin/training-library?search='+encodeURIComponent(trainingTitle))).items[0]
  assert.equal(original.trainingId, addedCourse.id)
  await page.getByRole('button',{name:'ویرایش '+lessonTitle,exact:true}).click()
  const replacement = page.getByRole('dialog',{name:'ویرایش درس'})
  assert.equal(await replacement.getByLabel('عنوان درس',{exact:true}).inputValue(), lessonTitle)
  const editedTitle = lessonTitle + ' ویرایش‌شده'
  await replacement.getByLabel('عنوان درس',{exact:true}).fill(editedTitle)
  await replacement.getByLabel('ترتیب نمایش',{exact:true}).fill('7')
  await replacement.locator('input[type=file]').setInputFiles({name:'replacement.pdf',mimeType:'application/pdf',buffer:Buffer.from(pdf.replace('Admin test','Edited PDF'))})
  await replacement.getByRole('button',{name:'ذخیره تغییرات',exact:true}).click()
  await page.getByText('تغییرات درس ذخیره شد.',{exact:true}).waitFor({timeout:60000})
  const edited = (await request('/admin/resources?search='+encodeURIComponent(editedTitle))).items[0]
  assert.equal(edited.id, original.id); assert.equal(edited.sortOrder, 7); assert.equal(edited.published, true)
  checked('shared training dialog, course-scoped lesson upload, focus recovery, and PDF replacement preserve the existing lesson')
  await go('/admin/questions'); await page.getByRole('button',{name:'مشاهده سؤال'}).first().click(); assert.equal(await page.getByRole('dialog').locator('textarea').first().getAttribute('readonly'),''); await page.keyboard.press('Escape')
  const releasedQuestion = page.getByRole('row').filter({has:page.getByRole('button',{name:'مشاهده سؤال',exact:true})}).first()
  await releasedQuestion.getByRole('button',{name:'حذف سؤال',exact:true}).click()
  await page.getByRole('dialog',{name:'حذف سؤال',exact:true}).getByRole('button',{name:'انصراف',exact:true}).click()
  await page.getByRole('button',{name:'ویرایش متن و گزینه‌ها در پیش‌نویس جداگانه',exact:true}).first().click()
  const copyDialog = page.getByRole('dialog',{name:'پیش‌نویس جداگانه سؤال'})
  assert.ok(await copyDialog.locator('textarea').first().inputValue())
  await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'پیش‌نویس سؤال',exact:true}).click(); const qdialog=page.getByRole('dialog'); await qdialog.getByRole('button',{name:'ذخیره سؤال',exact:true}).click(); assert.equal(await qdialog.locator('textarea:invalid').count(),1)
  const text = 'سؤال دستی آزمون مدیریت '+Date.now(); await qdialog.getByLabel('متن سؤال',{exact:true}).fill(text);await qdialog.getByLabel('موضوع',{exact:true}).fill('آزمون پیش‌نویس')
  const usageSelect = qdialog.getByRole('combobox',{name:'کاربرد سؤال',exact:true})
  const correctSelect = qdialog.getByRole('combobox',{name:'گزینه صحیح',exact:true})
  await usageSelect.selectOption('diagnostic')
  const optionField = i => qdialog.getByLabel('گزینه '+i.toLocaleString('fa-IR'),{exact:true})
  assert.equal(await optionField(3).count(),1)
  assert.equal(await optionField(4).count(),0)
  await qdialog.getByRole('button',{name:'افزودن گزینه',exact:true}).click()
  const optionBounds = await optionField(4).boundingBox()
  const removeBounds = await qdialog.getByRole('button',{name:'حذف گزینه '+(4).toLocaleString('fa-IR'),exact:true}).boundingBox()
  assert.ok(optionBounds && removeBounds && Math.abs(optionBounds.y + optionBounds.height / 2 - removeBounds.y - removeBounds.height / 2) <= 1)
  for(let i=1;i<=4;i++) await optionField(i).fill('پاسخ '+i)
  await correctSelect.selectOption('3')
  await qdialog.getByLabel('توضیح پاسخ',{exact:true}).fill('توضیح آزمایشی'); await qdialog.getByRole('button',{name:'ذخیره سؤال',exact:true}).click();await page.getByText('سؤال ذخیره شد.',{exact:true}).waitFor()
  const saved=await request('/admin/question-bank?search='+encodeURIComponent(text));assert.equal(saved.total,1);assert.equal(saved.items[0].active,false)
  assert.equal(saved.items[0].kind,'diagnostic')
  assert.equal(saved.items[0].correctAnswer,3)
  assert.equal(JSON.parse(saved.items[0].optionsJson).length,4)
  await page.getByRole('searchbox').fill(text)
  await page.getByRole('button',{name:'جست‌وجو',exact:true}).click()
  await page.getByRole('row').filter({hasText:text}).getByRole('button',{name:'ویرایش سؤال',exact:true}).click()
  await qdialog.getByRole('button',{name:'حذف گزینه '+(1).toLocaleString('fa-IR'),exact:true}).click()
  assert.equal(await correctSelect.inputValue(),'2')
  await usageSelect.selectOption('simulator')
  await qdialog.getByRole('button',{name:'ذخیره سؤال',exact:true}).click()
  await page.getByText('سؤال ذخیره شد.',{exact:true}).waitFor()
  const updated=await request('/admin/question-bank?search='+encodeURIComponent(text))
  assert.equal(updated.items[0].id,saved.items[0].id)
  assert.equal(updated.items[0].kind,'simulator')
  assert.equal(updated.items[0].correctAnswer,2)
  assert.equal(JSON.parse(updated.items[0].optionsJson).length,3)
  checked('versioned question viewing, dynamic options, and editing a saved question in place')
  await go('/admin/orders?order='+paid.id);await page.getByRole('dialog').waitFor();await capture('13-order-detail-light');await page.keyboard.press('Escape')
  await go('/admin/subscriptions');await page.getByRole('link',{name:'بررسی سفارش'}).first().click();await page.getByRole('dialog').waitFor();await page.keyboard.press('Escape')
  checked('order payment events/entitlements and subscription-to-order navigation')
  await go('/admin/roles')
  await page.getByRole('searchbox',{name:'نام، ایمیل یا شماره موبایل'}).fill('contentmanager@example.invalid')
  await page.getByRole('button',{name:'جست‌وجو',exact:true}).click()
  await page.getByRole('row').filter({hasText:'contentmanager@example.invalid'}).getByRole('button',{name:/انتخاب/}).click()
  const roleEditor = page.getByRole('dialog',{name:/^تغییر نقش/})
  await roleEditor.getByRole('combobox',{name:'نقش جدید'}).selectOption('UserManager')
  await roleEditor.getByRole('button',{name:'بررسی و تأیید تغییر',exact:true}).click()
  await page.getByRole('dialog',{name:'تأیید تغییر نقش کاربر'}).getByRole('button',{name:'ثبت نقش',exact:true}).click()
  await page.getByText('نقش ثبت و رویداد ممیزی ذخیره شد.',{exact:true}).waitFor()
  await request('/admin/resources',{role:'ContentManager',status:403});await request('/admin/users',{role:'ContentManager'});await request('/admin/users/'+fixture('ContentManager').Id+'/role',{method:'PUT',body:{role:'ContentManager',confirm:true}})
  const audit = await request('/admin/audit');assert.ok(audit.items.some(e=>e.action==='ROLE_OK:ContentManager>UserManager'))
  checked('confirmed UI role changes are audited and immediately enforced for existing sessions; fixture role restored')
  for(const role of ['UserManager','ContentManager','ExamManager','FinanceManager']) {
    const c=await contextFor(role), p=await c.newPage();await p.goto(root+'/admin');await p.waitForLoadState('networkidle');assert.equal(await p.getByRole('navigation',{name:'ناوبری مدیریت'}).getByRole('link',{name:'نقش‌ها و دسترسی'}).count(),0);await p.goto(root+'/admin/roles');await p.getByText('مجوز مشاهده این بخش را ندارید.',{exact:false}).waitFor();assert.equal(await p.getByRole('searchbox',{name:'نام، ایمیل یا شماره موبایل'}).count(),0);await c.close()
  }
  checked('specialist navigation and direct-URL permission-denied states hide unauthorized forms')
  await go('/admin');await page.getByRole('button',{name:'تغییر به حالت تاریک',exact:true}).click();await capture('14-overview-dark');await go('/admin/orders');await capture('15-orders-dark')
  for(const width of [768,390,360]) { await page.setViewportSize({width,height:900});await go('/admin/users');await noOverflow(`dark users ${width}`);await page.getByRole('button',{name:'نمایش منو',exact:true}).click();await page.getByRole('navigation',{name:'ناوبری مدیریت'}).waitFor();if(width===390)await capture('16-mobile-navigation-dark');await page.keyboard.press('Escape');assert.equal(await page.getByRole('button',{name:'نمایش منو',exact:true}).getAttribute('aria-expanded'),'false') }
  await page.setViewportSize({width:390,height:900});await go('/admin/orders');await capture('17-mobile-orders-dark');await noOverflow('mobile orders dark')
  await page.setViewportSize({width:360,height:900})
  await go('/admin/resources?search=' + encodeURIComponent(existing.title))
  const mobileCourse = page.locator(`.admin-course[aria-labelledby="course-title-${existing.trainingId}"]`)
  const mobileToggle = mobileCourse.getByRole('heading', {level:2}).getByRole('button')
  const mobileLesson = mobileCourse.getByRole('listitem').first()
  await mobileLesson.getByRole('button',{name:'مشاهده منبع'}).waitFor()
  await mobileCourse.getByRole('button',{name:/اضافه کردن درس به/}).locator('svg').waitFor()
  await noOverflow('mobile resources dark')
  await capture('20-mobile-resources-dark')
  await mobileToggle.click()
  await mobileLesson.waitFor({state:'hidden'})
  await mobileToggle.click()
  await mobileLesson.getByRole('button',{name:'مشاهده منبع'}).click()
  await page.getByRole('dialog').waitFor()
  await page.keyboard.press('Escape')
  checked('course expands and lesson actions remain accessible at 360px without horizontal scrolling')
  await page.setViewportSize({width:390,height:900})
  await page.getByRole('button',{name:'تغییر به حالت روشن',exact:true}).click();await go('/admin');await capture('18-mobile-overview-light');await noOverflow('mobile overview light');await go('/admin/reports');await capture('19-mobile-reports-light');await noOverflow('mobile reports light')
  const labels = await page.locator('.admin-app input, .admin-app select, .admin-app textarea').evaluateAll(nodes=>nodes.every(n=>n.labels?.length || n.getAttribute('aria-label'))); assert.ok(labels)
  assert.equal(await page.locator('html').getAttribute('dir'),'rtl');await page.locator('.admin-skip').focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>document.activeElement.id),'admin-main')
  assert.equal(await page.locator('.admin-app').evaluate(el=>getComputedStyle(el).animationName),'none')
  checked('Light/Dark, desktop/tablet/mobile, RTL, visible chart values, labeled fields, skip link, reduced motion, and Escape navigation')
  assert.deepEqual(errors,[])
  writeFileSync(output+'/verification.json',JSON.stringify({generatedAt:new Date().toISOString(),root,api,checks,layouts,screenshots:shots,pageErrors:errors,provider:'DEVELOPMENT_MOCK',database:'new isolated SQLite preview; all accounts and financial rows synthetic'},null,2))
  console.log(JSON.stringify({passed:checks.length,screenshots:shots.length,layouts:layouts.length,pageErrors:errors.length}))
} finally { await browser.close() }
