import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { cent } from '../../services/cent'
import { LoadState, useRemote } from '../../components/CentUI'
import { PilotLesson } from '../../components/PilotLesson'
import { AdminPageHeader } from './AdminUI'
import './content-preview.css'

export function ContentPreview() {
  const { id = '' } = useParams()
  const [selected, setSelected] = useState('')
  const metadata = useRemote(useCallback(() => cent.contentPreview(id), [id]))
  const section = selected || metadata.data?.sections[0]?.id || ''
  const content = useRemote(useCallback(() => section ? cent.previewSection(id, section) : Promise.resolve(null), [id, section]))
  return <>
    <AdminPageHeader title={metadata.data?.document.title || 'پیش‌نمایش محتوا'} description="بازبینی بخش‌های منبع آموزشی." action={<Link className="button button-secondary" to="/admin/resources">بازگشت به منابع</Link>}/>
    <section className="cent-reader reader-pilot-active cent-content-preview admin-panel" aria-label="پیش‌نمایش منبع">
    <LoadState {...metadata} retry={metadata.reload}/>
    {metadata.data && <label className="preview-section-picker">انتخاب بخش <select value={section} onChange={event => setSelected(event.target.value)}>{metadata.data.sections.map(row => <option key={row.id} value={row.id}>{row.heading}</option>)}</select></label>}
    <LoadState {...content} retry={content.reload}/>
    {content.data?.pilotHtml && <div className="cent-reading-area"><PilotLesson html={content.data.pilotHtml} sectionId={section} revision={content.data.contentRevision} assets={content.data.assets} documentId={id} previewAssets watermark={content.data.watermark || ''} notes={[]} placeNote={() => {}} selectNote={() => {}}/></div>}
    </section>
  </>
}
