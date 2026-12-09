import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, BookOpen, CircleCheck, LockKeyhole, MessageSquare, Search } from 'lucide-react'
import { cent, dateFa } from '../services/cent'
import { LoadState, useRemote } from '../components/CentUI'
import { Badge, EmptyState, Skeleton } from '../components/UI'
import { ReadingHero, ReadingPosition } from '../components/ReadingUI'
import { useCommerceAccess } from '../services/useCommerceAccess'
import { CourseIcon } from '../components/CourseIcon'
import { hasCoursePurchase, ownsTraining } from '../services/commerce'

export function LibraryPage() {
  const access = useCommerceAccess()
  const remote = { ...access, data: access.library }
  const curriculum = useRemote(cent.curriculum)
  const library = remote.data
  const readableTrainingIds = new Set(library?.readableTrainingIds)
  const visibleTrainings = library?.trainings.filter(training => readableTrainingIds.has(training.id)) ?? []
  const readableDocumentIds = library?.readableDocumentIds && new Set(library.readableDocumentIds)
  const canReadDocument = (doc: { id: string; trainingId: string }) =>
    readableTrainingIds.has(doc.trainingId) && (!readableDocumentIds || readableDocumentIds.has(doc.id))
  const readableDocuments = library?.documents.filter(canReadDocument)
  const latest = library?.progress.filter(progress => readableDocuments?.some(doc => doc.id === progress.documentId))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  const latestDocument = readableDocuments?.find(doc => doc.id === latest?.documentId)
  return <div className="reading-library"><ReadingHero title="کتابخانه من" description="از همان‌جایی که مانده بودی، ادامه بده"><Link className="button button-secondary" to="/package">دیدن آموزش‌ها</Link>{library && !remote.busy && !remote.error && <Link className="button button-secondary" to="/student/profile">مدیریت دسترسی</Link>}</ReadingHero>
    {remote.busy ? <Skeleton label="در حال دریافت منابع کتابخانه…" lines={4}/> : <LoadState {...remote} retry={remote.reload}/>}
    {library && !remote.busy && !remote.error && <>
      {latest && latestDocument && <section className="reading-resume">
        <CourseIcon code={curriculum.data?.courses.find(course => course.trainingId === latestDocument.trainingId)?.code}/>
        <div><h2 dir="auto">{latestDocument.title}</h2><p>آخرین مطالعه · صفحه {latest.lastPage} از {latestDocument.pageCount}</p></div>
        <Link className="button button-primary" to={`/student/study/${latestDocument.id}`}>ادامه مطالعه<ArrowLeft size={17} aria-hidden="true"/></Link>
      </section>}
      {visibleTrainings.length === 0 ? <EmptyState title={library.trainings.length ? 'آموزش فعالی در کتابخانه‌ات نیست' : 'کتابخانه‌ات از اولین آموزش شروع می‌شه'} description="برای شروع مطالعه، آموزش انتخاب کن یا دسترسی قبلی‌ات را تمدید کن." action={<Link className="button button-primary" to="/package">انتخاب آموزش</Link>}/> : <><div className="reading-collections">{visibleTrainings.map(training => {
        const docs = library.documents.filter(d => d.trainingId === training.id)
        const permanent = ownsTraining(library, training.id)
        const course = curriculum.data?.courses.find(course => course.trainingId === training.id)
        const purchased = hasCoursePurchase(library, course?.code, training.id)
        const fromSubscription = !!curriculum.data && !purchased && library.hasSubscription && training.includedInSubscription
        return <section className="reading-collection" key={training.id} aria-labelledby={`collection-${training.id}`}>
          <header>
            <div><h2 id={`collection-${training.id}`} dir="auto">{training.title}</h2><p dir="auto">{training.description}</p></div>
            <Badge tone="success"><CircleCheck size={17} aria-hidden="true"/>{permanent ? 'خرید قبلی' : fromSubscription ? 'دسترسی از اشتراک' : 'دسترسی فعال'}</Badge>
          </header>
          <div className={`reading-resource-grid${docs.length === 2 ? ' reading-resource-grid-pair' : ''}`}>
            {docs.map(doc => {
              const progress = library.progress.find(p => p.documentId === doc.id)
              const count = library.notes.find(n => n.documentId === doc.id)?.count || 0
              return <article className="reading-resource card" key={doc.id}>
                <CourseIcon code={course?.code}/>
                <div className="reading-resource-body">
                  <h3 dir="auto">{doc.title}</h3>
                  <div className="reading-resource-meta">
                    <span><BookOpen size={17} aria-hidden="true"/>{doc.pageCount} صفحه</span>
                    <span><MessageSquare size={17} aria-hidden="true"/>{count} یادداشت</span>
                  </div>
                </div>
                <footer className="reading-resource-footer">
                  <ReadingPosition progress={progress} pageCount={doc.pageCount}/>
                  {canReadDocument(doc)
                    ? <Link className="button button-success" to={`/student/study/${doc.id}`}>{progress ? 'ادامه مطالعه' : 'شروع مطالعه'}<span className="sr-only">: {doc.title}</span></Link>
                    : <span className="reading-locked"><LockKeyhole size={18} aria-hidden="true"/>این منبع در انتظار بازبینی نهایی است</span>}
                </footer>
              </article>
            })}
          </div>{docs.length === 0 && <p className="reading-caption">منابع این آموزش هنوز منتشر نشده‌اند.</p>}</section>
      })}</div></>}
    </>}
  </div>
}

