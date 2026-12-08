import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { cent } from '../../services/cent'
import { LoadState, useRemote } from '../../components/CentUI'
import { PilotLesson } from '../../components/PilotLesson'
import { AdminPageHeader } from './AdminUI'
import { OriginalLessonViewer } from '../../components/OriginalLessonViewer'
import './content-preview.css'

export function ContentPreview() {
  const { id = '' } = useParams()
  const [selected, setSelected] = useState('')
  const [page, setPage] = useState(1)
  const metadata = useRemote(useCallback(() => cent.contentPreview(id), [id]))
  const section = selected || metadata.data?.sections[0]?.id || ''
  const original = metadata.data?.originalFile
  const content = useRemote(useCallback(() => section && !original ? cent.previewSection(id, section) : Promise.resolve(null), [id, section, original]))
  return <>
    <AdminPageHeader title={metadata.data?.document.title || 'پیش‌نمایش محتوا'} description="بازبینی بخش‌های منبع آموزشی." action={<Link className="button button-secondary" to="/admin/resources">بازگشت به منابع</Link>}/>
    <section className="cent-reader reader-pilot-active cent-content-preview admin-panel" aria-label="پیش‌نمایش منبع">
    <LoadState {...metadata} retry={metadata.reload}/>
    {metadata.data && (original ? <>
      {original.format === 'pdf' && <label className="preview-section-picker">صفحه <select value={page} onChange={event => setPage(Number(event.target.value))}>
        {Array.from({ length: metadata.data.document.pageCount }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
      </select></label>}
      <OriginalLessonViewer key={`${id}:${original.revision}`} documentId={id} file={original} title={metadata.data.document.title} page={page}
        navigateToPage={next => { setPage(next); return true }} preview/>
    </> : <>
      <label className="preview-section-picker">انتخاب بخش <select value={section} onChange={event => setSelected(event.target.value)}>{metadata.data.sections.map(row => <option key={row.id} value={row.id}>{row.heading}</option>)}</select></label>
      <LoadState {...content} retry={content.reload}/>
      {content.data?.pilotHtml && <div className="cent-reading-area"><PilotLesson html={content.data.pilotHtml} sectionId={section} revision={content.data.contentRevision} assets={content.data.assets} documentId={id} previewAssets watermark={content.data.watermark || ''} notes={[]} placeNote={() => {}} selectNote={() => {}}/></div>}
    </>)}
    </section>
  </>
}
