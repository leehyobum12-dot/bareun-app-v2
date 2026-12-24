// 실행: node --test src/domains/restaurant/map/areas.test.js
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ALL_AREAS, areaOfProvince, areaOfTile, AREAS, LOW } from './areas.js'

const read = (path) => {
  const data = readFileSync(`public/assets/map/${path}.bin`)
  return JSON.parse(data.subarray(4, 4 + data.readUInt32LE(0)))
}
const list = (folder) => JSON.parse(readFileSync(`public/assets/map/${folder}/index.json`))

test('지역마다 지도 자료가 있고, 범위가 자료를 만든 범위와 같다', () => {
  const tool = readFileSync('tools/map/download.py', 'utf8')
  for (const { folder, box } of AREAS) {
    assert.ok(existsSync(`public/assets/map/${folder}/index.json`), folder)
    const made = tool.match(new RegExp(`"${folder.split('-')[0]}": \\((.+?)\\)`))[1].split(',').map(Number)
    assert.deepEqual(made, box, folder)
  }
})

test('한 칸이 두 지역의 자료에 들어 있지 않다', () => {
  for (const area of AREAS) {
    for (const file of list(area.folder)) {
      for (const key of Object.keys(read(`${area.folder}/${file}`))) {
        const [z, x, y] = key.split('/').map(Number)
        if (z < 9) continue // 멀리서 볼 때는 LOW를 쓴다
        const found = areaOfTile(z, x, y)
        assert.ok(!found || found === area, `${area.folder} ${key}`) // 상자의 바로 바깥 칸은 자료에 있어도 쓰지 않는다
      }
    }
  }
})

test('멀리서 보는 지도에 모든 지역의 7~8단계 칸이 들어 있다', () => {
  const low = new Set(list(LOW).flatMap((file) => Object.keys(read(`${LOW}/${file}`))))
  for (const { folder } of AREAS) {
    for (const file of list(folder).filter((name) => name === 'base' || name.startsWith('low-'))) {
      for (const key of Object.keys(read(`${folder}/${file}`))) {
        if (Number(key.split('/')[0]) < 9) assert.ok(low.has(key), `${folder} ${key}`)
      }
    }
  }
})

test('자료가 없는 곳은 찾지 않는다', () => {
  assert.equal(areaOfTile(12, 3497, 1603), undefined) // 대전
  assert.equal(areaOfProvince('대전광역시'), undefined)
  assert.equal(areaOfTile(12, 3492, 1586).folder, 'sudogwon-20261216') // 서울
  for (const province of ['부산광역시', '대구광역시', '울산광역시']) assert.equal(areaOfProvince(province).folder, 'yeongnam-20261216')
  assert.deepEqual(ALL_AREAS, [124.46, 33.08, 129.5, 38.26])
})
