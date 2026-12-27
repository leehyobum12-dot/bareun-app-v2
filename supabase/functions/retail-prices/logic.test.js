// node --test supabase/functions/retail-prices/logic.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fridays, isMart, ITEMS, pickGoods, readRows, toRetail } from './logic.js'

const xml = (body) => `<?xml version="1.0" encoding="UTF-8"?><response>\n  ${body}\n  <resultCode>00</resultCode>\n  <resultMsg>ok</resultMsg>\n</response>`
const good = (goodId, goodName, goodSmlclsCode, goodTotalCnt, goodTotalDivCode) => ({ goodId, goodName, goodSmlclsCode, goodTotalCnt, goodTotalDivCode })
const oils = [good('253', '오뚜기 콩기름(900ml)', '030204005', '900', 'ML'), good('1180', '백설 콩기름(1.5L)', '030204005', '1500', 'ML'), good('1483', '백설 카놀라유(900ml)', '030204005', '900', 'ML')]
const marts = new Set(['1', '2', '3', '4', '5', '6'])
const sold = (price, count = 5, extra = {}) => Array.from({ length: count }, (_, i) => ({ entpId: `${i + 1}`, goodPrice: `${price}`, plusoneYn: '', ...extra }))
const oilOf = (prices) => toRetail(pickGoods(oils), new Map(prices), marts, '2026-12-18').find((r) => r.item === '식용유')

test('줄마다 정해 둔 칸만 꺼내고, 없는 칸은 빈 글자로 둔다', () => {
  const body = xml(`<result>
    <iros.openapi.service.vo.goodPriceVO><goodId>253</goodId><entpId>100</entpId><goodPrice>5980</goodPrice><plusoneYn>Y</plusoneYn></iros.openapi.service.vo.goodPriceVO>
    <iros.openapi.service.vo.goodPriceVO><goodId>254</goodId><entpId>100</entpId><goodPrice>4000</goodPrice></iros.openapi.service.vo.goodPriceVO></result>`)
  assert.deepEqual(readRows(body, ['goodId', 'goodPrice', 'plusoneYn']), [{ goodId: '253', goodPrice: '5980', plusoneYn: 'Y' }, { goodId: '254', goodPrice: '4000', plusoneYn: '' }])
  assert.equal(readRows(xml('<result><item><goodId>1</goodId><goodName>마늘&amp;양파</goodName></item></result>'), ['goodId', 'goodName'])[0].goodName, '마늘&양파')
})
test('조사가 없는 날은 빈 목록, 오류와 바뀐 칸 이름은 멈춘다', () => {
  assert.deepEqual(readRows(xml('<result/>'), ['goodId']), [])
  assert.throws(() => readRows('<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>', ['goodId']), /NOT_REGISTERED/)
  assert.throws(() => readRows(xml('<result><item><id>1</id></item></result>'), ['goodId']), /goodId/)
})
test('최근 금요일부터 거꾸로, 한국 날짜로', () => {
  assert.deepEqual(fridays(Date.parse('2026-12-24T14:00:00Z'), 2), ['20261218', '20261211']) // 한국 24일 목요일 밤 11시
  assert.equal(fridays(Date.parse('2026-12-24T15:30:00Z'), 1)[0], '20261225')
})
test('상품마다 매장 평균을 1L로 바꾸고 같은 비중으로 평균한다', () => {
  assert.deepEqual(oilOf([['253', sold(5400, 6)], ['1180', sold(6000)]]),
    { item: '식용유', names: ITEMS[0].names, day: '2026-12-18', per: '1L', price: 5000, goods: ['오뚜기 콩기름(900ml)', '백설 콩기름(1.5L)'] })
})
test('매장이 적은 상품, 하나 더 주는 행사, 마트가 아닌 곳은 뺀다', () => {
  assert.equal(oilOf([['253', sold(5400, 4)]]), undefined)
  assert.equal(oilOf([['253', sold(5400, 5, { plusoneYn: 'Y' })]]), undefined)
  assert.equal(oilOf([['253', [...sold(5400), { entpId: '99', goodPrice: '99999', plusoneYn: '' }]]]).price, 6000)
  assert.deepEqual(['LM', 'SM', 'CS', 'DP'].map((entpTypeCode) => isMart({ entpTypeCode })), [true, true, false, false])
})
test('이름은 두 품목에 겹치지 않는다', () => {
  const names = ITEMS.flatMap((i) => i.names)
  assert.equal(new Set(names).size, names.length)
})
