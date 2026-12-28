// domains/auth/lib/memberFeature.js — 가입해야 쓸 수 있는 기능과, 로그인한 뒤 그 기능으로 돌려보내기
//
// 지도·목록·가게 상세는 누구나 본다. 아래 기능만 로그인 화면을 거친다.
// 로그인은 바깥 사이트(카카오·구글)를 다녀오므로 무엇을 하려던 중이었는지 탭 저장소에 적어 둔다.
// 주소가 아니라 이름(과 저장하려던 가게나 받은 초대의 번호)만 저장해, 저장된 값으로 다른 곳에 보내질 수 없다.

import { HEALTH_INPUT_ENABLED } from '@/core/config/env'

export const MEMBER_FEATURES = {
  chat: {
    to: '/', state: { chat: true },
    title: ['AI 채팅은', '회원만 쓸 수 있어요'],
    sub: '가입하면 드시고 싶은 음식을 적기만 해도 AI가 정부·지자체 지정 식당 중에서 골라 드려요.',
  },
  health: {
    to: '/health/step1',
    title: ['건강 정보를 넣으려면', '가입이 필요해요'],
    sub: '혈압·당뇨·신장 건강을 알려 주시면 피할 음식으로 확인된 식당은 빼고 보여 드려요. 음식 정보는 확인되는 식당부터 반영하고 있어요.',
  },
  save: {
    to: '/', store: '/r/',
    title: ['저장과 다녀온 기록은', '회원만 쓸 수 있어요'],
    sub: '가입하면 식당을 저장해 두고 인증이나 영업시간이 바뀔 때 알림을 받으실 수 있어요. 다녀온 식당마다 밥도장도 찍어 드려요.',
  },
  follow: {
    to: '/', store: '/r/',
    title: ['사장님 팔로우는', '회원만 할 수 있어요'],
    sub: '가입하면 좋아하는 가게의 새 소식을 한곳에서 보실 수 있어요. 누가 팔로우했는지는 사장님에게 보이지 않아요.',
  },
  following: {
    to: '/following',
    title: ['팔로우한 사장님은', '회원만 볼 수 있어요'],
    sub: '가입하면 좋아하는 가게의 새 소식을 한곳에서 보실 수 있어요. 누가 팔로우했는지는 사장님에게 보이지 않아요.',
  },
  tip: {
    to: '/', store: '/r/',
    title: ['메뉴와 가격은', '회원만 알려 줄 수 있어요'],
    sub: '장난으로 적은 가격을 막으려고 회원에게만 받아요. 알려 준 회원이 누구인지는 다른 손님에게 보이지 않아요.',
  },
  hours: {
    to: '/', store: '/r/',
    title: ['영업시간과 쉬는 날은', '회원만 알려 줄 수 있어요'],
    sub: '장난으로 적은 것을 막으려고 회원에게만 받아요. 알려 준 회원이 누구인지는 다른 손님에게 보이지 않아요.',
  },
  local: {
    to: '/local/new', store: '/local/',
    title: ['식당 추천은', '회원만 할 수 있어요'],
    sub: '광고 글을 막으려고 회원의 추천만 받아요. 추천한 회원이 누구인지는 다른 손님에게 보이지 않아요.',
  },
  stamps: {
    to: '/stamps',
    title: ['내 밥도장은', '회원만 볼 수 있어요'],
    sub: '가입하면 저장한 식당과 다녀온 기록을 한곳에서 보실 수 있어요.',
  },
  diary: {
    to: '/diary',
    title: ['밥 일기는', '회원만 쓸 수 있어요'],
    sub: '가입하면 다녀온 식당을 달력으로 모아 보고 그날의 한 줄을 남기실 수 있어요.',
  },
  saved: {
    to: '/saved',
    title: ['저장한 식당은', '회원만 볼 수 있어요'],
    sub: '가입하면 저장한 식당과 다녀온 기록을 한곳에서 보실 수 있어요.',
  },
  owner: {
    to: '/owner',
    title: ['가게를 등록하려면', '가입이 필요해요'],
    sub: '가입한 뒤 우리 가게를 찾아 연동하거나 새로 등록하실 수 있어요.',
  },
  friends: {
    to: '/friends',
    title: ['친구는', '회원만 쓸 수 있어요'],
    sub: '가입하면 아는 사람을 초대해 같이 갈 식당을 주고받으실 수 있어요.',
  },
  invite: {
    to: '/friends', store: '/friends/invite/',
    title: ['친구 초대를', '받으셨어요'],
    sub: '로그인하면 누가 보냈는지 보고, 친구가 될지 고르실 수 있어요. 카카오와 구글 어느 쪽이든 괜찮아요.',
  },
  mypage: {
    to: '/mypage',
    title: ['알림과 내 정보는', '회원만 볼 수 있어요'],
    sub: HEALTH_INPUT_ENABLED ? '가입하면 알림을 받고 건강 정보와 가게를 한곳에서 관리하실 수 있어요.' : '가입하면 알림을 받고 가게를 한곳에서 관리하실 수 있어요.',
  },
  help: {
    to: '/help',
    title: ['문의를 남기려면', '로그인이 필요해요'],
    sub: '답변을 앱 알림으로 보내 드려요. 로그인하지 않아도 식당 정보 신고와 권리 침해 신고는 할 수 있어요.',
  },
}

const KEY = 'after-login'
const STORE_KEY = 'after-login-store'

/** 주소가 어느 기능의 화면인지. 관리자·약관처럼 해당이 없으면 undefined */
export const featureOfPath = (pathname) =>
  ({ ...(HEALTH_INPUT_ENABLED && { health: 'health' }), owner: 'owner', mypage: 'mypage', alerts: 'mypage', stamps: 'stamps', diary: 'diary', saved: 'saved', following: 'following', local: 'local', friends: 'friends' })[pathname.split('/')[1]]

// 저장소를 막아 둔 브라우저에서도 로그인은 되어야 하므로 실패는 넘어간다
export function rememberFeature(name, storeId) {
  try {
    if (name && storeId) sessionStorage.setItem(STORE_KEY, storeId)
    else sessionStorage.removeItem(STORE_KEY)
    if (name) sessionStorage.setItem(KEY, name)
    else sessionStorage.removeItem(KEY)
  } catch { /* 로그인 뒤 홈으로 간다 */ }
}

export function rememberedFeature() {
  try {
    const name = sessionStorage.getItem(KEY)
    return name && Object.keys(MEMBER_FEATURES).includes(name) ? name : null
  } catch {
    return null
  }
}

/** 저장하려던 가게나 받은 초대의 번호. 다른 모양이면 null */
export function rememberedStore() {
  try {
    const id = sessionStorage.getItem(STORE_KEY)
    return /^(\d{1,15}|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.test(id ?? '') ? id : null
  } catch {
    return null
  }
}
