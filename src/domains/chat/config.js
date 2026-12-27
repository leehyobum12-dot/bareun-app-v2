// AI 서버(ai-chat 함수)와 개인정보 처리방침이 준비된 뒤에만 켠다.
// 꺼져 있으면 채팅 입력창이 아예 나오지 않고, 지도와 목록은 그대로 쓸 수 있다.
export { AI_CHAT_ENABLED as CHAT_ENABLED } from '@/core/config/env'

export const MAX_QUESTION = 200
export const STARTERS = ['연인과 데이트', '친구들과 한 끼', '부모님 모시고', '혼자 간단히', '덜 짠 국물 요리']
