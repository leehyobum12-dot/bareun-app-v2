// domains/welcome/pages/Welcome.jsx — 처음 온 손님이 가장 먼저 보는 앱 소개
// 핸드폰과 PC는 화면 구성이 달라 컴포넌트와 CSS를 따로 둔다. 여기에는 둘이 함께 쓰는 내용만 둔다
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { HEALTH_INPUT_ENABLED } from '@/core/config/env'
import { useAuth } from '@/domains/auth'
import { CHAT_ENABLED } from '@/domains/chat/config'
import { LOUNGE_FEATURES } from '@/domains/owner/components/LoungeScenes'
import { cultureOf } from '@/domains/foreign/lib/culture'
import { regionsQuery } from '@/domains/restaurant/lib/storeQueries'
import { useAppState } from '@/shared/hooks/useAppState'
import { useMediaQuery, WIDE_SCREEN } from '@/shared/hooks/useMediaQuery'
import LegalModal from '@/shared/ui/LegalModal'
import { PRIVACY_DOC, SERVICE_TERMS_DOC } from '@/shared/legal/termsContent'
import { isTranslated, lang, locale, tr } from '@/core/i18n'
import { SCENES } from '../components/FeatureDemo'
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
  // AI는 회원만 쓴다. 로그인하지 않았으면 왜 가입이 필요한지 알려 주는 로그인 화면으로 보낸다
  const { off } = useAppState() // 관리자가 꺼 둔 기능은 소개하지 않는다
  const ai = CHAT_ENABLED && off.chat === undefined ? {
    note: user ? tr('예시 화면이에요.') : tr('예시 화면이에요. AI 추천은 가입하면 쓸 수 있어요.'),
    onAsk: () => {
      if (!user) return navigate('/login', { state: { feature: 'chat' } })
      finishIntro()
      navigate('/', { state: { chat: true, fromApp: true } })
    },
  } : null
  // 외국어로 보는 손님에게는 여행에 쓰는 기능을 소개하고, 그 언어의 손님이 먼저 볼 음식을 보여 준다
  const dishes = isTranslated() ? cultureOf(lang()).dishes : null
  const points = dishes ? [
    { icon: 'shield', title: tr('정부·지자체가 지정한 식당'), text: tr('안심식당, 식품안심업소, 모범음식점, 나트륨 줄이기 실천음식점을 모았어요.') },
    { icon: 'message', title: tr('한국어로 주문하기'), text: tr('문장을 고르고 휴대폰을 보여 주세요') },
    { icon: 'navigation', title: tr('가게까지 가는 길 안내'), text: tr('자동차, 도보, 버스 길을 앱 안에서 찾아요.') },
    { icon: 'globe', title: tr('해외 한식당'), text: tr('떠나기 전에 가까운 도시의 한식당을 볼 수 있어요.') },
  ] : [
    { icon: 'shield', title: tr('정부·지자체가 지정한 식당'), text: tr('안심식당, 식품안심업소, 모범음식점, 나트륨 줄이기 실천음식점을 모았어요.') },
    { icon: 'map-pin', title: tr('내 주변을 지도에서 한눈에'), text: tr('지역, 음식, 인증으로 골라 볼 수 있어요.') },
    { icon: 'navigation', title: tr('가게까지 가는 길 안내'), text: tr('자동차, 도보, 버스 길을 앱 안에서 찾아요.') },
  ]
  const features = [
    off.group_pick === undefined && { kind: 'together', title: tr('어디서 먹을지 친구와 같이 골라요'), text: tr('식당을 골라 링크로 보내면 친구가 로그인 없이 투표해요.') },
    { kind: 'stamps', title: tr('다녀올수록 밥상이 푸짐해져요'), text: tr('가입하고 다녀온 식당을 남기면 등급이 오르고 반찬이 늘어요.') },
    {
      kind: 'health', soon: !HEALTH_INPUT_ENABLED, title: tr('내 건강에 맞지 않는 곳은 빼고 봐요'),
      text: HEALTH_INPUT_ENABLED ? tr('가입하고 건강 정보를 넣으면 피할 음식으로 확인된 식당을 빼고 보여 드려요.') : tr('건강 정보를 넣으면 피할 음식으로 확인된 식당을 빼고 보여 드리는 기능을 준비하고 있어요.'),
    },
  ].filter(Boolean).map((feature) => ({ ...feature, Scene: SCENES[feature.kind] }))
  // 라운지는 한국어로만 쓸 수 있어 다른 언어의 손님에게는 소개하지 않는다
  const lounge = !isTranslated() && off.owner === undefined ? {
    features: LOUNGE_FEATURES,
    onOpen: () => {
      if (!user) return navigate('/login', { state: { feature: 'owner' } })
      finishIntro()
      navigate('/owner')
    },
  } : null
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
      <View dishes={dishes} points={points} count={count} legal={legal} ai={ai} features={features} lounge={lounge} showLogin={!user} onStart={start} />
      {openDoc && <LegalModal doc={openDoc} onClose={() => setOpenDoc(null)} />}
    </>
  )
}
