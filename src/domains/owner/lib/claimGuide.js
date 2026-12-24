// src/domains/owner/lib/claimGuide.js — 우리 가게 찾기에서 미리 알려 주는 순서와 서류.
// StoreRegistration이 실제로 받는 것과 같아야 한다. 그 화면을 고치면 여기도 고친다
export const CLAIM_STEPS = [
  ['가게 찾기', '이름이나 주소로 찾아요'],
  ['서류 제출', '사진을 찍어 올려요'],
  ['심사', '영업일 1~2일 걸려요'],
]

export const CLAIM_DOCS = [
  ['사업자등록번호', '숫자 10자리'],
  ['사업자등록증 사진', 'PDF가 아닌 사진, 10MB까지'],
  ['인증 증명서 사진', '새 가게로 등록하거나 인증 마크를 더할 때만'],
]
