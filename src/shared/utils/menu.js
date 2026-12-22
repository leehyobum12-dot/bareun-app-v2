// shared/utils/menu.js — 대표 메뉴 글자('갈비탕,설렁탕, 도가니탕')를 메뉴 이름 목록으로 나눈다

/** 괄호 안의 쉼표는 메뉴를 나누는 쉼표가 아니다: '모둠회(광어, 우럭)' */
export const menuList = (value) =>
  [...new Set(String(value ?? '').split(/,(?![^(]*\))/).map((m) => m.trim()).filter(Boolean))]
