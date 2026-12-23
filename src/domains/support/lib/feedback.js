// 신고와 문의의 종류. 이름만 여기 있고, 받을 수 있는 값은 DB의 send_feedback이 다시 확인한다
export const KIND_NAMES = { report: '식당 정보', rights: '권리 침해', inquiry: '문의' }

export const REASONS = {
  report: [
    ['closed', '문을 닫았어요'], ['phone', '전화번호가 달라요'], ['hours', '영업시간이 달라요'], ['menu', '메뉴가 달라요'],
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
