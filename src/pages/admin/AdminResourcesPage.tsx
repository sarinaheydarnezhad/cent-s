import { CourseIcon } from '../../components/CourseIcon'
import { useCallback, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ChevronDown, FileText, Plus, RotateCcw, Search } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { LoadState, useRemote } from '../../components/CentUI'
import { Dialog } from '../../components/Dialog'
import { Button, EmptyState, Notice } from '../../components/UI'
import { admin, type AdminResource, type Paged } from '../../services/admin'
import { centRequest, type OriginalLessonFile, type Training } from '../../services/cent'
import { uploadLessonFile } from '../../services/lesson-files'
import { AdminPagination } from './AdminList'
import { AdminRecordActions } from './AdminRecordActions'
import { AdminResourceDownload } from './AdminResourceDownload'
import { AdminIconButton, AdminIconLink, AdminPageHeader } from './AdminUI'

type Course = Training & { lessonCount: number; lastOrder: number | null; courseCode?: string | null; courseTitle?: string | null; sampleFileName?: string | null }
type Modal = { kind: 'course'; course?: Course }
  | { kind: 'lesson'; course: Course; lesson?: AdminResource }
  | { kind: 'details'; lesson: AdminResource }
const number = (value: number) => value.toLocaleString('fa-IR')
const loadTrainingParents = () => centRequest<{
  code: string; title: string; trainingId: string | null; trainingTitle: string | null
}[]>('/admin/training-parents')

