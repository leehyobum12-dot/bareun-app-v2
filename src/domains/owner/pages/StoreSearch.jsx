import { useState } from 'react'
import MobileFrame from '@/shared/ui/MobileFrame'
import Button from '@/shared/ui/Button'
import EmptyState from '@/shared/ui/EmptyState'
import { useToast } from '@/shared/ui/ToastProvider'
import { OwnerApi } from '../api/owner.api'
import Icon from '@/shared/ui/Icon'
import './owner.css'

export default function StoreSearch({ rejected, onBack, onClaim, onRegister }) {
  const toast = useToast()
  const [term, setTerm] = useState('')
  const [results, setResults] = useState([])
  const [searched, setSearched] = useState(false)
  const [busy, setBusy] = useState(false)

  const search = async (e) => {
    e.preventDefault()
    if (!term.trim()) return toast.info('가게 이름을 입력해 주세요.')
    setBusy(true)
    try { setResults(await OwnerApi.searchPublicStores(term.trim())); setSearched(true) }
    catch (err) { setResults([]); setSearched(false); toast.error(err.message) }
    finally { setBusy(false) }
  }

  const claim = (s) => {
    if (!window.confirm(
      `[${s.store_name}] 가게를 내 식당으로 연동할까요?\n\n` +
      `확인 후 서류 작성 화면으로 이동합니다.\n` +
      `(이 단계에서는 아직 연동되지 않으며, 서류를 제출해야 확정됩니다.)`
    )) return
    onClaim(s)   // ← RPC 없음. 화면 이동만. DB 무변경.
  }

  return (
    <MobileFrame>
      <header className="ow-subheader">
        <button className="ow-back" onClick={onBack} aria-label="뒤로"><Icon name="arrow-left" size={24} /></button>
        <h1>우리 가게 찾기 🔍</h1>
      </header>
      {rejected && (
        <div className="ow-banner ow-banner-danger">
          <span>🚫</span>
          <div style={{ flex: 1 }}>
            <strong>[{rejected.store.store_name}] 서류가 반려되었습니다</strong>
            {rejected.reject_reason && <p className="ow-reject-reason">사유: {rejected.reject_reason}</p>}
            <p>사유를 확인하고 서류를 다시 제출해 주세요.</p>
            <Button size="sm" block style={{ marginTop: 4 }} onClick={() => onClaim(rejected.store)}>🔄 서류 다시 제출하기</Button>
          </div>
        </div>
      )}

      <main className="ow-main">
        <h2 className="ow-greet reveal">공공데이터에 등록된<br />우리 가게를 찾아보세요</h2>
        <p className="ow-greet-sub reveal" style={{ '--d': '40ms' }}>이미 등록되어 있으면 주소 입력 없이 연동할 수 있어요.</p>

        <form className="ow-search reveal" style={{ '--d': '80ms' }} onSubmit={search}>
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="예) 바른식당" aria-label="가게 검색" />
          <Button type="submit" disabled={busy}>{busy ? '검색 중' : '검색'}</Button>
        </form>

        {searched && results.length === 0 && (
          <EmptyState icon="🔍" title="검색 결과가 없어요" description="우리 가게가 아직 등록되어 있지 않아요."
            actionLabel="신규 가게 직접 등록" onAction={onRegister} />
        )}

        {results.map((s, i) => (
          <article key={s.id} className="card ow-store reveal" style={{ '--d': `${i * 40}ms` }}>
            <div className="ow-store-top">
              <div className="ow-store-emoji">🍲</div>
              <div className="ow-store-body">
                <div className="ow-store-name"><h3>{s.store_name}</h3><span className="ow-store-tag">{s.biz_type}</span></div>
                <p className="ow-store-addr">📍 {s.road_name || `${s.si} ${s.emd}`}</p>
              </div>
            </div>
            <Button block onClick={() => claim(s)} style={{ marginTop: 14 }}>내 가게로 연동하기</Button>
          </article>
        ))}

        {searched && results.length > 0 && (
          <div className="reveal" style={{ textAlign: 'center', marginTop: 20 }}>
            <p style={{ color: 'var(--ink-300)', fontSize: 'var(--text-sm)', marginBottom: 12 }}>찾으시는 가게가 없나요?</p>
            <Button variant="ghost" block onClick={onRegister}>신규 가게 직접 등록하기</Button>
          </div>
        )}
      </main>
    </MobileFrame>
  )
}