// 공공데이터포털 "한국농수산식품유통공사_전국 공영도매시장 정산정보"의 답을 품목별 하루 평균 1kg 가격으로 바꾼다

/** 쓰는 칸: 정산일, 품목, 품종, 산지, 단위, 물량, 금액 */
export const COLUMNS = ['trd_clcln_ymd', 'gds_mclsf_nm', 'gds_sclsf_nm', 'plor_cd', 'unit_nm', 'unit_tot_qty', 'totprc']
const NEEDED = COLUMNS.filter((name) => name !== 'plor_cd') // 산지는 비어 있을 수 있다
const MIN_KG = 100      // 하루에 이보다 적게 팔린 것은 값이 들쭉날쭉해 뺀다
const SAME_NAME = 0.1   // '감자(일반)'처럼 품목과 이름이 같은 품종은 이만큼만 팔려도 그 품목의 가격으로 쓴다
const MAIN = 0.5        // 이름이 다르면 절반 넘게 팔린 품종만 품목을 대표한다
const HOME = 0.05       // 국산이 이만큼은 팔려야 국산 가격으로 본다. 바나나처럼 거의 수입이면 '수입산'
// 시장에서 부르는 이름과 사장님이 적는 이름이 다른 것
const NAMES = { 참다래: '키위', 청양: '청양고추', 알배기: '알배기배추', 대추방울: '대추방울토마토' }
const nameOf = (text) => {
  const name = String(text ?? '').replace(/\(.*?\)/g, '').replace(/^(\S+)\s+(대서|남도)$/, '$1').trim()
  return NAMES[name] ?? name
}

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

/**
 * 품목 · 품종 · 날짜마다 (총금액 / 총무게)로 1kg 가격을 낸다.
 * 품목을 대표하는 품종은 item이 품목 이름이고, 나머지 품종은 item도 품종 이름이다. 그래서 '양파'를 찾으면 대표 품종 하나만 나온다
 */
export function toDaily(rows) {
  if (rows.length) {
    const missing = NEEDED.filter((key) => !(key in rows[0]))
    // 칸 이름이 바뀌면 엉뚱한 값을 넣지 않고 멈춘다
    if (missing.length) throw new Error(`시세 API에 없는 칸: ${missing.join(', ')} / 받은 칸: ${Object.keys(rows[0]).join(', ')}`)
  }
  const items = new Map()
  for (const row of rows) {
    const kg = Number(row.unit_tot_qty)
    const won = Number(row.totprc)
    const day = String(row.trd_clcln_ymd ?? '')
    const item = nameOf(row.gds_mclsf_nm)
    const kind = nameOf(row.gds_sclsf_nm)
    // 취소한 거래는 물량이 음수로 온다
    if (row.unit_nm !== 'kg' || !(kg > 0) || !(won > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !item || !kind) continue
    if (item.startsWith('기타') || kind === '기타') continue
    const imported = String(row.plor_cd ?? '').startsWith('800') || String(row.gds_sclsf_nm).includes('수입')
    if (!items.has(item)) items.set(item, [])
    items.get(item).push({ kind, imported, day, kg, won })
  }

  const result = []
  for (const [item, trades] of items) {
    const weigh = (list) => list.reduce((sum, t) => sum + t.kg, 0)
    const home = trades.filter((t) => !t.imported)
    const useHome = weigh(home) >= weigh(trades) * HOME
    const kinds = Map.groupBy(useHome ? home : trades, (t) => (useHome ? t.kind : '수입산'))
    const all = weigh(useHome ? home : trades)
    const share = (kind) => weigh(kinds.get(kind) ?? []) / all
    const main = share(item) >= SAME_NAME ? item : [...kinds.keys()].find((kind) => share(kind) > MAIN)
    for (const [kind, list] of kinds) {
      // 거의 안 팔린 '감귤(일반)'이 감귤 가격으로 보이지 않게 한다
      if (kind === item && kind !== main) continue
      for (const [day, deals] of Map.groupBy(list, (t) => t.day)) {
        const kg = weigh(deals)
        const price = Math.round(deals.reduce((sum, t) => sum + t.won, 0) / kg)
        if (kg >= MIN_KG && price > 0) result.push({ item: kind === main ? item : kind, variety: kind, day, price })
      }
    }
  }
  // 다른 품목에 같은 이름의 품종이 있으면 저장이 겹치므로 먼저 나온 것만 둔다
  return [...new Map(result.reverse().map((r) => [`${r.item}|${r.variety}|${r.day}`, r])).values()].reverse()
}