export function AdminResourcesPage() {
  const { search: query } = useLocation()
  const initialSearch = new URLSearchParams(query).get('search') || ''
  const [draft, setDraft] = useState(initialSearch), [search, setSearch] = useState(initialSearch)
  const [status, setStatus] = useState(''), [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState<string | null>()
  const [modal, setModal] = useState<Modal | null>(null)
  const [notice, setNotice] = useState('')
  const [lessonRevision, setLessonRevision] = useState(0)
  const load = useCallback(() => admin.list<Course>('training-library', page, search, ''), [page, search])
  const remote = useRemote(load, { retainOnReload: true })
  const activeCourse = expanded === undefined ? remote.data?.items[0]?.id : expanded

  function refresh() {
    remote.reload()
    setLessonRevision(value => value + 1)
  }
  function saved(courseId: string, message: string) {
    setModal(null)
    setExpanded(courseId)
    setNotice(message)
    refresh()
  }
  function filter(value: string) {
    setSearch(value)
    setPage(1)
    setExpanded(undefined)
  }

  return <>
    <AdminPageHeader title="منابع آموزشی" action={
      <Button onClick={() => setModal({ kind: 'course' })}><Plus size={18} aria-hidden="true"/>اضافه کردن آموزش</Button>
    }/>
    <div className="admin-list-toolbar admin-course-toolbar">
      <form className="admin-filters" role="search" onSubmit={event => { event.preventDefault(); filter(draft.trim()) }}>
        <label className="admin-search"><span className="sr-only">جست‌وجو</span><Search size={18} aria-hidden="true"/>
          <input type="search" value={draft} maxLength={120} onChange={event => setDraft(event.target.value)} placeholder="جست‌وجوی آموزش یا درس…"/>
        </label>
        <label className="admin-filter-select"><span>وضعیت درس</span><select value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">همه وضعیت‌ها</option><option value="published">منتشرشده</option><option value="draft">پیش‌نویس</option>
        </select></label>
        <Button type="submit" variant="secondary">جست‌وجو</Button>
        <AdminIconButton icon={RotateCcw} label="بازنشانی" onClick={() => { setDraft(''); setStatus(''); filter('') }}/>
      </form>
    </div>
    {notice && <Notice live="polite">{notice}</Notice>}
    <LoadState {...remote} busy={remote.busy && !remote.data} retry={remote.reload}/>
    {remote.data && (remote.data.items.length || remote.data.total ? <>
      <div className="admin-course-list">
        {remote.data.items.map(course => {
          const open = activeCourse === course.id
          const titleId = `course-title-${course.id}`, bodyId = `course-lessons-${course.id}`
          const addLabel = `اضافه کردن درس به ${course.title}`
          return <section className="admin-course" data-expanded={open} key={course.id} aria-labelledby={titleId}>
            <div className="admin-course-header">
              <h2>
                <button className="admin-course-toggle" type="button" aria-expanded={open} aria-controls={bodyId} aria-labelledby={titleId}
                  onClick={() => setExpanded(open ? null : course.id)}>
                  <CourseIcon className="admin-course-icon" code={course.courseCode}/>
                  <span className="admin-course-name">
                    <span id={titleId}>{course.title}</span>
                    <small className="admin-course-meta">
                      <span>{number(course.lessonCount)} درس</span>
                      <span>{course.courseTitle ?? 'محتوای مادر تعیین نشده'}</span>
                      <span className={course.published ? 'admin-course-published' : undefined}>{course.published ? 'منتشرشده' : 'پیش‌نویس'}</span>
                    </small>
                  </span>
                  <ChevronDown className="admin-course-chevron" size={18} aria-hidden="true"/>
                </button>
              </h2>
              <div className="admin-row-actions">
                <Button variant="secondary" className="admin-course-add-lesson" aria-label={addLabel} title={addLabel}
                  onClick={() => { setExpanded(course.id); setModal({ kind: 'lesson', course }) }}>
                  <Plus size={17} aria-hidden="true"/><span className="admin-course-add-label">افزودن درس</span>
                </Button>
                <AdminIconButton action="edit" label={`ویرایش ${course.title}`} onClick={() => setModal({ kind: 'course', course })}/>
                <AdminRecordActions label={course.title} path={`/admin/trainings/${course.id}`} afterChange={refresh}/>
              </div>
            </div>
            <div className="admin-course-body" id={bodyId} hidden={!open}>
              {open && <>
                {course.description && <p className="admin-course-description">{course.description}</p>}
                <h3 className="admin-course-lessons-heading">درس‌ها</h3>
                <CourseLessons key={`${search}:${status}`} course={course}
                  search={course.title.toLocaleLowerCase().includes(search.toLocaleLowerCase()) ? '' : search} status={status} revision={lessonRevision}
                  view={lesson => setModal({ kind: 'details', lesson })} edit={lesson => setModal({ kind: 'lesson', course, lesson })} afterChange={refresh}/>
              </>}
            </div>
          </section>
        })}
      </div>
      {remote.data.total > remote.data.pageSize && <AdminPagination data={remote.data} setPage={value => { setPage(value); setExpanded(undefined) }}/>}
    </> : <EmptyState kind="search" title="آموزشی پیدا نشد" description="جست‌وجو را تغییر دهید یا یک آموزش اضافه کنید."/>)}
    {modal?.kind === 'course' && <CourseForm course={modal.course} close={() => setModal(null)} save={(id, title) => {
      if (!modal.course || search === modal.course.title) { setDraft(title); filter(title) }
      saved(id, 'آموزش ذخیره شد.')
    }}/>}
    {modal?.kind === 'lesson' && <LessonForm course={modal.course} lesson={modal.lesson} close={() => setModal(null)}
      save={() => saved(modal.course.id, modal.lesson ? 'تغییرات درس ذخیره شد.' : 'درس با موفقیت منتشر شد.')}/>}
    {modal?.kind === 'details' && <LessonDetails lesson={modal.lesson} close={() => setModal(null)}/>}
  </>
}

function CourseLessons({ course, search, status, revision, view, edit, afterChange }: {
  course: Course; search: string; status: string; revision: number; view: (lesson: AdminResource) => void
  edit: (lesson: AdminResource) => void; afterChange: () => void
}) {
  const [page, setPage] = useState(1)
  const load = useCallback(() => {
    void revision
    return centRequest<Paged<AdminResource>>(`/admin/resources?${new URLSearchParams({ trainingId: course.id, page: String(page), size: '20', search, status })}`)
  }, [course.id, page, revision, search, status])
  const lessons = useRemote(load)
  return <>
    <LoadState {...lessons} retry={lessons.reload}/>
    {lessons.data && <>
      {lessons.data.items.length ? <ul className="admin-lesson-list" role="list" aria-label={`درس‌های ${course.title}`}>
        {lessons.data.items.map(lesson => <li className="admin-lesson" key={lesson.id}>
          <span className="admin-lesson-icon"><FileText size={18} aria-hidden="true"/></span>
          <div className="admin-lesson-copy">
            <strong>{lesson.title}</strong>
            <div className="admin-lesson-meta">
              <span>ترتیب {number(lesson.sortOrder)}</span><span>{number(lesson.pageCount)} صفحه</span>
              <span className={`admin-status${lesson.published ? ' success' : lesson.replacementDraft ? ' warning' : ''}`}>{lesson.published ? 'منتشرشده' : lesson.replacementDraft ? 'پیش‌نویس جایگزینی' : 'پیش‌نویس'}</span>
            </div>
          </div>
          <div className="admin-row-actions">
            <AdminIconButton action="view" label="مشاهده منبع" onClick={() => view(lesson)}/>
            {!lesson.replacementDraft && <AdminIconButton action="edit" label={`ویرایش ${lesson.title}`} onClick={() => edit(lesson)}/>}
            <AdminRecordActions label={lesson.title} path={`/admin/documents/${lesson.id}`} afterChange={afterChange}/>
          </div>
        </li>)}
      </ul> : <p className="admin-course-empty">{lessons.data.total ? 'در این صفحه درسی وجود ندارد.' : search || status ? 'درسی مطابق فیلتر پیدا نشد.' : 'هنوز درسی برای این آموزش اضافه نشده است.'}</p>}
      {lessons.data.total > lessons.data.pageSize && <AdminPagination data={lessons.data} setPage={setPage}/>}
    </>}
  </>
}

function EditorDialog({ title, description, busy, close, submit, submitLabel, children }: {
  title: string; description?: string; busy: boolean; close: () => void; submit: (event: FormEvent<HTMLFormElement>) => void
  submitLabel: string; children: ReactNode
}) {
  const formId = useId()
  return <Dialog open title={title} description={description} onClose={close} dismissible={!busy}
    actions={<><Button variant="secondary" disabled={busy} onClick={close}>انصراف</Button><Button type="submit" form={formId} loading={busy}>{submitLabel}</Button></>}>
    <form id={formId} className="cent-form" onSubmit={submit}>{children}</form>
  </Dialog>
}

function CourseForm({ course, close, save }: { course?: Course; close: () => void; save: (id: string, title: string) => void }) {
  const [id] = useState(() => course?.id ?? crypto.randomUUID())
  const parents = useRemote(loadTrainingParents)
  const descriptionLabel = useId()
  const [sample, setSample] = useState<File | null>(null)
  const [removeSample, setRemoveSample] = useState(false)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title') ?? '').trim()
    if (!title) { setError('عنوان آموزش را وارد کنید.'); return }
    const courseCode = course?.courseCode ?? String(data.get('courseCode') ?? '')
    if (!courseCode) { setError('محتوای مادر را انتخاب کنید.'); return }
    if (sample && (sample.size > 40 * 1024 * 1024 || !/\.(pdf|html?)$/i.test(sample.name))) {
      setError('یک فایل PDF یا HTML با حجم حداکثر ۴۰ مگابایت انتخاب کنید.'); return
    }
    if ((course?.published || data.has('published')) && !window.confirm('تغییر اطلاعات آموزش منتشرشده ثبت شود؟')) return
    setBusy(true)
    setError('')
    try {
      const training = JSON.stringify({
        title, courseCode, description: String(data.get('description') ?? ''),
        includedInSubscription: data.has('included'), published: data.has('published'),
      })
      if (sample || removeSample) {
        const body = new FormData()
        body.set('training', training)
        if (sample) body.set('sample', sample)
        else body.set('removeSample', 'true')
        await centRequest(`/admin/trainings/${id}/with-sample`, { method: 'PUT', body })
      } else {
        await centRequest(`/admin/trainings/${id}`, { method: 'PUT', body: training })
      }
      save(id, title)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'آموزش ذخیره نشد.') }
    finally { setBusy(false) }
  }
  return <EditorDialog title={course ? 'ویرایش آموزش' : 'اضافه کردن آموزش'} busy={busy} close={close} submit={submit} submitLabel="ذخیره آموزش">
    <label>عنوان<input name="title" defaultValue={course?.title} required maxLength={200} disabled={busy} data-dialog-initial/></label>
    {course?.courseCode ? <label>محتوای مادر<input readOnly value={course.courseTitle ?? course.courseCode}/></label> : <>
      <LoadState {...parents} retry={parents.reload}/>
      <label>محتوای مادر<select aria-label="محتوای مادر" name="courseCode" required defaultValue="" disabled={busy || parents.busy}>
        <option value="" disabled>انتخاب از نقشه محتوا</option>
        {parents.data?.map(parent =>
          <option key={parent.code} value={parent.code} disabled={!!parent.trainingId}>
            {parent.title}{parent.trainingId ? ` · متصل به ${parent.trainingTitle ?? 'آموزش موجود'}` : ''}
          </option>)}
      </select></label>
      {parents.data && !parents.data.some(parent => !parent.trainingId) &&
        <Notice>برای این آموزش ابتدا یک محتوای مادر در نقشه محتوا اضافه کنید.</Notice>}
    </>}
    <label><span id={descriptionLabel}>توضیح</span><textarea aria-labelledby={descriptionLabel} name="description" defaultValue={course?.description} maxLength={8000} disabled={busy}/></label>
    <label className="cent-file-drop">فایل نمونه رایگان (اختیاری)
      <input type="file" accept="application/pdf,text/html,.pdf,.html,.htm" disabled={busy} onChange={event => {
        const file = event.target.files?.[0] ?? null
        setSample(file)
        if (file) setRemoveSample(false)
      }}/>
      <small>فایل PDF یا HTML تا ۴۰ مگابایت، قابل دانلود برای همه پس از انتشار آموزش</small>
      {course?.sampleFileName && <small>فایل فعلی <bdi>{course.sampleFileName}</bdi></small>}
    </label>
    {course?.sampleFileName && <label className="cent-checkbox"><input type="checkbox" checked={removeSample} disabled={busy || !!sample}
      onChange={event => setRemoveSample(event.target.checked)}/>حذف فایل نمونه رایگان</label>}
    <label className="cent-checkbox"><input type="checkbox" name="included" defaultChecked={course?.includedInSubscription ?? true} disabled={busy}/>داخل اشتراک مطالعه باشد</label>
    <label className="cent-checkbox"><input type="checkbox" name="published" defaultChecked={course?.published ?? false} disabled={busy}/>در فروشگاه و کتابخانه منتشر شود</label>
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
  </EditorDialog>
}

