// 식당 관리, 작업 기록, 할 일에서 함께 쓰는 이름
import { parseCerts } from '@/shared/utils/certs'
import { OWNER_FEED_ENABLED } from '@/core/config/env'
import { count } from './usageFormat'

export const FIELD_NAMES = {
  store_name: '가게 이름', biz_type: '업종', phone: '전화번호', naver_url: '예약 주소', open_time: '여는 시간', close_time: '닫는 시간',
  closed_days: '휴무일', main_menu: '대표 메뉴', est_sodium_mg: '나트륨', is_measurable: '나트륨 실측', avoid_tags: '피할 음식', certs: '인증',
  road_name: '도로명 주소', lot_num: '지번 주소', region: '지역', si: '시', emd: '읍면동', lat: '위도', lng: '경도',
  is_closed: '숨김', is_verified: '공개 확인',
}

export function fieldText(key, value) {
  if (key === 'certs') return parseCerts(value).join(', ') || '없음'
  if (Array.isArray(value)) return value.join(', ') || '없음'
  if (value === null || value === undefined || value === '') return '없음'
  if (typeof value === 'boolean') return value ? '예' : '아니오'
  if (key.endsWith('_time')) return value.slice(0, 5)
  if (key === 'est_sodium_mg') return `${count(value)}mg`
  return String(value)
}

export const ACTIONS = {
  store_edit: '식당 정보 고침', store_hide: '식당 숨김', store_show: '식당 다시 보임', store_undo: '되돌림', store_phone_hide: '신고된 번호 가림', store_auto_fill: '공공자료로 저절로 채움',
  review_approved: '서류 승인', review_rejected: '서류 반려', feedback_done: '신고 · 문의 처리', feedback_rejected: '신고 · 문의 반영 안 함',
  notice_add: '공지 올림', notice_end: '공지 내림', news_hide: '사장님 소식 숨김', news_show: '사장님 소식 다시 보임', event_hide: '사장님 행사 숨김', event_show: '사장님 행사 다시 보임', tip_hide: '손님이 알려 준 메뉴 숨김', tip_show: '손님이 알려 준 메뉴 다시 보임', hour_tip_hide: '손님이 알려 준 영업시간 숨김', hour_tip_show: '손님이 알려 준 영업시간 다시 보임', switch_on: '기능 켬', switch_off: '기능 끔',
  local_show: '추천 식당 소개', local_hide: '추천 식당 내림', local_auto_show: '추천 식당 저절로 소개', local_auto_hide: '행정처분이 나와 저절로 내림', local_menu: '추천 식당 대표 메뉴 고침', local_data: '영업 자료 올림', chore: '정기 점검', security_ok: '보안 변화 확인', session_end: '다른 곳 로그아웃',
  market_open: '가게 물건 거래 열기', market_close: '가게 물건 거래 닫기', market_hide: '거래 글 가림', market_show: '거래 글 다시 보임', market_remove: '거래 글 지움', market_keep: '거래 글 그대로 둠', market_ban: '거래 이용 멈춤', market_unban: '거래 이용 풀기',
  talk_open: '사장님 이야기 열기', talk_close: '사장님 이야기 닫기', talk_check_on: '사장님 글 먼저 확인 켜기', talk_check_off: '사장님 글 먼저 확인 끄기', talk_write: '읽을거리 올림', talk_hide: '사장님 글 가림', talk_show: '사장님 글 보이게 함', talk_remove: '사장님 글 지움', talk_keep: '사장님 글 그대로 둠', talk_ban: '사장님 글쓰기 멈춤', talk_unban: '사장님 글쓰기 풀기',
  friend_open: '친구 열기', friend_chat_open: '친구와 채팅 열기', friend_close: '친구와 채팅 닫기', friend_ban: '친구 이용 멈춤', friend_unban: '친구 이용 풀기', friend_keep: '친구 신고 확인(제한 없음)',
  member_block: '회원 이용 멈춤', member_unblock: '회원 이용 풀기',
}
/** 보안 자동 점검이 찾은 것: [새로 생겼을 때, 무슨 뜻인지, 없어졌을 때] (security_watch.sql) */
export const SECURITY_KINDS = {
  enter: ['처음 보는 곳에서 관리자 화면에 들어왔어요', '새 기기나 새 인터넷에서 처음 들어오면 나와요.'],
  admin: ['관리자 계정이 새로 생겼어요', '이 계정은 모든 관리자 기능을 쓸 수 있어요.'],
  factor: ['인증 기기가 새로 등록됐어요', '이 기기의 번호로 관리자 화면에 들어올 수 있어요.', '인증 기기가 지워졌어요'],
  open_table: ['보호 장치가 없는 DB 표가 생겼어요', '회원이 남의 정보를 볼 수 있을지도 몰라요.'],
  open_bucket: ['누구나 볼 수 있는 파일 보관함이 생겼어요', '주소를 아는 사람은 누구나 파일을 열 수 있어요.'],
  guard: ['DB를 지키는 장치가 바뀌었어요', '잘못된 저장이나 삭제를 막던 장치예요.', 'DB를 지키는 장치가 꺼졌어요'],
  core: ['관리자인지 확인하는 방법이 바뀌었어요', '관리자가 아닌 사람이 들어올 수 있을지도 몰라요.'],
  anon_table: ['로그인하지 않아도 쓸 수 있는 자료가 늘었어요', '일부러 공개한 자료가 맞는지 보세요.'],
  anon_function: ['로그인하지 않아도 쓸 수 있는 기능이 늘었어요', '일부러 공개한 기능이 맞는지 보세요.'],
  member_table: ['회원이 쓸 수 있는 자료가 늘었어요', '새 기능을 더하면 나올 수 있어요.'],
  member_function: ['회원이 쓸 수 있는 기능이 늘었어요', '새 기능을 더하면 나올 수 있어요.'],
  policy: ['자료를 볼 수 있는 규칙이 바뀌었어요', '새 기능을 더하면 나올 수 있어요.'],
}
/** 개인정보 조회 기록 (access_log) */
export const ACCESS_ACTIONS = {
  enter: '관리자 화면에 들어옴', reviews: '심사 목록 봄', review: '대표자 · 확인 내용 봄', doc: '서류 사진 열기', docs_clear: '심사 끝난 서류 지우기', feedback: '신고 · 문의 봄', members: '회원 목록 봄', talk: '사장님 이야기 봄', friends: '친구 신고 봄',
}
export const UNDOABLE = ['store_edit', 'store_hide', 'store_show', 'store_auto_fill']

