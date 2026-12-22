// AI 서버(ai-chat 함수)와 개인정보 처리방침이 준비된 뒤에만 켠다.
// 꺼져 있으면 채팅 입력창이 아예 나오지 않고, 지도와 목록은 그대로 쓸 수 있다.
export const CHAT_ENABLED = import.meta.env.VITE_AI_CHAT_ENABLED === 'true'

export const MAX_QUESTION = 200
export const STARTERS = ['덜 짠 국물 요리', '부모님과 가기 좋은 한식', '속이 편한 메뉴']