function LessonForm({ course, lesson, close, save }: { course: Course; lesson?: AdminResource; close: () => void; save: () => void }) {
  const [title, setTitle] = useState(lesson?.title ?? '')
  const [file, setFile] = useState<File | null>(null)
  const uploadId = useRef<string | null>(null)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [progress, setProgress] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || (!lesson && !file)) return
    const order = Number(new FormData(event.currentTarget).get('sortOrder'))
    const name = title.trim()
    if (!name) { setError('عنوان درس را وارد کنید.'); return }
    setBusy(true)
    setError('')
    try {
      if (file) {
        setProgress('در حال آماده‌سازی فایل…')
        uploadId.current ??= crypto.randomUUID()
        await uploadLessonFile(file, course.id, name, order, uploadId.current, setProgress, lesson?.id)
      } else if (lesson) {
        await centRequest(`/admin/resources/${lesson.id}`, { method: 'PUT', body: JSON.stringify({ title: name, sortOrder: order }) })
      }
      save()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'درس ذخیره نشد.') }
    finally { setBusy(false); setProgress('') }
  }
  return <EditorDialog title={lesson ? 'ویرایش درس' : 'اضافه کردن درس'} description={course.title} busy={busy} close={close} submit={submit}
    submitLabel={lesson ? 'ذخیره تغییرات' : 'بارگذاری و انتشار درس'}>
    <label>عنوان درس<input value={title} onChange={event => setTitle(event.target.value)} required maxLength={200} disabled={busy} data-dialog-initial/></label>
    <label>ترتیب نمایش<input name="sortOrder" type="number" min={0} max={10000} defaultValue={lesson?.sortOrder ?? Math.min(10000, (course.lastOrder ?? -1) + 1)} required disabled={busy}/></label>
    <label className="cent-file-drop">
      {lesson ? 'فایل HTML یا PDF جدید (اختیاری)' : 'فایل HTML یا PDF'}
      <input type="file" accept="application/pdf,text/html,.pdf,.html,.htm" required={!lesson} disabled={busy} onChange={event => {
        const selected = event.target.files?.[0] ?? null
        uploadId.current = null
        setFile(selected)
        if (selected && !title.trim()) setTitle(selected.name.replace(/\.(pdf|html?)$/i, ''))
      }}/>
      <small>حداکثر ۴۰ مگابایت برای هر فایل و ۲۰۰ صفحه برای PDF</small>
    </label>
    {progress && <p role="status">{progress}</p>}
    {error && <Notice tone="error" live="assertive">{error}</Notice>}
  </EditorDialog>
}

