// 번역이 빠지거나 값 자리({n})가 어긋난 곳을 찾는다. 실행: node --test src/core/i18n/i18n.test.js
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { bizName, mapName, menuName, messages, placeName, storeName, toKorean } from './en/index.js'
import { romanize } from './en/romanize.js'
import * as en from './en/index.js'
import * as ja from './ja/index.js'
import { katakana } from './ja/kana.js'
import { deviceLanguage, LANGUAGES } from './index.js'
import * as vi from './vi/index.js'
import * as zhCN from './zh-CN/index.js'
import * as zhTW from './zh-TW/index.js'
import { DISTRICTS, EMD_BY_DISTRICT } from '../../shared/constants/region.js'
import { BIZ_TYPE } from '../../shared/constants/tag.js'

const PACKS = { en, 'zh-CN': zhCN, 'zh-TW': zhTW, ja, vi }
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
  const raw = screens.filter((file) => file.endsWith('.jsx') && !/LanguageButton/.test(file))
    .flatMap((file) => read(file).split('\n').filter((line) => /^\s*[^/*{'"`]*>[^<{'"`]*[가-힣][^<{'"`]*</.test(line) && !/\/\/|\/\*/.test(line)).map((line) => `${file}: ${line.trim()}`))
  assert.deepEqual(raw, [])
})

