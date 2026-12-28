// domains/restaurant/components/mobile/DetailFacts.jsx — 휴대폰 가게 상세의 확인된 사실 (PC는 세 칸 카드와 표를 쓴다)
import { useState } from 'react'
import Icon from '@/shared/ui/Icon'
import FactSource from '../FactSource'
import { CERT_DESCRIPTIONS, CERT_NAME_TO_KEY } from '@/shared/constants/cert'
import { tr } from '@/core/i18n'

/** 한 줄에 사실 하나. tone이 none이면 모르는 것이라 흐리게 둔다 */
function Fact({ icon, tone = 'none', children }) {
  return (
    <li className={`m-fact rd-fact--${tone}`}>
      <Icon name={icon} size={24} />
      <div>{children}</div>
    </li>
  )
}

/**
 * 공공 지정, 나트륨, 건강 조건, 주소, 전화, 영업시간을 문장 한 줄씩 보여 준다
 * - certs: 공공 지정이 아닌 분류('관광 정보' 등)까지 담은 배지 이름. 그 분류는 지정과 섞이지 않게 따로 적는다
 * - sodium: { title, text } 또는 null, fit: healthFit()의 값 또는 null
 * - phone, hours: 화면 조각. 없으면 줄을 만들지 않는다
 */
export default function DetailFacts({ certs, official, sodium, sodiumTone, fit, address, phone, hours }) {
  const [open, setOpen] = useState(false)
  const others = certs.filter((c) => !official.includes(c))
  return (
    <>
    <ul className="m-facts">
      {official.length > 0 ? (
        <Fact icon="shield" tone="good">
          <button type="button" className="m-fact-more" aria-expanded={open} onClick={() => setOpen(!open)}>
            <strong>{tr('공공 지정 {count}개를 확인했어요', { count: official.length })}</strong>
            <Icon name="chevron-right" size={20} />
          </button>
          <ul className="m-certs">
            {official.map((cert) => {
              const about = CERT_DESCRIPTIONS[CERT_NAME_TO_KEY[cert]]
              return <li key={cert}>{tr(cert)}{open && about && <small>{tr(about)}</small>}</li>
            })}
          </ul>
        </Fact>
      ) : <Fact icon="shield">{tr('확인된 공공 지정이 없어요')}</Fact>}
      {others.length > 0 && <Fact icon="tag">{others.map((c) => tr(c)).join(' · ')}</Fact>}
      <Fact icon="drop" tone={sodiumTone}>
        {sodium ? <><strong>{sodium.title}</strong><small>{sodium.text}</small></> : tr('나트륨 정보는 아직 없어요')}
      </Fact>
      {fit && <Fact icon="heart" tone={fit.tone}><strong>{tr('내 건강 조건')}</strong><small>{fit.text}</small></Fact>}
      {address && <Fact icon="map-pin"><strong>{address}</strong></Fact>}
      {phone && <Fact icon="phone">{phone}</Fact>}
      {hours && <Fact icon="calendar"><dl>{hours}</dl></Fact>}
    </ul>
    <FactSource />
    </>
  )
}