export function NotesPage() {
  const remote = useRemote(cent.notes)
  const curriculum = useRemote(cent.curriculum)
  const [search, setSearch] = useState('')
  // Preserve the existing case-sensitive body/title search and server ordering.
  const notes = remote.data?.filter(n => `${n.body} ${n.documentTitle}`.includes(search)) || []
  return <div className="reading-notes"><ReadingHero notes title="یادداشت‌های من" description="نکته‌هایی که کنار صفحه‌ها نوشتی، برای مرور اینجان."/>
    <div className="reading-notes-tools"><label><Search size={19} aria-hidden="true"/><span className="sr-only">جست‌وجو در یادداشت‌ها</span><input type="search" aria-label="جست‌وجو در یادداشت‌ها" placeholder="در متن یا نام منبع جست‌وجو کن…" value={search} onChange={e => setSearch(e.target.value)}/></label>{remote.data && !remote.busy && !remote.error && <span role="status">{notes.length} یادداشت</span>}</div>
    {remote.busy ? <Skeleton label="در حال دریافت یادداشت‌ها…" lines={4}/> : <LoadState {...remote} retry={remote.reload}/>}
    {!remote.busy && !remote.error && (notes.length === 0 ? <EmptyState kind={search ? 'search' : 'empty'} title={search ? 'یادداشتی با این عبارت پیدا نشد' : 'نکته‌هات رو کنار صفحه بنویس'} description={search ? 'عبارت جست‌وجو رو تغییر بده یا پاکش کن.' : 'در فضای مطالعه، روی بخش موردنظرت بزن و یادداشتت رو ثبت کن. از همین‌جا می‌تونی دوباره به صفحه‌اش برگردی.'} action={search ? <button className="button button-secondary" onClick={() => setSearch('')}>پاک کردن جست‌وجو</button> : <Link className="button button-primary" to="/student/content">رفتن به کتابخانه</Link>}/> : <div className="reading-note-list">{notes.map(note => {
      const resource = curriculum.data?.documents.find(document => document.id === note.documentId)
      const subject = resource && curriculum.data?.courses.find(course => course.trainingId === resource.trainingId)?.title
      return <article className="reading-saved-note" key={note.id}><header><div><span dir="auto">{note.documentTitle}</span>{subject && <small dir="auto">{subject}</small>}</div><Badge>صفحه {note.page}</Badge></header><p dir="auto">{note.body}</p><footer><time dateTime={note.updatedAt}>{dateFa(note.updatedAt)}</time><Link className="button button-secondary" to={`/student/study/${note.documentId}?page=${note.page}&note=${note.id}`}>باز کردن صفحه و یادداشت</Link></footer></article>
    })}</div>)}
  </div>
}