test('상수로 둔 화면 글자에도 영어가 있다', () => {
  const files = ['domains/onboarding/constants.js', 'domains/auth/lib/memberFeature.js', 'domains/stamps/lib/stamps.js', 'domains/stamps/lib/kinds.js', 'domains/feed/lib/post.js', 'domains/support/lib/feedback.js', 'domains/support/lib/helpBot.js', 'domains/local/lib/local.js', 'domains/picks/stores/drawStore.js', 'domains/chat/config.js', 'shared/constants/cert.js', 'shared/utils/storeToday.js', 'domains/friends/lib/friends.js', 'domains/foreign/lib/abroad.js', 'domains/foreign/lib/order.js', 'domains/foreign/lib/culture.js']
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

test('모든 언어에 같은 문장이 있다', () => {
  assert.deepEqual(LANGUAGES.map((l) => l.code).sort(), ['ko', ...Object.keys(PACKS)].sort())
  for (const [code, pack] of Object.entries(PACKS)) {
    assert.deepEqual(Object.keys(messages).filter((key) => !pack.messages[key]), [], code)
    assert.deepEqual(Object.keys(pack.messages).filter((key) => !messages[key]), [], `${code}에만 있는 문장`)
    assert.ok(pack.TITLE && !HANGUL.test(pack.TITLE))
  }
})

test('값 자리와 태그가 모든 언어에서 같다', () => {
  const slots = (s) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort()
  const tags = (s) => (s.match(/<\/?b>|<br>/g) ?? []).sort()
  for (const pack of Object.values(PACKS)) for (const [ko, en] of Object.entries(pack.messages)) {
    if (typeof en === 'string') assert.deepEqual(tags(en), tags(ko), ko)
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
  assert.equal(placeName('대구'), 'Daegu') // 이름이 '구'로 끝나는 시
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

test('중국어, 일본어, 베트남어로 이름을 옮긴다', () => {
  const said = (fn, ...names) => ['zh-CN', 'zh-TW', 'ja', 'vi'].map((code) => PACKS[code][fn](...names))
  assert.deepEqual(said('storeName', '순희네흑돼지'), ['Sunhuine 黑猪肉', 'Sunhuine 黑豬肉', 'スンヒネ黒豚', 'Heo đen Sunhuine'])
  assert.deepEqual(said('storeName', '교촌치킨서귀포1호점'), ['桥村炸鸡 西归浦1号店', '橋村炸雞 西歸浦1號店', 'キョチョンチキン 西帰浦1号店', 'Kyochon Chicken (chi nhánh Seogwipo số 1)'])
  assert.deepEqual(said('storeName', '쇠소깍횟집본점(2층)'), ['Soesokkak 生鱼片店总店 2楼', 'Soesokkak 生魚片店總店 2樓', 'スェソカク刺身店本店 2階', 'Quán gỏi cá Soesokkak (quán chính) tầng 2'])
  assert.deepEqual(said('storeName', '도미노피자 강남역점'), ['达美乐披萨 江南站店', '達美樂披薩 江南站店', 'ドミノ・ピザ 江南駅店', "Domino's Pizza (chi nhánh ga Gangnam)"])
  assert.deepEqual(said('storeName', '랜딩 다이닝(Landing Dining)'), Array(4).fill('Landing Dining'))
  assert.deepEqual(said('menuName', '흑돼지오겹살,갈치조림'), ['带皮黑猪五花肉、酱炖带鱼', '帶皮黑豬五花肉、醬燉白帶魚', '黒豚オギョプサル（皮付きバラ肉）、太刀魚の煮付け', 'Ba chỉ heo đen còn da, Cá hố kho'])
  assert.deepEqual(said('placeName', '제주시', '애월읍'), ['济州市涯月邑', '濟州市涯月邑', '済州市エウォル邑', 'Aewol-eup, Jeju-si'])
  assert.deepEqual(said('placeName', '경남', '고성군'), ['庆尚南道固城郡', '慶尚南道固城郡', '慶尚南道固城郡', 'Goseong-gun, Gyeongnam'])
  assert.deepEqual(said('placeName', '강원', '고성군').slice(0, 3), ['江原道高城郡', '江原道高城郡', '江原道高城郡'])
  assert.deepEqual(said('placeName', '서울', '성동구', '성수동1가').slice(0, 2), ['首尔城东区圣水洞1街', '首爾城東區聖水洞1街'])
  assert.deepEqual(said('mapName', '협재 해수욕장'), ['Hyeopjae 海水浴场', 'Hyeopjae 海水浴場', 'ヒョプチェ海水浴場', 'Bãi biển Hyeopjae'])
  for (const pack of Object.values(PACKS)) {
    for (const empty of [null, undefined, '']) for (const fn of ['placeName', 'storeName', 'menuName', 'bizName']) assert.equal(pack[fn](empty), '')
    for (const name of [...DISTRICTS, ...Object.values(EMD_BY_DISTRICT).flat()]) assert.ok(!HANGUL.test(pack.placeName(name)), name)
    for (const biz of BIZ_TYPE) assert.ok(!HANGUL.test(pack.bizName(biz)), biz)
    for (const name of ['일주서로', '애월로1길', '태위로215번길', '서울역', '종로', '한라초등학교', '새별오름', '노형오거리']) assert.ok(!HANGUL.test(pack.mapName(name)), name)
  }
})

test('가타카나로 소리를 적는다', () => {
  const examples = { 제주: 'チェジュ', 강남: 'カンナム', 해운대: 'ヘウンデ', 부산: 'プサン', 종로: 'チョンノ', 신라: 'シルラ', 낙동강: 'ナクトンガン', 애월: 'エウォル', 희네: 'ヒネ' }
  for (const [ko, kana] of Object.entries(examples)) assert.equal(katakana(ko), kana)
})

test('네 언어로 검색해도 한국어로 바꿔 찾는다', () => {
  const stores = ['(주)우진해장국', '순희네흑돼지', null].map((store_name) => ({ store_name }))
  const cases = [
    [zhCN, '黑猪肉涯月', '흑돼지 애월'], [zhCN, '西归浦市', '서귀포'], [zhCN, 'Ujin 解酒汤', '(주)우진해장국'], [zhTW, '釜山 豬肉湯飯', '부산 돼지국밥'],
    [ja, '済州 黒豚', '제주 흑돼지'], [ja, 'スンヒネ', '순희네'], [ja, '明洞の焼肉', '명동 구이'],
    [vi, 'heo đen Aewol', '흑돼지 애월'], [vi, 'com tron', '비빔밥'], [vi, 'nhà hàng hải sản', '해물'],
  ]
  for (const [pack, text, ko] of cases) assert.equal(pack.toKorean(text, stores), ko)
  for (const pack of [zhCN, zhTW, ja, vi]) for (const text of ['갈치 조림', 'zzzz', '']) assert.equal(pack.toKorean(text, stores), text)
})

test('휴대폰에 맞춰 둔 언어를 미리 받는다', () => {
  for (const [tags, code] of [[['zh-Hant-HK', 'en'], 'zh-TW'], [['zh'], 'zh-CN'], [['fr', 'ja-JP'], 'ja'], [['vi-VN'], 'vi'], [['fr'], 'en'], [['ko-KR'], 'ko']]) assert.equal(deviceLanguage(tags), code)
})
