// 공정거래위원회 "가맹정보_브랜드 목록"의 답에서 외식 브랜드의 이름과 업종만 꺼낸다

/** 한 쪽의 줄과 전체 개수. 오류이거나 모양이 바뀌었으면 이유를 담아 멈춘다 */
export function readBrands(body) {
  const page = body?.response?.body ?? body?.response ?? body
  const head = body?.response?.header ?? page
  if (!['0', '00', '000'].includes(String(head?.resultCode))) {
    throw new Error(`가맹정보 API 오류 ${head?.resultCode ?? '형식 다름'} ${head?.resultMsg ?? ''}`.trim())
  }
  const found = page.items?.item ?? page.items ?? []
  const rows = Array.isArray(found) ? found : Object.keys(found).length ? [found] : []
  if (rows.length && !('brandNm' in rows[0] && 'indutyLclasNm' in rows[0])) {
    throw new Error(`가맹정보 API에 없는 칸: brandNm, indutyLclasNm / 받은 칸: ${Object.keys(rows[0]).join(', ')}`)
  }
  return { rows, total: Number(page.totalCount) || 0 }
}

/** 외식 브랜드만. '본죽&비빔밥(BONJUK)'은 괄호 앞의 이름으로 견준다. 대표자와 사업자번호는 버린다 */
export function foodBrands(rows) {
  const brands = new Map()
  for (const { brandNm, indutyLclasNm, indutyMlsfcNm } of rows) {
    if (indutyLclasNm !== '외식') continue
    const name = String(brandNm ?? '').replace(/[([{].*$/, '').replace(/\s/g, '').toLowerCase()
    if (name.length >= 2) brands.set(name, { name, kind: indutyMlsfcNm ?? '' })
  }
  return [...brands.values()]
}
