// domains/welcome/pages/Welcome.jsx — 처음 온 손님이 가장 먼저 보는 앱 소개
// 핸드폰과 PC는 화면 구성이 달라 컴포넌트와 CSS를 따로 둔다. 여기에는 둘이 함께 쓰는 내용만 둔다
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import { regionsQuery } from '@/domains/restaurant/lib/storeQueries'
import { useMediaQuery, WIDE_SCREEN } from '@/shared/hooks/useMediaQuery'
import LegalModal from '@/shared/ui/LegalModal'
import { PRIVACY_DOC, SERVICE_TERMS_DOC } from '@/shared/legal/termsContent'
import { locale, tr } from '@/core/i18n'
import { finishIntro } from '../lib/intro'
import WelcomeDesktop from '../components/desktop/WelcomeDesktop'
import WelcomeMobile from '../components/mobile/WelcomeMobile'

export default function Welcome({ onStart }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const wide = useMediaQuery(WIDE_SCREEN)
  const [openDoc, setOpenDoc] = useState(null)
  const { data: regions } = useQuery(regionsQuery)
  const total = regions?.reduce((sum, r) => sum + r.count, 0)

  const start = () => {
    finishIntro()
    if (onStart) onStart()
    else navigate('/')
  }
  const points = [
    { icon: 'shield', title: tr('정부·지자체가 지정한 식당'), text: tr('안심식당, 식품안심업소, 모범음식점, 나트륨 줄이기 실천음식점을 모았어요.') },
    { icon: 'map-pin', title: tr('내 주변을 지도에서 한눈에'), text: tr('지역, 음식, 인증으로 골라 볼 수 있어요.') },
    { icon: 'navigation', title: tr('가게까지 가는 길 안내'), text: tr('자동차, 도보, 버스 길을 앱 안에서 찾아요.') },
  ]
  const legal = (
    <p className="wc-legal">
      <button type="button" onClick={() => setOpenDoc(SERVICE_TERMS_DOC)}>{tr('이용약관')}</button>
      <button type="button" onClick={() => setOpenDoc(PRIVACY_DOC)}>{tr('개인정보처리방침')}</button>
    </p>
  )
  const count = total ? tr('전국 인증 식당 {count}곳', { count: total.toLocaleString(locale()) }) : null
  const View = wide ? WelcomeDesktop : WelcomeMobile
  return (
    <>
      <View points={points} count={count} legal={legal} showLogin={!user} onStart={start} />
      {openDoc && <LegalModal doc={openDoc} onClose={() => setOpenDoc(null)} />}
    </>
  )
}
