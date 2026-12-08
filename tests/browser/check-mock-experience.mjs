/* global window, document, sessionStorage, Event */
// Browser contract fixtures only. All API calls are intercepted; no database or
// running backend is contacted. Engine transitions are verified in Cent.Exam.Tests.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
import process from 'node:process'

const root = process.env.CENT_MOCK_WEB_URL || 'http://127.0.0.1:5184/cent-s'
assert.ok(['127.0.0.1','localhost'].includes(new URL(root).hostname))
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1280, height: 950 } })
await context.addInitScript(() => sessionStorage.setItem('cent:session:v1', 'isolated-browser-fixture'))
const checks=[], errors=[]
const id='00000000-0000-0000-0000-000000000001'
const subjects=['reading','math','logic','biology','chemistry','physics']
const quotas=[10,15,15,10,10,5], seconds=[1800,1800,1800,1200,1200,600]
let active=0, revision=1, ended=false, loseAnswer=true, loseStart=true, hasAttempt=false
let resumeRequests=0, loginRequests=0
const opened=Date.now()
let serverOffset=0, expireFinalOnDeadline=false, mathDeadline=null, allDeadlines=null
const answers=new Map(), receipts=new Map(), commands=[], starts=[]
function state() {
  const now=Date.now()+serverOffset
  while (allDeadlines && !ended && now>=allDeadlines[active]) {
    revision++
    if (active===subjects.length-1) ended=true
    else active++
  }
  if (mathDeadline && active===1 && now>=mathDeadline) {active=2;revision++}
  if (expireFinalOnDeadline && active===5 && now>=opened+seconds[5]*1000) ended=true
  const sections=subjects.map((subjectId,i)=>({sectionId:'section-'+i, sectionKey:subjectId,order:i+1,subjectId,questionCount:quotas[i],durationSeconds:seconds[i],state:ended||i<active?'CLOSED_EARLY':i===active?'ACTIVE':'PENDING',deadline:new Date(allDeadlines?.[i] ?? (mathDeadline && i===1?mathDeadline:mathDeadline && i===2?mathDeadline+seconds[i]*1000:opened+seconds[i]*1000)).toISOString()}))
  return {attemptId:id,examVersionId:'fixture-current',configurationRevision:'fixture-r1',revision,status:ended?'EXPIRED':'ACTIVE',serverNow:new Date(now).toISOString(),activeSectionId:ended?null:'section-'+active,activeSection:ended?null:sections[active],sections,...(ended?{effectiveEndedAt:new Date(now).toISOString()}: {})}
}
const options=['Alpha','Beta','Gamma','Delta','Epsilon'].map((text,i)=>({id:String.fromCharCode(97+i),text}))
function content() {
  const current=state()
  return {attemptId:id,revision:current.revision,serverNow:current.serverNow,sectionId:current.activeSectionId,activeSection:ended?null:current,passages:active===0?[{passageSnapshotId:'passage',text:'Original Reading context.'+'\n\nEvidence comes before conclusions.'.repeat(35)}]:[],questions:ended?[]:Array.from({length:quotas[active]},(_,i)=>({questionId:`${subjects[active]}-${i}`,position:i+1,stem:`${subjects[active]} question ${i+1}`,options,passageSnapshotId:active===0?'passage':null,selectedOptionId:answers.get(`${subjects[active]}-${i}`)??null}))}
}
const counts={questionCount:65,correctCount:1,incorrectCount:0,unansweredCount:64,answeredCount:1,rawScore:'1.00',maximumRawScore:'65.00',accuracy:{displayPercent:'100.00'},completionRate:{displayPercent:'1.54'}}
const practice={id:'practice-fixture',kind:'practice',expiresAt:new Date(Date.now()+3600000).toISOString(),contentContract:'passage-v1',passages:[{id:'p',text:'Original Practice passage.'}],questions:[0,1].map(i=>({id:'pq'+i,subject:'reading',topic:'Evidence',text:'Practice question '+i,options:['One','Two','Three','Four','Five'],difficulty:'medium',passageId:'p'}))}
const curriculum={syllabusRevisionId:'fixture-syllabus',courses:subjects.map(code=>({code,title:code,trainingId:code})),chapters:[],documents:[],topics:[{id:'topic',chapterId:'chapter',courseCode:'reading',title:'Evidence',questionCount:2,contentContract:'passage-v1'}]}
let practiceAnswers={}
const outcome=()=>({result:{attemptId:practice.id,createdAt:new Date().toISOString(),total:2,correct:1,incorrect:0,unanswered:1,percentage:50,bySubject:{reading:{total:2,correct:1,incorrect:0,unanswered:1,percentage:50}},byTopic:{},answers:practiceAnswers},analysis:{status:'COMPLETED',priorityTopics:[],suggestedNextStep:'',personalizedExplanation:''},passages:practice.passages,review:practice.questions.map(q=>({...q,correctAnswer:0,explanation:'English Practice explanation based on the passage.'}))})
await context.route('**/api/cent/v1/**',async route=>{
  const req=route.request(), path=new URL(req.url()).pathname.replace('/api/cent/v1','')
  const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)})
  if(path==='/auth/password/login') {loginRequests++;return json({token:'isolated-browser-fixture',user:{id:'owner',name:'دانشجوی آزمایشی',role:'STUDENT',email:'fixture@example.invalid'}})}
  if(path==='/auth/logout')return json({})
  if(path==='/me')return json({id:'owner',name:'دانشجوی آزمایشی',role:'STUDENT',email:'fixture@example.invalid'})
  if(path==='/me/library')return json({trainings:[],documents:[],notes:[],progress:[],entitlements:[],hasSubscription:true,readableTrainingIds:[]})
  if(path==='/me/orders')return json([])
  if(path==='/courses')return json({courses:curriculum.courses})
  if(path==='/curriculum')return json(curriculum)
  if(path==='/me/mastery')return json({courses:[]})
  if(path==='/documents/doc-fixture')return json({document:{id:'doc-fixture',trainingId:'reading',sourceId:'source',title:'درس آزمایشی',pageCount:1,sortOrder:1},sections:[{title:'درس آزمایشی',startPage:1}],notes:[],progress:null,watermark:'fixture'})
  if(path==='/documents/doc-fixture/source-sections')return json([{id:'section',topicId:'topic',heading:'درس آزمایشی',sortOrder:1,text:'آموزش فارسی برای بررسی بازگشت به مطالعه.'}])
  if(path==='/documents/doc-fixture/progress')return json({documentId:'doc-fixture',lastPage:1,furthestPage:1,updatedAt:new Date().toISOString()})
  if(path==='/attempts/' && req.method()==='POST')return json(practice)
  if(path==='/attempts/')return json([])
  if(path==='/attempts/practice-fixture/submit'){practiceAnswers=req.postDataJSON().answers;return json(outcome())}
  if(path==='/attempts/practice-fixture')return json(outcome())
  if(path==='/assessment/exam-versions')return json({versions:[{examVersionId:'fixture-current',label:'آزمون آزمایشی',totalQuestions:65,totalDurationSeconds:8400,availableForNewStarts:true}]})
  if(path.endsWith('/configuration'))return json({examVersionId:'fixture-current',label:'آزمون آزمایشی',configurationRevision:'fixture-r1',totalQuestions:65,totalDurationSeconds:8400,availableForNewStarts:true,sections:subjects.map((subjectId,i)=>({sectionKey:subjectId,order:i+1,subjectId,questionCount:quotas[i],durationSeconds:seconds[i]})),scoring:{correct:'1.00',incorrect:'-0.25',unanswered:'0.00'}})
  if(path==='/assessment/mock-attempts/resume') {resumeRequests++;return json({attemptId:hasAttempt && !ended ? id : null})}
  if(path==='/assessment/mock-attempts/' && req.method()==='POST') {starts.push(req.postDataJSON());if(loseStart){loseStart=false;return route.abort('failed')}hasAttempt=true;return json(state())}
  if(path==='/assessment/mock-attempts/')return json({items:[state()],nextCursor:null})
  if(!path.startsWith('/assessment/mock-attempts/'+id))return json({message:'Not found'},404)
  if(path.endsWith('/active-section'))return json(content())
  if(path.endsWith('/result'))return ended?json({...counts,...state(),sections:subjects.map((subjectId,i)=>({sectionId:'section-'+i,subjectId,counts:{...counts,questionCount:quotas[i]}}))}):json({message:'Not final'},409)
  if(path.endsWith('/review'))return ended?json({passages:[{passageRevisionId:'passage',text:'Original Reading context.'}],questions:[{questionId:'reading-0',position:1,sectionSubjectId:'reading',stem:'reading question 1',options,passageRevisionId:'passage',selectedOptionId:'b',correctOptionId:'b',explanation:'English terminal explanation.'}]}):json({message:'Not final'},409)
  if(['PUT','POST'].includes(req.method())) {
    const input=req.postDataJSON();commands.push(input)
    if(receipts.has(input.commandId))return json(receipts.get(input.commandId))
    revision++
    if(path.endsWith('/answers'))answers.set(input.questionId,input.selectedOptionId)
    else if(path.endsWith('/advance')){assert.equal(input.confirmForfeitRemainingTime,true);active++}
    else if(path.endsWith('/complete'))ended=true
    const response={receipt:{commandId:input.commandId,accepted:true,appliedRevision:revision},currentState:state()};receipts.set(input.commandId,response)
    if(path.endsWith('/answers')&&loseAnswer){loseAnswer=false;return route.abort('failed')}
    return json(response)
  }
  return json(state())
})
let page=await context.newPage()
page.on('pageerror',e=>errors.push(e.message))
try {
  await page.goto(root+'/student/mock-exams')
  await page.getByRole('link',{name:'شروع آزمون',exact:true}).click()
  await page.getByRole('heading',{name:'Before the test',exact:true}).waitFor()
  assert.equal(await page.getByRole('timer').count(),0)
  assert.equal(await page.getByRole('navigation',{name:'ناوبری یادگیری'}).count(),0)
  const waiting=page.getByRole('button',{name:/Waiting time/})
  assert.equal(await waiting.isDisabled(),true)
  await page.getByRole('button',{name:'IT',exact:true}).click()
  await page.getByRole('heading',{name:'Prima del test',exact:true}).waitFor()
  await page.getByRole('button',{name:'EN',exact:true}).click()
  await page.getByRole('button',{name:'Launch Demo',exact:true}).click()
  await page.getByRole('button',{name:'5',exact:true}).click()
  assert.equal(starts.length,0)
  await page.getByRole('dialog').getByRole('button',{name:'Exit',exact:true}).click()
  await page.getByRole('button',{name:'Start the test',exact:true}).click()
  const attention=page.getByRole('dialog',{name:'Attention'})
  const start=attention.getByRole('button',{name:'Confirm',exact:true})
  assert.equal(await start.isDisabled(),true)
  await attention.getByRole('checkbox').check()
  await start.click()
  await attention.getByRole('alert').waitFor()
  await start.click();await page.waitForURL('**/student/mock-exams/'+id)
  assert.deepEqual(starts[0],starts[1]);checks.push('Isolated bilingual waiting room, demo, required consent, and stable start retry')
  await page.getByRole('heading',{name:'reading question 1',exact:true}).waitFor()
  assert.equal(await page.getByText('Original Reading context.',{exact:true}).count(),1)
  assert.equal(await page.getByText('English terminal explanation.').count(),0)
  const toolbar=page.locator('.exam-question-toolbar')
  const box=await toolbar.boundingBox()
  await page.getByText('Scroll to view full content',{exact:true}).waitFor()
  await page.locator('.exam-question-scroll').evaluate(el=>{el.scrollTop=el.scrollHeight})
  await page.getByText('Scroll to view full content',{exact:true}).waitFor({state:'hidden'})
  assert.equal((await toolbar.boundingBox()).y,box.y)
  await page.locator('.options-list button').nth(1).click()
  await page.getByRole('button',{name:'Retry saving',exact:true}).waitFor()
  assert.equal(await page.locator('.options-list button').first().isDisabled(),true)
  const secondsLeft=async ()=>(await page.getByRole('timer').locator('strong').innerText()).split(':').reduce((n,value)=>n*60+Number(value),0)
  const before=await secondsLeft()
  await page.close()
  serverOffset=70000
  page=await context.newPage();page.on('pageerror',e=>errors.push(e.message))
  await page.goto(root+'/student')
  await page.locator('.student-current-page').waitFor()
  assert.equal(new URL(page.url()).pathname,new URL(root).pathname+'/student')
  await page.reload()
  await page.locator('.student-current-page').waitFor()
  assert.equal(new URL(page.url()).pathname,new URL(root).pathname+'/student')
  assert.equal(resumeRequests,0,'Restoring a session must not auto-resume an exam')
  await page.goto(root+'/student/mock-exams')
  await page.getByRole('link',{name:'ادامه آزمون',exact:true}).click()
  await page.getByRole('button',{name:'Retry saving',exact:true}).click()
  await page.getByText('پاسخ در سرور ذخیره شد.',{exact:true}).waitFor()
  assert.deepEqual(commands[0],commands[1])
  await page.locator('.options-list button[aria-pressed=true]').waitFor()
  assert.ok(await secondsLeft() < before - 60)
  checks.push('Reopening and reload stay on dashboard; explicit resume preserves elapsed server time and exact pending answer retry')
  await page.getByRole('button',{name:'Next question',exact:true}).click()
  await page.getByRole('heading',{name:'reading question 2',exact:true}).waitFor()
  await page.reload()
  await page.getByRole('heading',{name:'reading question 2',exact:true}).waitFor()
  await page.getByRole('button',{name:'Exit',exact:true}).click()
  await page.getByRole('dialog',{name:'Leave the workspace?'}).getByRole('button',{name:'Exit',exact:true}).click()
  await page.getByRole('heading',{name:'انتخاب آزمون',exact:true}).waitFor()
  await page.locator('.logout-button').click()
  await page.waitForURL('**/login')
  await page.locator('input[name=phone]').fill('09123456789')
  await page.locator('input[name=password]').fill('fixture-password')
  await page.locator('form button[type=submit]').click()
  // Sign-out can retain the protected listing as the login return destination.
  // Neither that destination nor the default dashboard may open the workspace.
  await page.waitForURL(url=>['/student','/student/mock-exams'].some(path=>url.pathname===new URL(root).pathname+path))
  await page.locator('.student-current-page').waitFor()
  assert.equal(loginRequests,1)
  assert.equal(resumeRequests,0,'Signing in after Exit must not auto-resume an exam')
  assert.equal(commands.length,2,'Exit and login must not mutate the active attempt')
  await page.goto(root+'/student/mock-exams')
  await page.getByRole('link',{name:'ادامه آزمون',exact:true}).click()
  await page.getByRole('heading',{name:'reading question 2',exact:true}).waitFor()
  checks.push('Exit, logout and login stay outside the workspace; Continue exam still restores the same question')
  await page.getByRole('button',{name:'End section',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click()
  assert.equal(active,0)
  await page.setViewportSize({width:390,height:900})
  await page.getByRole('button',{name:'End section',exact:true}).click()
  const dialog=page.getByRole('dialog');await dialog.waitFor()
  assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)),'Confirmation owns keyboard focus')
  await page.keyboard.press('Tab')
  assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)),'Native dialog traps keyboard focus')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Mobile confirmation fits viewport')
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.equal(active,0)
  await page.setViewportSize({width:1280,height:950})
  await context.setOffline(true)
  await page.getByText('You are offline.',{exact:false}).waitFor()
  assert.equal(await page.locator('.options-list button').first().isDisabled(),true)
  await context.setOffline(false)
  const confirm = async title => {
    await page.getByRole('button',{name:title,exact:true}).click()
    const modal=page.getByRole('dialog')
    const confirmButton=modal.getByRole('button',{name:'Confirm',exact:true})
    assert.equal(await confirmButton.isDisabled(),true)
    for (const checkbox of await modal.getByRole('checkbox').all()) await checkbox.check()
    await confirmButton.click()
  }
  mathDeadline=Date.now()+serverOffset+120000
  await confirm('End section')
  await page.getByRole('heading',{name:'math question 1',exact:true}).waitFor()
  assert.equal(await page.locator('.exam-section-list > li[data-state=closed]').count(),1)
  checks.push('Question location survives reload, irreversible section confirmation, mobile focus and offline protection')
  loseAnswer=true
  await page.locator('.options-list button').first().click()
  await page.getByRole('button',{name:'Retry saving',exact:true}).waitFor()
  const beforeDeadlineCommands=commands.length
  await page.clock.install()
  serverOffset+=121000
  await page.clock.fastForward(121000)
  await page.getByRole('heading',{name:'logic question 1',exact:true}).waitFor()
  await page.getByRole('button',{name:'Retry saving',exact:true}).waitFor({state:'hidden'})
  await page.waitForFunction(()=>document.querySelector('.options-list button')?.disabled===false)
  assert.equal(commands.length,beforeDeadlineCommands,'Section timeout needs no client advance or retry')
  assert.equal(await page.locator('.exam-section-list > li[data-state=closed]').count(),2)
  checks.push('Section deadline automatically opens and unlocks the following section')
  active=3;revision++
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await page.getByRole('heading',{name:'biology question 1',exact:true}).waitFor()
  assert.equal(await page.locator('.exam-section-list > li[data-state=closed]').count(),3)
  for(const width of [390,768,1280]) {
    await page.setViewportSize({width,height:900})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'No horizontal page overflow at '+width)
  }
  checks.push('The server selects the active section and completed sections stay above it')
  active=5;revision++
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await page.getByRole('heading',{name:'physics question 1',exact:true}).waitFor()
  assert.equal(await page.locator('.exam-question-grid button').count(),5)
  await confirm('Submit')
  await page.waitForURL('**/result')
  await page.getByRole('heading',{name:'Test results',exact:true}).waitFor()
  await page.locator('tbody tr').first().waitFor()
  assert.equal(await page.locator('tbody tr').count(),6)
  assert.equal(await page.locator('tfoot tr').count(),1)
  assert.equal(await page.locator('.exam-question-grid').count(),0)
  await page.getByRole('button',{name:'Next',exact:true}).click()
  await page.locator('.assessment-review summary').click()
  await page.getByText('English terminal explanation.',{exact:true}).waitFor()
  await page.getByRole('link',{name:'Exit',exact:true}).click()
  const viewResult=page.getByRole('link',{name:'مشاهده نتیجه',exact:true})
  await viewResult.waitFor()
  await viewResult.click()
  await page.getByRole('heading',{name:'Test results',exact:true}).waitFor()
  await page.clock.fastForward(301000)
  await page.waitForURL('**/student/mock-exams')
  await page.clock.resume()
  checks.push('Five-question Physics rail, final submit, raw score table, answer review and manual or timed exit')
  ended=false; active=5; revision++; serverOffset=0; expireFinalOnDeadline=true; loseAnswer=true
  await page.goto(root+'/student/mock-exams/'+id)
  await page.getByRole('heading',{name:'physics question 1',exact:true}).waitFor()
  await page.locator('.options-list button').first().click()
  await page.getByRole('button',{name:'Retry saving',exact:true}).waitFor()
  const commandCount=commands.length
  serverOffset=601000
  await page.clock.fastForward(601000)
  await page.waitForURL('**/result')
  await page.getByText('Time expired. Your test ended automatically.',{exact:true}).waitFor()
  assert.equal(commands.length,commandCount,'Deadline completion needs no client submit or retry')
  checks.push('Final deadline opens results automatically even after an answer acknowledgment was lost')
  const runStart=Date.now()
  allDeadlines=subjects.map((_,index)=>runStart+(index+1)*120000)
  ended=false; active=0; revision++; serverOffset=0; expireFinalOnDeadline=false
  answers.clear()
  await page.evaluate(attemptId=>window.localStorage.removeItem('cent:mock-position:owner:'+attemptId),id)
  await page.goto(root+'/student/mock-exams/'+id)
  for (const [index,subject] of subjects.entries()) {
    await page.getByRole('heading',{name:subject+' question 1',exact:true}).waitFor()
    assert.equal(await page.locator('.exam-section-list > li[data-state=closed]').count(),index)
    assert.equal(await page.locator('.exam-question-grid button').count(),quotas[index])
    serverOffset=(index+1)*120000
    await page.clock.fastForward(120000)
  }
  await page.waitForURL('**/result')
  assert.equal(commands.length,commandCount,'Every deadline advanced without a client command')
  checks.push('All six section deadlines advance in order, from Reading through Physics and final results')
  await page.goto(root+'/student/practice?course=reading&topic=topic')
  await page.getByRole('button',{name:'شروع آزمون',exact:true}).click()
  await page.getByText('Original Practice passage.',{exact:true}).waitFor()
  await page.locator('.options-list button').first().click()
  await page.getByRole('button',{name:'بعدی',exact:true}).click()
  await page.getByRole('button',{name:'ثبت و دیدن نتیجه',exact:true}).click()
  await page.waitForURL('**/student/results/practice-fixture')
  await page.locator('.assessment-review summary').first().click()
  await page.getByText('English Practice explanation based on the passage.',{exact:true}).first().waitFor()
  assert.ok(await page.getByText('Original Practice passage.',{exact:true}).count())
  checks.push('Passage-aware topic Practice submission, saved result and English feedback review')
  await page.goto(root+'/student/study/doc-fixture')
  await page.getByText('آموزش فارسی برای بررسی بازگشت به مطالعه.',{exact:true}).waitFor()
  await page.getByRole('textbox',{name:'متن یادداشت',exact:true}).fill('پیش‌نویس آزمایشی محفوظ')
  page.on('dialog',dialog=>void dialog.accept())
  await page.reload()
  await page.getByText('آموزش فارسی برای بررسی بازگشت به مطالعه.',{exact:true}).waitFor()
  assert.equal(await page.getByRole('textbox',{name:'متن یادداشت',exact:true}).inputValue(),'پیش‌نویس آزمایشی محفوظ')
  checks.push('Existing Persian source reader and local note draft survive refresh')
  assert.deepEqual(errors,[])
  writeFileSync(new URL('./artifacts/mock-experience.json',import.meta.url),JSON.stringify({checks,errors,apiMode:'intercepted fixtures only; no backend/database',completedAt:new Date().toISOString()},null,2))
  process.stdout.write(JSON.stringify({passed:checks.length,checks},null,2)+'\n')
} finally { await browser.close() }
