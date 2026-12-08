import { centRequest, type StudyDocument } from './cent'

export async function openLessonPdf(file: Blob | Uint8Array) {
  const bytes = file instanceof Blob ? file.arrayBuffer().then(buffer => new Uint8Array(buffer)) : file
  const [pdfjs, data] = await Promise.all([import('pdfjs-dist'), bytes])
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
  const assets = `${import.meta.env.BASE_URL}pdfjs/`
  const task = pdfjs.getDocument({ data, cMapUrl: `${assets}cmaps/`, cMapPacked: true,
    standardFontDataUrl: `${assets}standard_fonts/`, wasmUrl: `${assets}wasm/`, iccUrl: `${assets}iccs/`, enableXfa: false })
  return { task, TextLayer: pdfjs.TextLayer }
}

export async function uploadLessonFile(file: File, trainingId: string, title: string, sortOrder: number,
  documentId: string, onProgress: (value: string) => void, replaceDocumentId?: string) {
  if (file.size === 0 || file.size > 40 * 1024 * 1024) throw new Error('حجم فایل باید بین صفر و ۴۰ مگابایت باشد.')
  if (!/\.(pdf|html?)$/i.test(file.name)) throw new Error('یک فایل HTML یا PDF انتخاب کنید.')
  let pageCount = 1
  const sections: { title: string; startPage: number }[] = []
  if (/\.pdf$/i.test(file.name)) {
    const { task } = await openLessonPdf(file)
    try {
      const pdf = await task.promise
      pageCount = pdf.numPages
      if (pageCount < 1 || pageCount > 200) throw new Error('هر فایل PDF باید بین ۱ تا ۲۰۰ صفحه داشته باشد.')
      const outline = await pdf.getOutline()
      for (const entry of outline?.slice(0, 100) ?? []) {
        try {
          const target = typeof entry.dest === 'string' ? await pdf.getDestination(entry.dest) : entry.dest
          if (!target) continue
          const index = typeof target[0] === 'object' ? await pdf.getPageIndex(target[0]) : Number(target[0])
          const title = entry.title.trim().slice(0, 200)
          if (title && Number.isInteger(index) && index >= 0 && index < pageCount) sections.push({ title, startPage: index + 1 })
        } catch { /* An invalid bookmark must not stop an otherwise valid document upload. */ }
      }
    } finally { await task.destroy() }
  }
  onProgress('در حال بارگذاری فایل اصلی…')
  const body = new FormData()
  body.set('file', file)
  body.set('lesson', JSON.stringify({ trainingId, title, sortOrder, documentId, replaceDocumentId, pageCount, sections }))
  return centRequest<StudyDocument>('/admin/lesson-files', { method: 'POST', body })
}
