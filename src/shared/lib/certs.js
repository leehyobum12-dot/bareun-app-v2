// src/shared/lib/certs.js
//
// restaurants.certs (쉼표 문자열) 파싱 단일 진입점.
// - 과거 데이터의 '{a,b}' 배열 표기, 공백, 중복을 방어
// - 구 별칭을 표준 이름(CERT_OPTIONS)으로 변환
// - 모르는 이름은 그대로 둔다 (CertBadge 가 회색 배지로 표시)

import { CERT_ALIASES } from '@/shared/constants/cert'

/**
 * @param {string | string[] | null | undefined} value
 * @returns {string[]} 표준 이름 배열 (입력 순서 유지, 중복 제거)
 */
export function parseCerts(value) {
  const parts = Array.isArray(value)
    ? value
    : String(value ?? '').replace(/^\{|\}$/g, '').split(',')

  const out = []
  for (const raw of parts) {
    const name = String(raw ?? '').trim()
    if (!name) continue
    const canonical = CERT_ALIASES[name] ?? name
    if (!out.includes(canonical)) out.push(canonical)
  }
  return out
}
