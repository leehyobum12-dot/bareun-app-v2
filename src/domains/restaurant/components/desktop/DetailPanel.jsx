// domains/restaurant/components/desktop/DetailPanel.jsx — PC 가게 상세 (휴대폰은 mobile/DetailHead, DetailFacts)
import Button from '@/shared/ui/Button'
import CertBadge from '@/shared/ui/CertBadge'
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import SaveKinds from '@/domains/stamps/components/SaveKinds'
import StampsFail from '@/domains/stamps/components/StampsFail'
import VisitBoard from '@/domains/stamps/components/VisitBoard'
import VisitButton from '@/domains/stamps/components/VisitButton'
import { useStamps } from '@/domains/stamps/hooks/useStamps'
import KindTag from '../KindTag'
import FactSource from '../FactSource'
import { bizName, originalName, storeName, tr } from '@/core/i18n'

/** 이 식당을 골라도 되는지 판단할 근거 한 칸. tone이 none이면 모르는 것이다 */
function Fact({ icon, title, tone = 'none', children }) {
  return (
    <li className={`d-fact d-fact--${tone}`}>
      <Icon name={icon} size={24} />
      <div><strong>{title}</strong>{children}</div>
    </li>
  )
}

/**
 * 위에서 아래로: 저장 단추, 이름, 판단할 근거, 가게 정보, 메뉴, 내 기록. 맨 아래에 길찾기와 다녀왔어요
 * - close, board, menu, links, end, phone, hours: 휴대폰과 같이 쓰는 화면 조각
 * - certs: 공공 지정(official)이 아닌 분류('관광 정보' 등)까지 담은 배지 이름. 그 분류는 지정과 섞이지 않게 이름 옆에 적는다
 * - sodium: { title, text } 또는 null, fit: healthFit()의 값 또는 null
 */
export default function DetailPanel({ store, close, board, menu, links, end, certs, official, sodium, sodiumTone, fit, address, phone, hours, canGo, onGo, onJoin }) {
  const stamps = useStamps()
  const others = certs.filter((c) => !official.includes(c))
  return (
    <>
      <div className="d-top">
        {stamps.isError && !stamps.data
          ? <StampsFail onRetry={stamps.refetch} />
          : <div className="d-save"><SaveKinds store={store} stamps={stamps} onJoin={onJoin} /></div>}
        {close}
      </div>

      {/* 키보드만 쓰는 사람도 내용을 위아래로 넘길 수 있게 초점을 받는다 */}
      <div className="rd-scroll" tabIndex={0} role="region" aria-label={tr('가게 정보')}>
        <header className="d-head">
          <span className="d-dish"><Dish store={store} /></span>
          <div>
            <h2 id="rd-title" className="rd-title">{storeName(store.store_name)}</h2>
            {originalName(store.store_name) && <p className="name-ko" lang="ko">{store.store_name}</p>}
            {(store.biz_type || store.store_kind) && <p className="rd-sub">{bizName(store.biz_type)}<KindTag store={store} /></p>}
            {others.length > 0 && <p className="d-certs">{others.map((c) => <CertBadge key={c} cert={c} />)}</p>}
          </div>
        </header>
        {board}

        <ul className="d-facts">
          <Fact icon="shield" title={tr('공공 지정')} tone={official.length ? 'good' : 'none'}>
            {official.length ? <span className="d-certs">{official.map((c) => <CertBadge key={c} cert={c} />)}</span> : <small>{tr('확인된 정보 없음')}</small>}
          </Fact>
          <Fact icon="drop" title={sodium?.title ?? tr('나트륨')} tone={sodiumTone}><small>{sodium?.text ?? tr('정보 없음')}</small></Fact>
          {fit && <Fact icon="heart" title={tr('내 건강 조건')} tone={fit.tone}><small>{fit.text}</small></Fact>}
        </ul>
        <FactSource />

        <section className="d-info" aria-labelledby="d-info-title">
          <h3 id="d-info-title">{tr('가게 정보')}</h3>
          {/* 없는 정보는 줄을 만들지 않는다 */}
          <dl className="rd-list">
            {address && <div className="rd-row"><dt>{tr('주소')}</dt><dd>{address}</dd></div>}
            {phone && <div className="rd-row"><dt>{tr('연락처')}</dt><dd>{phone}</dd></div>}
            {hours}
          </dl>
        </section>

        {menu}

        <VisitBoard storeId={store.id} stamps={stamps} />
        <div className="d-links">{links}</div>
        {end}
      </div>

      <div className="rd-actions">
        <Button size="lg" disabled={!canGo} onClick={onGo}><Icon name="navigation" size={20} />{tr('길찾기')}</Button>
        <VisitButton size="lg" storeId={store.id} stamps={stamps} onJoin={onJoin} />
      </div>
    </>
  )
}
