// 식당 관리: 찾아서 고치거나 숨긴다. 찾은 조건은 주소에 남겨, 식당을 고치고 돌아와도 그대로다
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useDebounce } from '@/shared/hooks/useDebounce'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import Icon from '@/shared/ui/Icon'
import { parseCerts } from '@/shared/utils/certs'
import AdminPageHead from '../components/AdminPageHead'
import StoreState from '../components/StoreState'
import { AdminApi } from '../api/admin.api'
import { count } from '../lib/usageFormat'
import './usage.css'
import './status.css'
import './tools.css'

const FILTERS = [
  ['all', '전체'], ['reported', '신고된 곳'], ['shown', '보이는 곳'], ['hidden', '숨긴 곳'],
  ['no_phone', '전화번호 없음'], ['no_hours', '영업시간 없음'], ['no_menu', '메뉴 없음'],
]

export default function AdminPlaces() {
  const [params, setParams] = useSearchParams()
  const filter = params.get('filter') ?? 'all'
  const query = params.get('q') ?? ''
  const page = Math.max(0, Number.parseInt(params.get('page'), 10) || 0)
  const go = (next) => setParams((prev) => {
    const values = { q: query, filter, page: 0, ...next }
    Object.entries(values).forEach(([key, value]) => (value && value !== 'all' ? prev.set(key, value) : prev.delete(key)))
    return prev
  }, { replace: true })

  const [text, setText] = useState(query)
  const typed = useDebounce(text.trim(), 400)
  useEffect(() => { if (typed !== query) go({ q: typed }) }, [typed]) // 글을 다 쓴 뒤에만 찾는다

  const { data, isError, error, isFetching, dataUpdatedAt, refetch } = useQuery({
    queryKey: ['admin', 'places', { query, filter, page }],
    queryFn: () => AdminApi.findStores({ query, filter, page }),
    placeholderData: keepPreviousData,
    staleTime: 0,
  })
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1

  return (
    <>
      <AdminPageHead title="식당 관리" updatedAt={dataUpdatedAt} onRefresh={refetch} refreshing={isFetching} />
      <main className="usage">
        <div className="tool-search">
          <Icon name="search" size={20} />
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={50} enterKeyHint="search"
            placeholder="가게 이름, 주소, 번호" aria-label="식당 찾기" />
        </div>
        <div className="scroll-x tool-filters" role="group" aria-label="조건">
          {FILTERS.map(([key, name]) => (
            <button key={key} type="button" className={`chip ${filter === key ? 'on' : ''}`} aria-pressed={filter === key} onClick={() => go({ filter: key })}>{name}</button>
          ))}
        </div>
        {isError && !data ? (
          <EmptyState title="식당을 불러오지 못했어요" description={error.message} actionLabel="다시 시도" onAction={() => refetch()} />
        ) : !data ? <div className="ow-loading">불러오는 중…</div> : !data.rows.length ? (
          <EmptyState title="맞는 식당이 없어요" description="다른 이름으로 찾거나 조건을 바꿔 보세요." actionLabel="전체 보기" onAction={() => { setText(''); go({ q: '', filter: 'all' }) }} />
        ) : (
          <section className="usage-card tool-places">
            <p className="usage-sub" role="status">{count(data.total)}곳</p>
            <ul className="tool-rows">
              {data.rows.map((r) => (
                <li key={r.id}>
                  <Link to={`/admin/places/${r.id}`}>
                    <span>
                      <strong>{r.store_name}</strong>
                      <small>{r.road_name}</small>
                      <small>{[r.biz_type, r.phone ?? '전화번호 없음', parseCerts(r.certs).join(', ')].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span className="tool-count">
                      <StoreState store={r} />
                      {r.reports > 0 && <small className="tool-reports">신고 {r.reports}건</small>}
                    </span>
                    <Icon name="chevron-right" size={20} />
                  </Link>
                </li>
              ))}
            </ul>
            {pages > 1 && (
              <nav className="tool-pages" aria-label="쪽">
                <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => go({ page: page - 1 })}>이전</Button>
                <span>{count(page + 1)} / {count(pages)}</span>
                <Button size="sm" variant="ghost" disabled={page + 1 >= pages} onClick={() => go({ page: page + 1 })}>다음</Button>
              </nav>
            )}
          </section>
        )}
      </main>
    </>
  )
}
