// 공공데이터포털 "한국농수산식품유통공사_일별 도,소매 가격정보"의 답을 품목별 하루 평균 도매가격으로 바꾼다

/** 부류: 식량작물, 채소, 특용작물, 과일, 축산물, 수산물 */
export const CATEGORIES = ['100', '200', '300', '400', '500', '600']
const NEEDED = ['exmn_ymd', 'se_nm', 'item_nm', 'vrty_nm', 'exmn_dd_cnvs_prc']

/** 포털은 같은 인증키를 두 모양으로 준다. Encoding 키를 그대로 보내면 두 번 바뀌어 거절되므로 되돌린다 */
export function plainKey(key) {
  const text = (key ?? '').trim()
  return /%[0-9a-f]{2}/i.test(text) ? decodeURIComponent(text) : text
}

/** 거절된 까닭. 인증 오류는 본문 모양이 달라 알려진 칸만 꺼내고, 없으면 앞부분만 남긴다 */
export function reasonOf(text) {
  const found = ['returnReasonCode', 'returnAuthMsg', 'errMsg', 'resultMsg']
    .map((name) => text.match(new RegExp(`${name}["'>\\s:]+([^"'<,}]+)`))?.[1]?.trim()).filter(Boolean)
  return (found.join(' ') || text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 200)
}

/** 답에서 줄 목록과 전체 개수를 꺼낸다. 오류 답이면 이유를 담아 멈춘다 */
export function readPage(body) {
  const { header, body: page } = body?.response ?? {}
  if (!header || !['0', '00', '000'].includes(String(header.resultCode))) {
    throw new Error(`시세 API 오류 ${header?.resultCode ?? '형식 다름'} ${header?.resultMsg ?? ''}`.trim())
  }
  const item = page?.items?.item ?? page?.items ?? []
  return { rows: Array.isArray(item) ? item : typeof item === 'object' && Object.keys(item).length ? [item] : [], total: Number(page?.totalCount) || 0 }
}

/** 도매의 1kg 환산가격만 모아 품목 · 품종 · 날짜별로 평균을 낸다 */
export function toDaily(rows) {
  if (rows.length) {
    const missing = NEEDED.filter((key) => !(key in rows[0]))
    // 칸 이름이 바뀌면 엉뚱한 값을 넣지 않고 멈춘다
    if (missing.length) throw new Error(`시세 API에 없는 칸: ${missing.join(', ')} / 받은 칸: ${Object.keys(rows[0]).join(', ')}`)
  }
  const groups = new Map()
  for (const row of rows) {
    const price = Number(String(row.exmn_dd_cnvs_prc ?? '').replaceAll(',', ''))
    const ymd = String(row.exmn_ymd ?? '').replaceAll('-', '')
    if (!String(row.se_nm).includes('도매') || !(price > 0) || !/^\d{8}$/.test(ymd) || !row.item_nm) continue
    const item = String(row.item_nm).trim()
    const variety = String(row.vrty_nm ?? '').trim() || item
    const key = [item, variety, ymd].join('|')
    const group = groups.get(key) ?? { item, variety, day: `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}`, sum: 0, n: 0 }
    group.sum += price
    group.n += 1
    groups.set(key, group)
  }
  return [...groups.values()].map(({ sum, n, ...rest }) => ({ ...rest, price: Math.round(sum / n) })).filter((r) => r.price > 0)
}
