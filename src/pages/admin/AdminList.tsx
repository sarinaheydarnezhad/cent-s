import { useCallback, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, RotateCcw, Search } from 'lucide-react'
import { LoadState, useRemote } from '../../components/CentUI'
import { EmptyState } from '../../components/UI'
import { admin, type Paged } from '../../services/admin'
import { AdminIconButton, AdminPageHeader, AdminTable } from './AdminUI'

const number = (value: number) => value.toLocaleString('fa-IR')

export function AdminPagination({ data, setPage, setPageSize }: {
  data: Pick<Paged<unknown>, 'total' | 'page' | 'pageSize'>; setPage: (page: number) => void; setPageSize?: (size: number) => void
}) {
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize))
  const links = [...new Set([1, data.page - 1, data.page, data.page + 1, pages])].filter(page => page >= 1 && page <= pages)
  const start = data.total ? Math.min(data.total, (data.page - 1) * data.pageSize + 1) : 0
  const end = Math.min(data.total, data.page * data.pageSize)
  return <div className="admin-pagination">
    <span>{number(start)} تا {number(end)} از {number(data.total)} مورد</span>
    <nav className="admin-page-buttons" aria-label="صفحه‌بندی">
      <button type="button" disabled={data.page <= 1} aria-label="صفحه قبل" onClick={() => setPage(data.page - 1)}><ArrowRight aria-hidden="true" size={16}/></button>
      {links.map((page, i) => <span className="admin-page-link" key={page}>
        {i > 0 && page - links[i - 1] > 1 && <span aria-hidden="true">…</span>}
        <button type="button" aria-current={page === data.page ? 'page' : undefined} aria-label={`صفحه ${number(page)}`} onClick={() => setPage(page)}>{number(page)}</button>
      </span>)}
      <button type="button" disabled={data.page >= pages} aria-label="صفحه بعد" onClick={() => setPage(data.page + 1)}><ArrowLeft aria-hidden="true" size={16}/></button>
    </nav>
    {setPageSize && <label className="admin-page-size">ردیف در صفحه <select value={data.pageSize} onChange={e => setPageSize(Number(e.target.value))}>
      {[10, 20, 50].map(size => <option key={size} value={size}>{number(size)}</option>)}
    </select></label>}
  </div>
}
export function AdminList<T>({ path, title, description, filters = [], questionTypes, columns, row, action, summary, searchPlaceholder }: {
  path: string; title: string; description: string; filters?: [string, string][]; questionTypes?: [string, string][]; columns: string[];
  row: (item: T, reload: () => void) => ReactNode; action?: ReactNode; summary?: (data: Paged<T>, filtered: boolean) => ReactNode; searchPlaceholder?: string
}) {
  const location = useLocation()
  const initialSearch = new URLSearchParams(location.search).get('search') || ''
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(20)
  const [search, setSearch] = useState(initialSearch), [draft, setDraft] = useState(initialSearch), [status, setStatus] = useState('')
  const [kind, setKind] = useState('')
  const fetcher = useCallback(() => admin.list<T>(path, page, search, status, pageSize, kind), [path, page, search, status, pageSize, kind])
  const remote = useRemote(fetcher)
  const data = remote.data
  return <>
    <AdminPageHeader title={title} description={description}/>
    {data && summary?.(data, !!(search || status || kind))}
    <div className="admin-list-toolbar">
      {action && <div className="admin-list-toolbar-action">{action}</div>}
      <form className="admin-filters" role="search" onSubmit={e => { e.preventDefault(); setSearch(draft.trim()); setPage(1) }}>
        <label className="admin-search"><span className="sr-only">جست‌وجو</span><Search aria-hidden="true" size={18}/><input type="search" value={draft} maxLength={120} onChange={e => setDraft(e.target.value)} placeholder={searchPlaceholder ?? `جست‌وجو در ${title}…`}/></label>
        {filters.length > 0 && <label className="admin-filter-select"><span>{path === 'users' ? 'نقش' : 'وضعیت'}</span>
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}>
            <option value="">{path === 'users' ? 'همه نقش‌ها' : 'همه وضعیت‌ها'}</option>
            {filters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>}
        {questionTypes && <label className="admin-filter-select"><span>نوع سؤال</span>
          <select value={kind} onChange={e => { setKind(e.target.value); setPage(1) }}>
            <option value="">همه انواع سؤال</option>
            {questionTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>}
        <button className="button button-primary" type="submit"><Search aria-hidden="true" size={17}/>جست‌وجو</button>
        <AdminIconButton icon={RotateCcw} label="بازنشانی" onClick={() => { setSearch(''); setDraft(''); setStatus(''); setKind(''); setPage(1); remote.reload() }}/>
      </form>
    </div>
    <LoadState {...remote} retry={remote.reload}/>
    {data && (data.items.length || data.total ? <AdminTable label={title} variant={path === 'users' ? 'users' : undefined} footer={<AdminPagination data={data} setPage={setPage} setPageSize={size => { setPageSize(size); setPage(1) }}/> }>
      <thead><tr>{columns.map((column, index) => <th key={column} scope="col" className={index === columns.length - 1 ? 'admin-action-cell' : undefined}>{column}</th>)}</tr></thead>
      <tbody>{data.items.length ? data.items.map(item => row(item, remote.reload)) : <tr><td colSpan={columns.length}>در این صفحه موردی ثبت نشده است.</td></tr>}</tbody>
    </AdminTable> : <EmptyState kind="search" title="نتیجه‌ای پیدا نشد" description="فیلترها را تغییر دهید یا جست‌وجوی دیگری انجام دهید."/>)}
  </>
}
