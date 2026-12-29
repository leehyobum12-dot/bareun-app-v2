// PC의 앱 소개: 왼쪽에 소개와 시작·로그인, 오른쪽에 큰 지도 그림, 아래에 할 수 있는 일
import { useRef } from 'react'
import OAuthButtons from '@/domains/auth/components/OAuthButtons'
import BrandMark from '@/shared/ui/BrandMark'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import LanguageButton, { ForeignEntry } from '@/shared/ui/LanguageButton'
import { tr } from '@/core/i18n'
import MapScene from '../MapScene'
import FirstTasteDesktop from './FirstTasteDesktop'
import AiIntroDesktop from './AiIntroDesktop'
import FeaturesDesktop from './FeaturesDesktop'
import './welcome.desktop.css'

export default function WelcomeDesktop({ dishes, points, count, legal, ai, features, lounge, showLogin, onStart }) {
  const aiSection = useRef(null)
  return (
    <main className="wd">
      <header className="wd-head">
        <p className="wd-brand"><BrandMark size={38} />{tr('바른인증식당')}</p>
        <LanguageButton full />
      </header>
      <div className="wd-hero">
        <div className="wd-copy">
          <h1>{tr('어디서 드시든,')}<br />{tr('안심되는 밥상')}</h1>
          <p className="wd-sub">{tr('정부·지자체가 지정한 식당을 모았어요. 지도에서 보고 메뉴와 위치를 확인하세요.')}</p>
          <p className="wd-count">{count}</p>
          <Button size="lg" className="wd-go" onClick={onStart}>{tr('식당 찾아보기')}<Icon name="arrow-right" size={22} /></Button>
          {!dishes && <ForeignEntry className="wd-foreign" />}
          {showLogin && (
            <section className="wd-login" aria-labelledby="wd-login-title">
              <h2 id="wd-login-title">{tr('로그인하면 식당을 저장하고 다녀온 기록을 남길 수 있어요')}</h2>
              <OAuthButtons />
            </section>
          )}
        </div>
        <div className="wd-scene"><MapScene view="40 60 660 520" dishes={dishes?.map((d) => d.dish)} /></div>
      </div>
      {dishes && <FirstTasteDesktop dishes={dishes} />}
      <ul className="wd-points">
        {points.map(({ icon, title, text }) => (
          <li key={icon}><Icon name={icon} size={28} /><div><strong>{title}</strong><p>{text}</p></div></li>
        ))}
        {ai && (
          <li>
            <Icon name="message" size={28} />
            <div>
              <strong><button type="button" onClick={() => aiSection.current.scrollIntoView({ behavior: 'smooth', block: 'center' })}>{tr('AI에게 물어보기')}<Icon name="chevron-right" size={18} /></button></strong>
              <p>{tr('먹고 싶은 걸 적으면 식당을 골라 드려요.')}</p>
            </div>
          </li>
        )}
      </ul>
      {ai && <div ref={aiSection}><AiIntroDesktop {...ai} /></div>}
      <FeaturesDesktop title={tr('이런 것도 할 수 있어요')} features={features} />
      <Button size="lg" className="wd-go wd-end" onClick={onStart}>{tr('지금 시작하기')}<Icon name="arrow-right" size={22} /></Button>
      {lounge && (
        <FeaturesDesktop title={tr('사장님이라면 라운지를 써 보세요')} sub={tr('가게를 등록하고 승인되면 쓸 수 있어요.')} features={lounge.features}>
          <Button variant="soft" size="lg" onClick={lounge.onOpen}>{tr('가게 등록하기')}</Button>
        </FeaturesDesktop>
      )}
      {legal}
    </main>
  )
}
