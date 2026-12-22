// 판매자 정보. 전자상거래법에 따라 결제 화면에 보여야 하며, 모두 채우기 전에는 실제 결제가 열리지 않는다.
// 사업자등록증과 글자까지 똑같이 적는다. 공개되는 정보만 적는다.
export const BUSINESS_INFO = {
  name: '',              // 상호
  owner: '',             // 대표자
  address: '',           // 사업장 주소
  phone: '',             // 전화번호
  email: '',             // 이메일
  bizNumber: '',         // 사업자등록번호
  mailOrderNumber: '',   // 통신판매업 신고번호 (면제 대상이면 '신고 면제(간이과세자)'처럼 적는다)
  salesStart: '',        // 이용권 약관과 처리방침 항목의 시행일. 예: '2027년 2월 1일'. 기존 회원에게 미리 알린 날짜로 적는다
}

export const BUSINESS_READY = Object.values(BUSINESS_INFO).every(Boolean)
