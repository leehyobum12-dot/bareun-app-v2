// 핸드폰의 앱 소개: 위는 그림과 소개, 아래에 시작과 로그인 단추를 붙여 둔다
import OAuthButtons from '@/domains/auth/components/OAuthButtons'
import BrandMark from '@/shared/ui/BrandMark'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import LanguageButton from '@/shared/ui/LanguageButton'
import { tr } from '@/core/i18n'
import MapScene from '../MapScene'
import AiIntroMobile from './AiIntroMobile'
import './welcome.mobile.css'

export default function WelcomeMobile({ points, count, legal, ai, showLogin, onStart }) {
  return (
    <main className="wm">
      <header className="wm-head">
        <p className="wm-brand"><BrandMark size={30} /><span>{tr('바른인증식당')}</span></p>
        <LanguageButton full />
      </header>
      <div className="wm-scene"><MapScene view="60 150 600 330" /></div>
      <div className="wm-body">
        <h1>{tr('어디서 드시든,')}<br />{tr('안심되는 밥상')}</h1>
        <p className="wm-count">{count}</p>
        <ul className="wm-points">
          {points.map(({ icon, title, text }) => (
            <li key={icon}><Icon name={icon} size={24} /><div><strong>{title}</strong><p>{text}</p></div></li>
          ))}
        </ul>
        {ai && <AiIntroMobile {...ai} />}
        {legal}
      </div>
      <div className="wm-start">
        <Button size="lg" block onClick={onStart}>{tr('식당 찾아보기')}</Button>
        {showLogin && <OAuthButtons short />}
      </div>
    </main>
  )
}
