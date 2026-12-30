// domains/foreign/lib/order.js — 한국어 주문 카드의 문장. 직원에게는 한국어로, 손님에게는 고른 언어로 보인다

/** 카드에 한 번에 보이는 문장 수. 넘으면 먼저 고른 것부터 빠진다 */
export const MOST = 4

export const PHRASES = [
  '이거 하나 주세요.',
  '이거 두 개 주세요.',
  '안 맵게 해 주세요.',
  '덜 짜게 해 주세요.',
  '고기는 빼 주세요.',
  '돼지고기가 들어가나요?',
  '소고기가 들어가나요?',
  '물 좀 주세요.',
  '따뜻한 물 주세요.',
  '반찬 좀 더 주세요.',
  '한 명이에요. 1인분도 되나요?',
  '카드로 계산할 수 있나요?',
]

/** 누르면 넣고, 다시 누르면 뺀다 */
export const toggle = (chosen, phrase) =>
  (chosen.includes(phrase) ? chosen.filter((p) => p !== phrase) : [...chosen, phrase].slice(-MOST))
