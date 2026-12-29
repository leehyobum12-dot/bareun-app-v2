// 신고와 문의의 종류. 이름만 여기 있고, 받을 수 있는 값은 DB의 send_feedback이 다시 확인한다
import { PHONE } from '../../../core/security/validators.js'
import { formatPhoneNumber } from '../../../core/utils/formatters.js'

export const KIND_NAMES = { report: '식당 정보', rights: '권리 침해', inquiry: '문의' }

export const REASONS = {
  report: [
    ['closed', '문을 닫았어요'], ['phone', '전화번호가 달라요'], ['phone_off', '전화번호를 지워 주세요'], ['hours', '영업시간이 달라요'], ['menu', '메뉴가 달라요'],
    ['location', '위치가 달라요'], ['cert', '인증이 달라요'], ['etc', '그 밖의 내용'],
  ],
  rights: [
    ['copyright', '저작권 (사진 · 글)'], ['portrait', '초상권 (얼굴)'], ['trademark', '상표 · 상호'], ['defamation', '명예훼손'], ['etc', '그 밖의 권리'],
  ],
  inquiry: [
    ['use', '이용 방법'], ['error', '오류 신고'], ['store', '가게 등록 · 사장님'], ['privacy', '개인정보'], ['etc', '그 밖의 문의'],
  ],
}
export const reasonName = (kind, reason) => REASONS[kind]?.find(([key]) => key === reason)?.[1] ?? reason
export const STATUS_NAMES = { open: '확인 중', done: '처리됨', rejected: '반영하지 않음' }
export const MAX_BODY = 1000

export const isPhoneReport = (f) => f.kind === 'report' && (f.reason === 'phone' || f.reason === 'phone_off')

/** 신고 글에 적힌 새 번호. '옛 번호에서 새 번호로'처럼 적기도 해서 옛 번호가 아닌 것 중 마지막을 고른다 */
export function newPhoneIn(body, oldPhone) {
  const digits = (v) => String(v ?? '').replace(/\D/g, '')
  const found = [...String(body ?? '').matchAll(/(?:^|\D)(0\d{1,3}[- ]?\d{3,4}[- ]?\d{4}|1[568]\d{2}[- ]?\d{4})(?!\d)/g)]
    .map((m) => formatPhoneNumber(m[1])).filter((v) => PHONE.test(v) && digits(v) !== digits(oldPhone))
  return found.at(-1) ?? ''
}

/** 이용약관에 적힌 문의 주소. 로그인할 수 없는 사람에게 알려 준다 */
export const EMAIL = 'leehyobum12@gmail.com'
