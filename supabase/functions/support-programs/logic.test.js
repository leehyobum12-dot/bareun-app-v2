import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dueEnd, regionOf, toPrograms } from './logic.js'

test('기관 이름으로 지역을 안다', () => {
  assert.deepEqual(regionOf('제주특별자치도', '광역시도'), { sido: '제주특별자치도', sigungu: null })
  assert.deepEqual(regionOf('제주신용보증재단', '지방출자_출연기관'), { sido: '제주특별자치도', sigungu: null })
  assert.deepEqual(regionOf('서울특별시 종로구', '시군구'), { sido: '서울특별시', sigungu: '종로구' })
  assert.deepEqual(regionOf('중소벤처기업부', '중앙행정기관'), { sido: null, sigungu: null })
  assert.equal(regionOf('어느재단', '지방출자_출연기관'), null)
})

test('끝나는 날은 확실할 때만 읽는다', () => {
  assert.equal(dueEnd('2026.01.19~2026.12.18'), '2026-12-18')
  assert.equal(dueEnd('2026.03.03.(화) ~ 4.17.(금)'), '2026-04-17')
  assert.equal(dueEnd('2026. 1.~한도소진시까지'), null)
  assert.equal(dueEnd('2026. 8. 3. ~ 9. 4. ※미달하는 경우 수시 모집'), null)
  assert.equal(dueEnd('상시신청'), null)
  assert.equal(dueEnd('2026.02.01~2026.02.31'), null)
})

test('링크가 https가 아니거나 지역을 모르면 뺀다', () => {
  const item = { 서비스ID: 'a', 서비스명: '지원', 소관기관명: '제주특별자치도', 소관기관유형: '광역시도', 상세조회URL: 'https://plus.gov.kr/a', 신청기한: '상시신청' }
  assert.equal(toPrograms([item, { ...item, 서비스ID: 'b', 상세조회URL: 'javascript:alert(1)' }, { ...item, 서비스ID: 'c', 소관기관명: '어느재단' }]).length, 1)
})
