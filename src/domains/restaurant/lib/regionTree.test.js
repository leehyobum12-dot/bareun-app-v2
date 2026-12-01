import { describe, it, expect } from 'vitest'
import { buildRegionTree, sidoSelectOptions } from './regionTree'

describe('sidoSelectOptions', () => {
  const DISTRICTS = ['전체 지역', '서울특별시', '제주특별자치도']

  it('keeps known sidos in DISTRICTS order, hiding ones without data', () => {
    expect(sidoSelectOptions(DISTRICTS, ['제주특별자치도'], '전체 지역')).toEqual(['전체 지역', '제주특별자치도'])
  })

  it('appends sidos that exist in data but not in DISTRICTS (e.g. newly merged provinces)', () => {
    expect(sidoSelectOptions(DISTRICTS, ['제주특별자치도', '전남광주통합특별시'], '전체 지역'))
      .toEqual(['전체 지역', '제주특별자치도', '전남광주통합특별시'])
  })

  it('always keeps the currently selected value', () => {
    expect(sidoSelectOptions(DISTRICTS, [], '서울특별시')).toEqual(['전체 지역', '서울특별시'])
  })
})

describe('buildRegionTree', () => {
  it('groups rows into sido → sigungu → emd, sorted, skipping empty emd', () => {
    const tree = buildRegionTree([
      { si: '제주특별자치도', sigungu: '제주시', emd: '연동', cnt: 3 },
      { si: '제주특별자치도', sigungu: '서귀포시', emd: '중문동', cnt: 1 },
      { si: '제주특별자치도', sigungu: '제주시', emd: null, cnt: 1 },
    ])
    expect(tree.sidos).toEqual(['제주특별자치도'])
    expect(tree.sigunguBySi['제주특별자치도']).toEqual(['서귀포시', '제주시'])
    expect(tree.emdBySigungu['제주특별자치도|제주시']).toEqual(['연동'])
  })

  it('returns empty tree for no rows', () => {
    expect(buildRegionTree([])).toEqual({ sidos: [], sigunguBySi: {}, emdBySigungu: {} })
  })

  it('ignores rows with no si and de-duplicates names', () => {
    const tree = buildRegionTree([
      { si: null, sigungu: '제주시', emd: '연동', cnt: 1 },
      { si: '서울특별시', sigungu: '강남구', emd: '역삼동', cnt: 1 },
      { si: '서울특별시', sigungu: '강남구', emd: '역삼동', cnt: 2 },
    ])
    expect(tree.sidos).toEqual(['서울특별시'])
    expect(tree.emdBySigungu['서울특별시|강남구']).toEqual(['역삼동'])
  })
})
