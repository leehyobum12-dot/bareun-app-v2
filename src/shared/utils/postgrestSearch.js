// src/shared/utils/postgrestSearch.js
//
// PostgREST 검색 필터 이스케이프 헬퍼.
//
// 사용자 입력이 LIKE 와일드카드(%, _)나 or() 구분자(쉼표, 괄호)로
// 해석되어 필터가 왜곡되는 것을 막는다.
// - 빌더(.like/.ilike)에 직접 넘길 때는 escapeLikePattern
// - or() 문자열 안에 넣을 때는 orIlikePattern / orArrayLiteral

/**
 * LIKE/ILIKE 패턴 안에서 와일드카드를 리터럴로 이스케이프한다.
 * PostgREST는 *도 % 와일드카드 별칭으로 취급하므로 함께 이스케이프한다.
 */
export function escapeLikePattern(value) {
  return String(value ?? '').replace(/[\\%_*]/g, (ch) => `\\${ch}`)
}

/** 부분 일치 검색용 LIKE 패턴 (%...%) */
export function containsPattern(value) {
  return `%${escapeLikePattern(value)}%`
}

/**
 * or() 문자열 안에 넣을 ILIKE 패턴.
 * 쉼표·괄호 등 or() 구분자가 값으로 해석되도록 큰따옴표로 감싸고,
 * 따옴표 안의 백슬래시·큰따옴표는 PostgREST 규칙대로 이스케이프한다.
 * (LIKE 이스케이프용 백슬래시는 따옴표 해제 후 패턴에 그대로 남는다.)
 */
export function orIlikePattern(value) {
  const pattern = containsPattern(value)
  return `"${pattern.replace(/[\\"]/g, (ch) => `\\${ch}`)}"`
}

/**
 * or() 문자열 안에 넣을 Postgres 배열 리터럴 ({a,b}).
 * 각 원소를 큰따옴표로 감싸 쉼표·중괄호가 구분자로 해석되지 않게 한다.
 */
export function orArrayLiteral(values) {
  const items = (values ?? []).map(
    (v) => `"${String(v).replace(/[\\"]/g, (ch) => `\\${ch}`)}"`,
  )
  return `{${items.join(',')}}`
}
