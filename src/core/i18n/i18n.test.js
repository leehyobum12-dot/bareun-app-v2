// 번역이 빠지거나 값 자리({n})가 어긋난 곳을 찾는다. 실행: node --test src/core/i18n/i18n.test.js
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { bizName, mapName, menuName, messages, placeName, storeName, toKorean } from './en/index.js'
import { romanize } from './en/romanize.js'
import { DISTRICTS, EMD_BY_DISTRICT } from '../../shared/constants/region.js'
import { BIZ_TYPE } from '../../shared/constants/tag.js'

const SRC = fileURLToPath(new URL('../../', import.meta.url))
const read = (file) => readFileSync(SRC + file, 'utf8')
const HANGUL = /[가-힣]/
const text = (literal) => Function(`return ${literal}`)()
const LITERAL = String.raw`'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"`

const screens = readdirSync(SRC, { recursive: true })
  .filter((file) => /\.jsx?$/.test(file) && !/test\.js$|i18n\/|domains\/(owner|admin)\//.test(file.replaceAll('\\', '/')))
// tr('…')와 rich('…')
const used = screens.flatMap((file) => [...read(file).matchAll(new RegExp(String.raw`\b(?:tr|rich)\((${LITERAL})`, 'g'))].map(([, s]) => ({ file, key: text(s) })))

test('화면 글자에 모두 영어가 있다', () => {
  assert.ok(used.length > 400)
  assert.deepEqual(used.filter(({ key }) => HANGUL.test(key) && !messages[key]), [])
})

test('번역하지 않은 한국어가 화면에 남지 않는다', () => {
  // JSX 태그 사이에 한국어를 바로 적은 곳
  const raw = screens.filter((file) => file.endsWith('.jsx') && !/LanguageGate|LanguageButton/.test(file))
    .flatMap((file) => read(file).split('\n').filter((line) => /^\s*[^/*{'"`]*>[^<{'"`]*[가-힣][^<{'"`]*</.test(line) && !/\/\/|\/\*/.test(line)).map((line) => `${file}: ${line.trim()}`))
  assert.deepEqual(raw, [])
})

test('상수로 둔 화면 글자에도 영어가 있다', () => {
  const files = ['domains/onboarding/constants.js', 'domains/auth/lib/memberFeature.js', 'domains/stamps/lib/stamps.js', 'domains/support/lib/feedback.js', 'domains/local/lib/local.js', 'domains/picks/stores/drawStore.js', 'domains/chat/config.js', 'shared/constants/cert.js', 'shared/utils/storeToday.js']
  const missing = files.flatMap((file) => [...read(file).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').matchAll(new RegExp(LITERAL, 'g'))].map(([s]) => text(s)).filter((key) => HANGUL.test(key) && !messages[key]))
  assert.deepEqual(missing, [])
})

test('약관과 안내문에 모두 영어가 있다', () => {
  const missing = ['shared/legal/termsContent.js', 'shared/legal/dataSources.js', 'domains/onboarding/lib/disclaimerContent.js'].flatMap((file) =>
    [...read(file).replace(/^\s*\/\/.*$/gm, '').matchAll(new RegExp(`${LITERAL}|\`[^\`]*\``, 'g'))]
      .map(([s]) => s)
      .filter((s) => HANGUL.test(s) && !s.includes('$1') && !s.startsWith('`${i + 1}'))
      .map((s) => {
        let day = 0
        return text(s.replace(/\$\{[^}]*\}/g, '0년 0월 0일')).replace(/\d+년 \d+월 \d+일/g, () => `{day${++day}}`)
      })
      .filter((key) => !messages[key] && !messages[key.replace(/^\d+\. /, '')]))
  assert.deepEqual(missing, [])
})

test('값 자리가 한국어와 영어에서 같다', () => {
  const slots = (s) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort()
  for (const [ko, en] of Object.entries(messages)) {
    if (typeof en === 'string') assert.deepEqual(slots(en), slots(ko), ko)
    else {
      const vars = Object.fromEntries(slots(ko).map((s) => [s.slice(1, -1), 3]))
      assert.ok(!HANGUL.test(en(vars)) && !/undefined|NaN/.test(en(vars)), ko)
    }
    assert.ok(!HANGUL.test(typeof en === 'string' ? en : ''), ko)
  }
})

test('로마자 표기법을 따른다', () => {
  // 국립국어원 표기법에 실린 보기
  const examples = { 구미: 'gumi', 영동: 'yeongdong', 백암: 'baegam', 옥천: 'okcheon', 합덕: 'hapdeok', 호법: 'hobeop', 월곶: 'wolgot', 벚꽃: 'beotkkot', 한밭: 'hanbat', 구리: 'guri', 설악: 'seorak', 칠곡: 'chilgok', 임실: 'imsil', 울릉: 'ulleung', 백마: 'baengma', 종로: 'jongno', 왕십리: 'wangsimni', 별내: 'byeollae', 신라: 'silla', 묵호: 'mukho', 압구정: 'apgujeong', 낙동강: 'nakdonggang', 제주: 'jeju' }
  for (const [ko, en] of Object.entries(examples)) assert.equal(romanize(ko), en)
})

test('동네, 식당, 메뉴, 업종, 지도 이름', () => {
  assert.equal(placeName('애월읍'), 'Aewol-eup')
  assert.equal(placeName('하귀2리'), 'Hagwi 2-ri')
  assert.equal(storeName('교촌치킨서귀포1호점'), 'Kyochon Chicken Seogwipo No. 1 Branch')
  assert.equal(storeName('(주)우진해장국'), 'Ujin Hangover Soup')
  assert.equal(storeName('순희네흑돼지'), 'Sunhuine Black Pork')
  assert.equal(storeName('돈셰프흑돼지'), 'Don Chef Black Pork')
  assert.equal(storeName('고우니제주를담다말흑돼지전복삼합전문점'), 'Gouni Jejureul Damda Mal Black Pork Abalone Trio Specialty Restaurant')
  assert.equal(storeName('쇠소깍횟집본점(2층)'), 'Soesokkak Raw Fish House Main Branch 2F')
  assert.equal(storeName('랜딩 다이닝(Landing Dining)'), 'Landing Dining')
  assert.equal(menuName('흑돼지오겹살,갈치조림'), 'Skin-On Black Pork Belly, Braised Cutlassfish')
  assert.equal(mapName('일주서로'), 'Iljuseo-ro')
  assert.equal(mapName('협재 해수욕장'), 'Hyeopjae Beach')
  assert.equal(mapName('해운대구'), 'Haeundae-gu')
  assert.equal(mapName('부산광역시'), 'Busan')
  assert.equal(mapName('대구광역시'), 'Daegu')
  assert.equal(mapName('울산광역시'), 'Ulsan')
  assert.equal(mapName('서울특별시'), 'Seoul')
  for (const empty of [null, undefined, '']) for (const fn of [placeName, storeName, menuName, bizName]) assert.equal(fn(empty), '')
  for (const name of [...DISTRICTS, ...Object.values(EMD_BY_DISTRICT).flat()]) assert.ok(!HANGUL.test(placeName(name)), name)
  for (const biz of BIZ_TYPE) assert.ok(!HANGUL.test(bizName(biz)), biz)
})

test('영어로 검색하면 한국어로 바꿔 찾는다', () => {
  const stores = ['(주)우진해장국', '금능낙원', '흑돼지가있는풍경본점', null].map((store_name) => ({ store_name }))
  assert.equal(toKorean('black pork aewol', stores), '흑돼지 애월')
  assert.equal(toKorean('Seafood restaurant', stores), '해물')
  assert.equal(toKorean('Woojin haejangguk', stores), '(주)우진해장국')
  assert.equal(toKorean('Ujin Hangover Soup', stores), '(주)우진해장국')
  assert.equal(toKorean('geumneung nakwon', stores), '금능낙원')
  assert.equal(toKorean('갈치 조림', stores), '갈치 조림')
  assert.equal(toKorean('zzzz', stores), 'zzzz')
  assert.equal(toKorean('', stores), '')
})
