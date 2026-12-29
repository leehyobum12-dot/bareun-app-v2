// domains/foreign/lib/culture.js — 고른 언어에 따라 외국인 화면에서 먼저 보여 줄 음식, 식당 예절, 주문 문장
//
// - 언어는 나라와 같지 않다(영어, 중국어 번체). 그래서 국기나 나라 이름을 쓰지 않는다. 음식, 문장, 예절의 내용과 순서만 다르고 기능은 모두 같다.
// - 음식 순서의 근거: 와우패스 2025년 결제(일본 · 북미는 고기구이, 대만 · 홍콩은 장어, 중국은 국밥, 전체 1위는 치킨. 헤럴드경제 2026-03-17),
//   크리에이트립 2023년 거래(일본은 한정식, 중화권은 고기구이와 분식, 서양권은 치킨과 분식. 여행신문 2024-02-22).
//   베트남은 나라별 자료를 찾지 못해 전체에서 많이 찾는 음식으로 어림했다. 자료가 생기면 여기서 고친다.
// - 많이 찾는 간장게장은 날것이고 짜서 이 앱의 취지와 맞지 않아 넣지 않는다.
import { FOODS } from '../../restaurant/constants.js'

/** name과 note는 화면 글자의 열쇠, dish는 그림, food는 식당을 고를 때 쓰는 음식 종류 */
const DISHES = {
  bbq: { name: '삼겹살', dish: 'meat', food: '고기', note: '돼지고기를 상에서 구워 채소에 싸 먹어요' },
  table: { name: '한정식', dish: 'rice', food: '밥·백반', note: '밥과 여러 반찬이 한 상에 나와요' },
  chickenPot: { name: '닭한마리', dish: 'soup', food: '국밥·탕·면', note: '닭을 통째로 끓여 나눠 먹어요' },
  gukbap: { name: '국밥', dish: 'soup', food: '국밥·탕·면', note: '따뜻한 국에 밥을 말아 먹어요' },
  eel: { name: '장어구이', dish: 'fish', food: '회·해산물', note: '구운 장어를 채소에 싸 먹어요' },
  chicken: { name: '치킨', dish: 'chicken', food: '치킨·피자·버거', note: '바삭하게 튀긴 닭을 나눠 먹어요' },
  bibimbap: { name: '비빔밥', dish: 'rice', food: '밥·백반', note: '밥과 채소를 비벼 먹어요' },
  noodles: { name: '칼국수', dish: 'noodle', food: '국밥·탕·면', note: '따뜻한 국물 국수' },
  tteokbokki: { name: '떡볶이', dish: 'snack', food: '분식', note: '매콤한 떡 요리' },
}

const TIPS = {
  bowl: { icon: 'utensils', text: '밥그릇은 들지 않고 상에 둔 채 숟가락으로 먹어요.' },
  two: { icon: 'users', text: '고기구이와 전골은 2인분부터 받는 곳이 많아요. 혼자라면 먼저 물어보세요.' },
  sides: { icon: 'plus', text: '기본 반찬은 대개 무료이고 더 달라고 할 수 있어요.' },
  water: { icon: 'info', text: '물은 찬물이 나올 때가 많아요. 따뜻한 물은 직원에게 부탁하세요.' },
  tipping: { icon: 'info', text: '팁은 주지 않아도 돼요.' },
  call: { icon: 'bell', text: '직원은 상에 있는 벨을 눌러 불러요. 벨이 없으면 손을 살짝 들어 주세요.' },
}

/** dishes의 첫 음식을 크게 보여 준다. phrases는 주문 카드에서 앞에 놓을 문장 */
const CULTURES = {
  en: { dishes: ['bbq', 'chicken', 'tteokbokki', 'bibimbap'], tips: ['tipping', 'call', 'sides'], phrases: ['돼지고기가 들어가나요?', '고기는 빼 주세요.'] },
  ja: { dishes: ['bbq', 'table', 'chickenPot', 'noodles'], tips: ['bowl', 'two', 'sides'], phrases: ['한 명이에요. 1인분도 되나요?', '안 맵게 해 주세요.'] },
  'zh-CN': { dishes: ['gukbap', 'chicken', 'bbq', 'bibimbap'], tips: ['bowl', 'water', 'sides'], phrases: ['따뜻한 물 주세요.', '안 맵게 해 주세요.'] },
  'zh-TW': { dishes: ['eel', 'bbq', 'tteokbokki', 'bibimbap'], tips: ['bowl', 'two', 'sides'], phrases: ['소고기가 들어가나요?', '고기는 빼 주세요.'] },
  vi: { dishes: ['chicken', 'gukbap', 'bibimbap', 'tteokbokki'], tips: ['bowl', 'call', 'sides'], phrases: ['안 맵게 해 주세요.', '돼지고기가 들어가나요?'] },
}

const FOODS_SHOWN = 4

/** 그 언어의 화면 구성. 모르는 언어는 영어와 같다 */
export function cultureOf(language) {
  const { dishes, tips, phrases } = CULTURES[language] ?? CULTURES.en
  const chosen = dishes.map((key) => DISHES[key])
  const names = [...new Set([...chosen.map((d) => d.food), ...FOODS.map((f) => f.name)])].slice(0, FOODS_SHOWN)
  return { dishes: chosen, tips: tips.map((key) => TIPS[key]), phrases, foods: names.map((name) => FOODS.find((f) => f.name === name)) }
}

/** 먼저 쓸 문장을 앞에 두고 나머지는 원래 순서대로. 첫 문장(이거 하나 주세요)은 늘 맨 앞이다 */
export const orderPhrases = (all, first) => [all[0], ...first, ...all.slice(1).filter((p) => !first.includes(p))]
