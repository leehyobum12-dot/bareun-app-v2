// 일본어 자료. 이 언어를 고른 사람만 받는다 (i18n/index.js)
import { hanRules, makeNames, readPlaces } from '../names.js'
import { katakana } from './kana.js'
import { legal } from './legal.js'
import { messages as screens } from './messages.js'
import { PLACES as TEXT } from './places.js'
import * as words from './words.js'

export const TITLE = 'Bareun認証レストラン'
export const messages = { ...screens, ...legal }

// 시·도·시·군·구는 한자로, 읍·면·동은 소리로 적는다. 여행 안내에서 한자로 굳은 동네만 한자로 둔다
const PLACES = readPlaces(TEXT)
const FIXED = {
  '전체 지역': 'すべての地域', '전체 동네': 'すべてのエリア', 서울: 'ソウル', 부산: '釜山', 대구: '大邱', 인천: '仁川', 대전: '大田', 울산: '蔚山', 세종: '世宗', 경기: '京畿道', 강원: '江原道', 충북: '忠清北道', 충남: '忠清南道', 전북: '全羅北道', 전남광주: '全南光州', 경북: '慶尚北道', 경남: '慶尚南道', 제주: '済州',
  서울특별시: 'ソウル', 부산광역시: '釜山', 대구광역시: '大邱', 인천광역시: '仁川', 대전광역시: '大田', 울산광역시: '蔚山', 세종특별자치시: '世宗', 경기도: '京畿道', 강원특별자치도: '江原道', 충청북도: '忠清北道', 충청남도: '忠清南道', 전북특별자치도: '全羅北道', 전남광주통합특별시: '全南光州', 경상북도: '慶尚北道', 경상남도: '慶尚南道', 제주특별자치도: '済州', 제주도: '済州島',
  명동: '明洞', 인사동: '仁寺洞', 이태원: '梨泰院', 이태원동: '梨泰院洞', 홍대: '弘大', 신촌: '新村', 강남: '江南', 한라산: '漢拏山', 센텀: 'センタム',
}
const UNIT = { 시: '市', 군: '郡', 구: '区', 읍: '邑', 면: '面', 동: '洞', 리: '里' }
const base = (ko) => {
  for (const unit of '시구군') {
    const name = PLACES.get(ko + unit)
    if (name) return name.slice(0, -1)
  }
  return null
}
const place = (name, before = '') => {
  const known = FIXED[name] ?? PLACES.get(`${before.split(' ').at(-1)} ${name}`) ?? PLACES.get(name)
  if (known) return known
  const [, town, no] = name.match(/^(.+동|.+로)(\d)가$/) ?? [] // 성수동1가, 종로3가
  if (town) return `${town.endsWith('로') ? base(town) ?? `${katakana(town.slice(0, -1))}路` : place(town, before)}${no}街`
  const [, stem, num, unit] = name.match(/^([가-힣]+?)(\d*)([시군구읍면동리])$/) ?? []
  return stem ? `${katakana(stem)}${num}${UNIT[unit]}` : base(name) ?? katakana(name)
}

export const { bizName, mapName, menuName, placeName, storeName, toKorean } = makeNames(words, {
  ...hanRules,
  sound: katakana,
  place: (ko) => FIXED[ko] ?? PLACES.get(ko) ?? base(ko),
  places: hanRules.places(place, FIXED),
  road: (name, [, start, kind, beon], mapName) => (/^\d/.test(kind) ? `${mapName(start)}${kind}${beon && '番'}ギル` : base(start + kind) ?? (base(start) ?? katakana(start)) + { 대로: '大路', 로: '路', 길: 'ギル' }[kind]),
  branch: (where, kind) => where + { 점: '店', 본점: '本店', 직영점: '直営店' }[kind],
  unit: (n, unit) => ({ 층: `${n}階`, 호: `${n}号`, 가: `${n}街`, 시: n === '24' ? '24時間' : `${n}時`, 시간: `${n}時間`, 분: `${n}分` })[unit],
  comma: '、',
  plain: (text) => text.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\dー]/gu, ''),
  aliases: {
    黒豚: '흑돼지', 豚肉: '돼지', 豚: '돼지', 牛肉: '소고기', 牛: '소고기', 韓牛: '한우', 鶏肉: '닭', 鶏: '닭', 羊: '양', 鴨: '오리', 焼肉: '구이', 焼き肉: '구이', サムギョプサル: '겹살', カルビ: '갈비', ユッケ: '육회', スープ: '탕', 鍋: '전골', クッパ: '국밥', 麺: '국수', 冷麺: '냉면', そば: '메밀', うどん: '우동', ラーメン: '라멘', お粥: '죽', おかゆ: '죽', 海鮮: '해물', 刺身: '회', 刺し身: '회', 魚: '회', 太刀魚: '갈치', さば: '고등어', 鯖: '고등어', サバ: '고등어', タコ: '낙지', うなぎ: '장어', ウナギ: '장어', カニ: '게장', 蟹: '게장', アワビ: '전복', あわび: '전복', ウニ: '성게', うに: '성게',
    寿司: '초밥', すし: '초밥', チキン: '치킨', トッポギ: '떡볶이', トッポッキ: '떡볶이', キンパ: '김밥', キンパプ: '김밥', 海苔巻き: '김밥', ビビンバ: '비빔밥', ビビンパ: '비빔밥', 豆腐: '두부', スンドゥブ: '순두부', チゲ: '찌개', キムチ: '김치', キムチチゲ: '김치찌개', 参鶏湯: '삼계탕', サムゲタン: '삼계탕', しゃぶしゃぶ: '샤브', ピザ: '피자', パスタ: '파스타', ハンバーガー: '버거', ステーキ: '스테이크', コーヒー: '커피', スイーツ: '디저트', 韓国料理: '한식', 日本料理: '일식', 中華: '중식', 洋食: '양식', 食べ放題: '뷔페', ミョンドン: '명동', プサン: '부산', チェジュ: '제주',
    近く: '', おすすめ: '', おいしい: '', 美味しい: '', グルメ: '', の: '', レストラン: '식당', お店: '식당',
  },
})
