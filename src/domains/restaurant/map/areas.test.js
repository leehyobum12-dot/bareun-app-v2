// 실행: node --test src/domains/restaurant/map/areas.test.js
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ALL_AREAS, areaOfProvince, areaOfTile, AREAS } from './areas.js'

const MIN_ZOOM = 7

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
    for (const file of JSON.parse(readFileSync(`public/assets/map/${area.folder}/index.json`))) {
      const data = readFileSync(`public/assets/map/${area.folder}/${file}.bin`)
      const index = JSON.parse(data.subarray(4, 4 + data.readUInt32LE(0)))
      for (const key of Object.keys(index)) {
        const [z, x, y] = key.split('/').map(Number)
        assert.ok(z >= MIN_ZOOM)
        const found = areaOfTile(z, x, y)
        assert.ok(!found || found === area, `${area.folder} ${key}`) // 상자의 바로 바깥 칸은 자료에 있어도 쓰지 않는다
      }
    }
  }
})

test('자료가 없는 곳은 찾지 않는다', () => {
  assert.equal(areaOfTile(12, 3491, 1586), undefined) // 서울
  assert.equal(areaOfProvince('서울특별시'), undefined)
  for (const province of ['부산광역시', '대구광역시', '울산광역시']) assert.equal(areaOfProvince(province).folder, 'yeongnam-20261216')
  assert.deepEqual(ALL_AREAS, [126.08, 33.08, 129.5, 36.3])
})
