// src/shared/utils/certs.js
//
// certs 공용 파서.
//
// 정본은 DB text[] (JS 배열)이며, 값은 python 파이프라인의 인증 키다.
// (food_safety, low_sodium, safe_restaurant, model_restaurant,
//  tourist_info, general_restaurant, hygiene_grade_*)
// 과거 쉼표 문자열이나 한글 배지 이름이 와도 방어적으로 처리하고,
// 허용목록에 없는 값은 표시하지 않는다.

import { CERT_KEY_TO_NAME, CERT_NAME_TO_KEY, CERT_OPTIONS } from '../constants/cert.js'

// CERT_KEY_TO_NAME에 없는 허용 키의 표시 이름
const EXTRA_CERT_LABELS = {
  tourist_info: '관광 정보',
  general_restaurant: '일반음식점',
}

// 파이프라인이 넣은 짧은 이름 → 표시 이름
const CERT_ALIASES = {
  '나트륨줄이기': '나트륨 줄이기 실천음식점',
}

const HYGIENE_GRADE_PATTERN = /^hygiene_grade_([a-z0-9]+)$/i

function toLabel(token) {
  if (CERT_KEY_TO_NAME[token]) return CERT_KEY_TO_NAME[token]
  if (EXTRA_CERT_LABELS[token]) return EXTRA_CERT_LABELS[token]
  if (CERT_ALIASES[token]) return CERT_ALIASES[token]
  if (CERT_NAME_TO_KEY[token]) return token // 한글 배지 이름 (기존 데이터)
  const hygiene = token.match(HYGIENE_GRADE_PATTERN)
  if (hygiene) return `위생등급 ${hygiene[1].toUpperCase()}`
  return null
}

/**
 * certs 값을 표시용 배지 이름 배열로 변환한다.
 * @param {string[] | string | null | undefined} value
 * @returns {string[]} 허용목록에 있는 배지의 표시 이름 (중복 제거)
 */
export function parseCerts(value) {
  const tokens = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.replace(/[{}"]/g, '').split(',') // '{a,b}' 배열 리터럴 문자열도 받는다
      : []

  const labels = []
  for (const raw of tokens) {
    const token = String(raw ?? '').trim()
    if (!token) continue
    const label = toLabel(token)
    if (label && !labels.includes(label)) labels.push(label)
  }
  return labels
}

/** 정부·지자체 지정만 골라낸다 ('관광 정보'·'일반음식점'은 인증이 아니라 분류라 뺀다) */
export const officialCerts = (value) =>
  parseCerts(value).filter((label) => CERT_OPTIONS.includes(label) || label.startsWith('위생등급'))
