// 베트남어 자료. 이 언어를 고른 사람만 받는다 (i18n/index.js)
import { placeName as romanPlace } from '../en/names.js'
import { latin, makeNames } from '../names.js'
import { legal } from './legal.js'
import { messages as screens } from './messages.js'
import * as words from './words.js'

export const TITLE = 'Nhà hàng chứng nhận Bareun'
export const messages = { ...screens, ...legal }

const FIXED = { '전체 지역': 'Tất cả khu vực', '전체 동네': 'Tất cả các phường' }
const bare = (text) => text.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\d]+/gu, ' ').trim()

/** 베트남어는 꾸미는 말이 뒤에 온다. 뜻을 옮긴 말을 거꾸로 놓고 고유한 이름을 뒤에 붙인다: 순희네흑돼지식당 Nhà hàng heo đen Sunhuine */
const phrase = (list) => {
  const groups = [[]]
  for (const item of list) (/[\p{L}\d]/u.test(item[0]) && item[0] !== 'và' ? groups.at(-1) : (groups.push([], []), groups.at(-2))).push(item)
  return groups.map((group) => {
    const common = group.filter(([text, meaning]) => meaning && text[0] === text[0].toLowerCase())
    return [...[...common].reverse(), ...group.filter((item) => !common.includes(item))].map(([text]) => text).join(' ')
  }).filter(Boolean).join(' ')
}

export const { bizName, mapName, menuName, placeName, storeName, toKorean } = makeNames(words, {
  sound: latin,
  phrase,
  place: latin,
  places: (names) => [...names].reverse().map((name) => FIXED[name] ?? romanPlace(name)).join(', '),
  road: () => null, // 길 이름은 표지판의 로마자 그대로 둔다
  branch: (where, kind, named) => (kind === '본점' || named ? `(${kind === '본점' ? 'quán chính' : 'chi nhánh'}${where && ` ${where}`})` : ''),
  unit: (n, unit) => ({ 층: `tầng ${n}`, 호: `số ${n}`, 가: `${n}-ga`, 시: n === '24' ? '24 giờ' : `${n} giờ`, 시간: `${n} giờ`, 분: `${n} phút` })[unit],
  comma: ', ',
  plain: bare,
  aliases: {
    'thịt heo đen': '흑돼지', heo: '돼지', 'thịt heo': '돼지', 'thịt lợn': '돼지', 'heo đen': '흑돼지', 'lợn đen': '흑돼지', bò: '소고기', 'thịt bò': '소고기', gà: '닭', 'thịt gà': '닭', vịt: '오리', cừu: '양', dê: '염소', 'thịt nướng': '구이', nướng: '구이', bbq: '구이', 'ba chỉ': '겹살', 'ba rọi': '겹살', sườn: '갈비', lẩu: '전골', canh: '탕', súp: '탕', 'cơm canh': '국밥', mì: '국수', bún: '국수', phở: '쌀국수', 'mì lạnh': '냉면', cháo: '죽', 'hải sản': '해물', 'gỏi cá': '회', sashimi: '회', cá: '회', 'cá hố': '갈치', 'cá thu': '고등어', 'bạch tuộc': '낙지', lươn: '장어', cua: '게장', tôm: '새우', 'bào ngư': '전복', 'cầu gai': '성게',
    'gà rán': '치킨', 'gà hầm sâm': '삼계탕', 'bánh gạo cay': '떡볶이', tokbokki: '떡볶이', tteokbokki: '떡볶이', kimbap: '김밥', 'cơm cuộn': '김밥', 'cơm trộn': '비빔밥', bibimbap: '비빔밥', 'đậu phụ': '두부', 'đậu hũ': '두부', 'kim chi': '김치', 'cà phê': '커피', 'tráng miệng': '디저트', 'bít tết': '스테이크', buffet: '뷔페', 'món hàn': '한식', 'đồ hàn': '한식', 'món nhật': '일식', 'món trung': '중식', 'món âu': '양식', 'ăn vặt': '분식',
    'quán ăn': '식당', quán: '식당', 'nhà hàng': '식당', ngon: '', gần: '', 'gần đây': '', ở: '', tại: '', món: '',
  },
})
