// src/core/i18n/index.js — 한국어(기본)와 영어
//
// - 화면 글자는 한국어로 쓰고 tr()로 감싼다. 영어는 en/messages.js에서 한국어 문장으로 찾고, 없으면 한국어가 그대로 나온다.
//   번역이 빠졌는지는 i18n.test.js가 확인한다.
// - 영어 자료는 영어를 고른 사람만 받는다. 한국어로 쓰는 사람의 첫 화면은 느려지지 않는다.
// - DB 값(업종, 동네, 질환 이름)은 한국어 그대로 저장하고 비교한다. 번역은 화면에 그릴 때만 한다.
// - 사장님과 관리자 화면은 한국어만 있다. 두 언어가 섞이지 않게 그 화면에서는 늘 한국어를 쓴다.
import { createElement, Fragment, useSyncExternalStore } from 'react'

const KEY = 'lang'
const LANGS = ['ko', 'en']
const KOREAN_ONLY = /^\/(owner|admin)(\/|$)/

let chosen = null // 손님이 고른 언어. 아직 고르지 않았으면 null
let english = null // 받아 둔 영어 자료
try {
  const saved = localStorage.getItem(KEY)
  if (LANGS.includes(saved)) chosen = saved
} catch { /* 저장소를 막아 둔 브라우저, 시험 환경 */ }

const listeners = new Set()
const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** 영어 자료를 미리 받는다. 실패하면 다음에 다시 받는다 */
export const loadEnglish = async () => { english ??= await import('./en/index.js') }

const koreanOnly = () => typeof window !== 'undefined' && KOREAN_ONLY.test(window.location.pathname)
const KOREAN_TITLE = typeof document === 'undefined' ? '' : document.title
const pack = () => (chosen === 'en' && !koreanOnly() ? english : null)

/** 지금 화면의 언어 */
export const lang = () => (pack() ? 'en' : 'ko')
export const isEnglish = () => lang() === 'en'
export const locale = () => (isEnglish() ? 'en-US' : 'ko-KR')

/** 처음 여는 손님에게 언어를 물어야 하는지 */
export const languageNeeded = () => chosen === null && !koreanOnly()

/** 문서의 언어와 제목을 화면에 맞춘다. 화면을 옮길 때마다 부른다 */
export function showLanguage() {
  if (!pack()) {
    document.documentElement.lang = 'ko'
    document.title = KOREAN_TITLE
    return
  }
  document.documentElement.lang = 'en'
  document.title = english.TITLE
}

/** 앱을 그리기 전에 부른다. 지난번에 영어를 골랐으면 영어 자료를 받고 시작한다 */
export async function startLanguage() {
  if (chosen !== 'en') return
  try {
    await loadEnglish()
    showLanguage()
  } catch (error) {
    console.warn('[i18n] 영어를 불러오지 못해 한국어로 보여 준다:', error.message)
  }
}

/** 언어를 바꾸고 이 기기에 기억한다. 영어 자료를 받지 못하면 오류를 던지고 바꾸지 않는다 */
export async function setLanguage(next) {
  if (next === 'en') await loadEnglish()
  chosen = next
  try { localStorage.setItem(KEY, next) } catch { /* 이번에만 바뀐다 */ }
  showLanguage()
  listeners.forEach((listener) => listener())
}

/** 고른 언어. 한 번도 고르지 않았으면 null이고, 바뀌면 화면을 다시 그린다 */
export const useLanguage = () => useSyncExternalStore(subscribe, () => chosen)

/* ── 글자 ── */
const find = (key, vars) => {
  const found = pack()?.messages[key]
  return typeof found === 'function' ? found(vars) : found ?? key
}

/** 화면 글자. tr('{n}번 다녀왔어요', { n: 3 }) */
export const tr = (key, vars = {}) =>
  find(key, vars).replace(/\{(\w+)\}/g, (whole, name) => (name in vars ? String(vars[name] ?? '') : whole))

/**
 * <b>, <br>이 섞인 화면 글자. 값은 태그를 나눈 뒤에 넣으므로 이름에 태그가 들어 있어도 글자로만 보인다
 * rich('<b>{name}</b>까지 <b>{n}점</b> 남았어요', { name, n })
 */
export function rich(key, vars = {}) {
  const fill = (text) => text.replace(/\{(\w+)\}/g, (whole, name) => (name in vars ? String(vars[name] ?? '') : whole))
  const parts = find(key, vars).split(/(<b>.*?<\/b>|<br>)/).filter(Boolean).map((part) => {
    if (part === '<br>') return createElement('br')
    const bold = part.match(/^<b>(.*)<\/b>$/)
    return bold ? createElement('b', null, fill(bold[1])) : fill(part)
  })
  return createElement(Fragment, null, ...parts)
}

/** 약관과 안내문. 날짜는 {day1}, {day2}로 바꿔 번역을 찾는다. 설정으로 날짜가 바뀌어도 번역을 고치지 않아도 된다 */
export function trLegal(text) {
  if (!isEnglish()) return text
  const days = {}
  const key = text.replace(/(\d+)년 (\d+)월 (\d+)일/g, (_, y, m, d) => {
    const name = `day${Object.keys(days).length + 1}`
    days[name] = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { timeZone: 'UTC', dateStyle: 'long' })
    return `{${name}}`
  })
  return tr(key, days)
}

/* ── 식당 자료: 한국어로 저장된 이름을 읽을 수 있게 바꾼다 ── */

/** 식당 이름. 영어에서는 고유한 말은 소리 나는 대로, 음식은 뜻으로 적는다 */
export const storeName = (name) => pack()?.storeName(name) ?? name ?? ''
/** 영어로 볼 때만 곁들이는 원래 이름 (간판을 찾고 길을 물을 때 쓴다). 한국어 화면이거나 같으면 null */
export const originalName = (name) => (isEnglish() && storeName(name) !== name ? name : null)
/** 대표 메뉴 한 줄 */
export const menuName = (menu) => pack()?.menuName(menu) ?? menu ?? ''
/** 시·읍·면·동 이름 여러 개. 영어는 작은 곳부터 적는다 */
export const placeName = (...parts) => {
  const names = parts.filter(Boolean)
  return isEnglish() ? names.reverse().map(pack().placeName).join(', ') : names.join(' ')
}
export const bizName = (biz) => pack()?.bizName(biz) ?? biz ?? ''
/** 영어로 적은 검색어를 DB에 있는 한국어로 바꾼다. stores는 식당 이름을 찾아볼 목록 */
export const searchKeyword = (text, stores) => pack()?.toKorean(text, stores) ?? text
/** 지도에 적을 이름을 바꾸는 함수. 한국어면 null */
export const mapNamer = () => pack()?.mapName ?? null
