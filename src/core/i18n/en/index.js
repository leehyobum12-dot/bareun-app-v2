// 영어 자료. 영어를 고른 사람만 받는다 (core/i18n/index.js의 loadLanguage)
import { legal } from './legal.js'
import { messages as screens } from './messages.js'

export const TITLE = 'Bareun Certified Restaurants'
export const messages = { ...screens, ...legal }
export { bizName, mapName, menuName, placeName, storeName, toKorean } from './names.js'
