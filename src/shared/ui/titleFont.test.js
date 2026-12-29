// node --test src/shared/ui/titleFont.test.js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { GRADES } from '../../domains/stamps/lib/stamps.js'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const range = read('./titleFont.css').match(/unicode-range:([^;]+);/)[1]
const drawn = new Set(range.split(',').map((code) => String.fromCodePoint(parseInt(code.trim().slice(2), 16))))

// 제목 글꼴로 보이는 문구와 그 문구가 있는 파일
const TITLES = [
  ['바른인증식당', '../../domains/restaurant/pages/Home.jsx'],
  ['바른인증식당', '../../domains/auth/pages/Login.jsx'],
  ...['mobile/WelcomeMobile', 'desktop/WelcomeDesktop'].flatMap((name) =>
    ['바른인증식당', '어디서 드시든,', '안심되는 밥상'].map((text) => [text, `../../domains/welcome/components/${name}.jsx`])),
  ['내 밥도장', '../../domains/stamps/pages/Stamps.jsx'],
  ['아직 빈 밥상이에요', '../../domains/stamps/components/GradeCard.jsx'],
]

test('제목 문구를 바꾸면 이 시험의 문구도 바꾼다', () => {
  for (const [text, path] of TITLES) assert.ok(read(path).includes(`tr('${text}')`), `${path}: ${text}`)
})

test('제목에 쓰는 글자를 모두 그렸다', () => {
  const used = [...TITLES.map(([text]) => text), ...GRADES.map((grade) => grade.name)].join('')
  assert.deepEqual([...new Set(used)].filter((ch) => !drawn.has(ch)), [])
})
