// 사업자등록증에 적힌 값의 검사. DB의 is_biz_number(supabase/sql/owner_identity_checks.sql)와 같은 규칙이다

/** 실제로 있을 수 있는 번호인지. 앞 세 자리는 101부터이고 마지막 자리는 앞 아홉 자리로 계산한 값이다 */
export function isBizNumber(value) {
  const digits = [...value.replace(/\D/g, '')].map(Number)
  if (digits.length !== 10 || digits[0] * 100 + digits[1] * 10 + digits[2] < 101) return false
  const sum = [1, 3, 7, 1, 3, 7, 1, 3, 5].reduce((total, weight, i) => total + digits[i] * weight, Math.floor(digits[8] * 5 / 10))
  return (10 - sum % 10) % 10 === digits[9]
}

/** 'YYYY-MM-DD'이고 달력에 있는, 오늘까지의 날짜인지 */
export function isPastDate(value, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900') return false
  const date = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false
  return value <= new Date(now + 9 * 3600_000).toISOString().slice(0, 10)
}
