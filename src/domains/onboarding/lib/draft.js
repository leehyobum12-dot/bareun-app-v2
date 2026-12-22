// src/domains/onboarding/lib/draft.js
//
// 건강정보 1단계에서 고른 질환을 저장 전까지 기억한다.
// 2단계에서 뒤로 돌아와도 선택이 남게 하기 위한 것으로,
// 민감정보라 브라우저 저장소에는 쓰지 않고 메모리에만 둔다.

let draft = null

export const getDiseaseDraft = (userId) => (draft?.userId === userId ? draft.diseases : null)
export const setDiseaseDraft = (userId, diseases) => { draft = { userId, diseases } }
export const clearDiseaseDraft = () => { draft = null }
