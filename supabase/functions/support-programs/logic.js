// 보조금24 응답을 support_programs 표의 줄로 바꾼다

// 기관 이름 앞부분으로 지역을 안다. 값은 restaurants.province와 같은 정식 이름
const SIDO = [
  [/^서울/, '서울특별시'], [/^부산/, '부산광역시'], [/^대구/, '대구광역시'], [/^인천/, '인천광역시'],
  [/^(광주|전남|전라남도)/, '전남광주통합특별시'], [/^대전/, '대전광역시'], [/^울산/, '울산광역시'],
  [/^세종/, '세종특별자치시'], [/^경기/, '경기도'], [/^강원/, '강원특별자치도'],
  [/^(충북|충청북도)/, '충청북도'], [/^(충남|충청남도)/, '충청남도'], [/^(전북|전라북도)/, '전북특별자치도'],
  [/^(경북|경상북도)/, '경상북도'], [/^(경남|경상남도)/, '경상남도'], [/^제주/, '제주특별자치도'],
]
const NATIONAL = ['중앙행정기관', '공공기관']

/** 전국이면 {sido: null}, 어느 지역인지 모르는 지방 기관이면 null */
export function regionOf(org, orgType) {
  const [first = '', second = ''] = org.trim().split(/\s+/)
  const sido = SIDO.find(([start]) => start.test(first))?.[1]
  if (sido) return { sido, sigungu: /^[가-힣]+(시|군|구)$/.test(second) ? second : null }
  return NATIONAL.includes(orgType) ? { sido: null, sigungu: null } : null
}

// 되풀이하거나 늘 받는 사업은 날짜가 지나도 끝난 것이 아니다
const AGAIN = /수시|상시|소진|연중|미달|매년|매월|분기|차수/
const RANGE = /(20\d\d)\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})[^~∼]{0,12}[~∼]\s*(?:(20\d\d)\s*[.\-/년]\s*)?(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/g

/** 신청기한 원문에서 마지막 날(YYYY-MM-DD). 확실하지 않으면 null */
export function dueEnd(text) {
  if (AGAIN.test(text)) return null
  const ends = [...text.matchAll(RANGE)].map(([, year, , , endYear, month, day]) => {
    const iso = `${endYear ?? year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
    return new Date(`${iso}T00:00:00Z`).toJSON()?.startsWith(iso) ? iso : null
  }).filter(Boolean)
  return ends.sort().at(-1) ?? null
}

const clean = (value, max) => {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export function toPrograms(list) {
  const rows = new Map()
  for (const item of list) {
    const org = clean(item['소관기관명'], 60)
    const region = regionOf(org, item['소관기관유형'])
    const row = {
      id: clean(item['서비스ID'], 40), name: clean(item['서비스명'], 100), org,
      field: clean(item['서비스분야'], 30), summary: clean(item['서비스목적요약'], 200), target: clean(item['지원대상'], 300),
      due_text: clean(item['신청기한'], 100), url: String(item['상세조회URL'] ?? '').trim(),
    }
    if (!region || !row.id || !row.name || !row.url.startsWith('https://')) continue
    rows.set(row.id, { ...row, ...region, due_end: dueEnd(String(item['신청기한'] ?? '')) })
  }
  return [...rows.values()]
}
