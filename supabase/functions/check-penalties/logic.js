// 식품안전나라 공개 자료에서 같은 가게를 찾고, 그 가게의 행정처분 기록만 골라낸다

const plain = (text) => String(text ?? '').replace(/[^0-9a-zA-Z가-힣]/g, '').toLowerCase()
/** 도로명과 건물 번호. 괄호 안의 동네와 층은 자료마다 달라 뺀다 */
const buildingOf = (address) => String(address ?? '').match(/(\S+(?:로|길))\s*(?:지하\s*)?(\d+(?:-\d+)?)(?![\d-])/)?.slice(1, 3).join(' ') ?? null
/** '제주특별자치도 제주시'처럼 앞의 두 마디 */
const cityOf = (address) => String(address ?? '').trim().split(/\s+/).slice(0, 2).join(' ')

/** 이름으로 찾을 말. 자료가 이름의 일부로도 찾아 주므로, 띄어쓰기나 기호가 있으면 가장 긴 마디로 찾는다 */
export function searchWord(name) {
  const words = String(name ?? '').match(/[0-9a-zA-Z가-힣]+/g) ?? []
  const longest = words.sort((a, b) => b.length - a.length)[0] ?? ''
  return longest.length >= 2 ? longest : null
}

/**
 * 답을 읽는다. 자료가 없다는 답(INFO-200)만 빈 목록으로 보고, 나머지 오류는 모두 멈춘다.
 * 오류를 '처분 없음'으로 잘못 읽으면 처분받은 식당을 소개하게 된다
 */
export function readAnswer(body, service) {
  const page = body?.[service]
  const code = page?.RESULT?.CODE ?? body?.RESULT?.CODE
  if (code === 'INFO-200') return { rows: [], total: 0 }
  const total = Number(page?.total_count)
  if (code !== 'INFO-000' || !Array.isArray(page.row) || !page.row.length || !(total >= page.row.length)) {
    throw new Error(`식품안전나라 ${service} ${code ?? '형식 다름'}`)
  }
  return { rows: page.row, total }
}

/**
 * 이 가게의 인허가번호. 이름, 영업 신고일, 시군구가 모두 같은 줄이 하나일 때만 찾은 것으로 본다.
 * 같은 이름으로 같은 건물에 낸 다른 신고(다시 낸 신고 등)도 함께 돌려준다
 */
export function licensesOf(store, rows) {
  const address = store.road_name ?? store.lot_num
  const near = rows.filter((r) => plain(r.BSSH_NM) === plain(store.store_name) && cityOf(r.ADDR) === cityOf(address))
  const same = near.filter((r) => r.PRMS_DT === String(store.licensed_on).replaceAll('-', '') && r.LCNS_NO)
  if (new Set(same.map((r) => r.LCNS_NO)).size !== 1) return []
  const building = buildingOf(store.road_name)
  const others = building ? near.filter((r) => buildingOf(r.ADDR) === building && r.LCNS_NO) : []
  return [...new Set([...same, ...others].map((r) => r.LCNS_NO))]
}

const dayOf = (text) => /^\d{8}$/.test(text ?? '') ? `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6)}` : null

/** 이 인허가번호의 처분. 대표자 이름과 전화번호는 버린다. 다른 가게의 줄이 섞여 있으면 찾는 조건이 듣지 않은 것이라 멈춘다 */
export function penaltiesOf(license, rows) {
  if (rows.some((r) => r.LCNS_NO !== license)) throw new Error('식품안전나라 I2630 다른 가게의 처분이 섞임')
  return rows.map((r) => ({ on: dayOf(r.DSPS_DCSNDT), type: r.DSPS_TYPECD_NM || '처분', reason: String(r.VILTCN ?? '').slice(0, 200) }))
}
