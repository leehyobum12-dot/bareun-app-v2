// 핸드폰의 앱 소개: 위는 그림과 소개, 아래에 시작과 로그인 단추를 붙여 둔다
import { useRef } from 'react'
import OAuthButtons from '@/domains/auth/components/OAuthButtons'
import BrandMark from '@/shared/ui/BrandMark'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import LanguageButton, { ForeignEntry } from '@/shared/ui/LanguageButton'
import { tr } from '@/core/i18n'
import MapScene from '../MapScene'
import FirstTasteMobile from './FirstTasteMobile'
import AiIntroMobile from './AiIntroMobile'
import FeaturesMobile from './FeaturesMobile'
import './welcome.mobile.css'

export default function WelcomeMobile({ dishes, points, count, legal, ai, features, lounge, showLogin, onStart }) {
  const more = useRef(null)
  return (
    <main className="wm">
      <header className="wm-head">
        <p className="wm-brand"><BrandMark size={30} /><span>{tr('바른인증식당')}</span></p>
        <LanguageButton full />
      </header>
      <div className="wm-scene"><MapScene view="60 150 600 330" dishes={dishes?.map((d) => d.dish)} /></div>
      <div className="wm-body">
        <h1>{tr('어디서 드시든,')}<br />{tr('안심되는 밥상')}</h1>
        <p className="wm-count">{count}</p>
        {dishes ? <FirstTasteMobile dishes={dishes} /> : <ForeignEntry className="wm-foreign" />}
        <button type="button" className="wm-more" onClick={() => more.current.scrollIntoView({ behavior: 'smooth' })}>{tr('움직이는 그림으로 더 보기')}<Icon name="chevron-right" size={18} /></button>
        <ul className="wm-points">
          {points.map(({ icon, title, text }) => (
            <li key={icon}><Icon name={icon} size={24} /><div><strong>{title}</strong><p>{text}</p></div></li>
          ))}
        </ul>
        <div ref={more} className="wm-demos">
          {ai && <AiIntroMobile {...ai} />}
          <FeaturesMobile title={tr('이런 것도 할 수 있어요')} features={features} />
          {lounge && (
            <FeaturesMobile title={tr('사장님이라면 라운지를 써 보세요')} sub={tr('가게를 등록하고 승인되면 쓸 수 있어요.')} features={lounge.features}>
              <Button variant="soft" size="lg" block onClick={lounge.onOpen}>{tr('가게 등록하기')}</Button>
            </FeaturesMobile>
          )}
        </div>
        {legal}
      </div>
      <div className="wm-start">
        <Button size="lg" block onClick={onStart}>{tr('식당 찾아보기')}</Button>
        {showLogin && <OAuthButtons short />}
      </div>
    </main>
  )
}