interface ResourceDetail {
  document: AdminResource; sections: { title: string; startPage: number }[]
  originalFile?: OriginalLessonFile | null
  products: { title: string; kind: string; active: boolean }[]; grantCount: number
}

function LessonDetails({ lesson, close }: { lesson: AdminResource; close: () => void }) {
  const load = useCallback(() => admin.detail<ResourceDetail>('resources', lesson.id), [lesson.id])
  const detail = useRemote(load)
  return <Dialog open title="جزئیات منبع" description={lesson.title} onClose={close}>
    <LoadState {...detail} retry={detail.reload}/>
    {detail.data && <>
      <div className="admin-actions">
        {(detail.data.originalFile || detail.data.document.sourceId) && <AdminIconLink to={`/admin/content-preview/${lesson.id}`} label="پیش‌نمایش منبع"/>}
        <AdminResourceDownload resource={detail.data.document} original={detail.data.originalFile}/>
      </div>
      <p>{detail.data.originalFile ? <>فایل اصلی <bdi>{detail.data.originalFile.name}</bdi></> : 'فایل اصلی به این درس متصل نیست.'}</p>
      <p>{detail.data.document.published ? 'منتشرشده' : 'پیش‌نویس'} · {number(detail.data.document.pageCount)} صفحه · ترتیب {number(detail.data.document.sortOrder)}</p>
      <p>تعداد دسترسی مستقیم آموزش: {number(detail.data.grantCount)}</p>
      <h3>محصولات مرتبط</h3>{detail.data.products.map((product, index) => <p key={index}>{product.title} · {product.active ? 'فعال' : 'غیرفعال'}</p>)}
      <h3>فهرست بخش‌ها</h3>{detail.data.sections.map((section, index) => <p key={index}>{section.title} · صفحه {number(section.startPage)}</p>)}
    </>}
  </Dialog>
}