export const SWITCHES = [
  ['chat', 'AI 채팅', '무료 한도를 다 썼거나 답이 이상할 때 끕니다. 지도와 목록은 그대로 쓸 수 있어요.'],
  ['owner', '가게 등록 신청', '심사할 사람이 없을 때 새 신청을 잠시 막습니다. 이미 받은 신청은 그대로 남아요.'],
  ['local', '식당 추천 받기', '광고로 의심되는 추천이 몰릴 때 잠시 막습니다. 이미 소개한 식당은 그대로 보여요.'],
  ['hour_tip', '영업시간과 쉬는 날 받기', '장난으로 누른 답이 몰릴 때 잠시 막습니다. 이미 받은 것은 그대로 보여요.'],
  ['menu_tip', '메뉴와 가격 받기', '장난으로 적은 메뉴가 몰릴 때 잠시 막습니다. 이미 받은 것은 그대로 보여요.'],
  ['group_pick', '같이 고르기', '투표를 장난으로 많이 만들 때 잠시 막습니다. 이미 만든 투표는 결과만 볼 수 있어요.'],
  ...(OWNER_FEED_ENABLED ? [['feed', '사장님 소식과 팔로우', '끄면 팔로우 단추와 팔로우한 사장님 화면이 사라지고 새 소식을 사진과 함께 올릴 수 없어요. 이미 한 팔로우는 그대로 남아요.']] : []),
  ['feedback', '신고 · 문의', '장난 신고가 몰릴 때 잠시 막습니다.'],
]

/** 사람이 정기적으로 할 일. days마다 한 번 */
export const CHORES = [
  { key: 'stores', days: 7, name: '식당 정보 채우기', why: '전화번호나 영업시간이 비어 있는 식당을 몇 곳씩 채우면 손님이 헛걸음하지 않아요.', to: '/admin/places?filter=no_phone', go: '전화번호 없는 식당' },
  { key: 'backup', days: 30, name: '백업 확인', why: '백업하는 PC의 백업 폴더에서 members와 stores에 어제나 오늘 날짜 파일이 있는지 봅니다. 그다음 PowerShell에서 python src/scripts/backup.py check를 실행해 모두 정상인지 확인하세요. 복구 열쇠는 채팅에 붙이지 마세요.' },
  { key: 'admins', days: 30, name: '관리자 계정 확인', why: 'Supabase, Vercel, Cloudflare, GitHub, 카카오, 구글에 두 단계 인증이 켜져 있고 모르는 사람이 없는지 봅니다.' },
  { key: 'access', days: 30, name: '접속기록 점검', why: '개인정보를 열어 본 기록에 모르는 곳이나 내가 하지 않은 일이 없는지 봅니다. 이상하면 보안에서 다른 기기를 모두 로그아웃하세요. 법에서 정한 점검입니다.', to: '/admin/security?view=access', go: '조회 기록 보기' },
  { key: 'policy', days: 90, name: '처리방침 확인', why: '새로 모으는 정보나 새로 쓰는 회사가 생겼는데 개인정보처리방침에 빠진 것이 없는지 봅니다.' },
]

/** 작업 기록의 제목. 이름 대신 열쇠말로 저장된 것을 바꿔 보여 준다 */
export const logTitle = ({ action, title }) =>
  action.startsWith('switch') ? SWITCHES.find(([key]) => key === title)?.[1] ?? title
    : action === 'chore' ? CHORES.find((c) => c.key === title)?.name ?? title
      : title
