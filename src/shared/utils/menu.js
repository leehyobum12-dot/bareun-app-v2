// shared/utils/menu.js — 대표 메뉴 글자('갈비탕,설렁탕, 도가니탕')를 메뉴 이름 목록으로 나눈다

/** 괄호 안의 쉼표는 메뉴를 나누는 쉼표가 아니다: '모둠회(광어, 우럭)' */
export const menuList = (value) =>
  [...new Set(String(value ?? '').split(/,(?![^(]*\))/).map((m) => m.trim()).filter(Boolean))]


/** 글자가 차지하는 폭. 한글과 한자는 1, 로마자·숫자·빈칸은 절반쯤 */
const widthOf = (name) => [...name].reduce((sum, ch) => sum + (ch.charCodeAt(0) < 0x2e80 ? 0.55 : 1), 0)

/** 이름표의 안쪽 여백과 사이 간격이 차지하는 폭 */
const TAG_GAP = 1.6

/**
 * 좁은 칸에 이름이 잘리지 않게 온전히 들어가는 메뉴만 고르고, 나머지는 개수로 알린다.
 * 첫 메뉴는 길어도 늘 보여 준다
 * @param {string[]} names 메뉴 이름
 * @param {number} room 한글 몇 글자가 들어가는 칸인지
 */
export function previewMenus(names, room) {
  let used = 0
  const over = names.findIndex((name, i) => {
    used += widthOf(name) + TAG_GAP
    return i > 0 && used > room
  })
  const shown = over < 0 ? names : names.slice(0, over)
  return { shown, rest: names.length - shown.length }
}
