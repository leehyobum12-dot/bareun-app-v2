// 실행: node --test src/domains/restaurant/map/areas.test.js
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ALL_AREAS, areaOfTile, areasOfProvince, AREAS, LOW } from './areas.js'
import { PROVINCES } from '../lib/regions.js'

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
    for (const file of list(folder).filter((name) => name.startsWith('low-'))) {
      for (const key of Object.keys(read(`${folder}/${file}`))) {
        if (Number(key.split('/')[0]) < 9) assert.ok(low.has(key), `${folder} ${key}`)
      }
    }
  }
})

test('식당이 있는 곳마다 지도가 한 지역씩 이어져 있다', () => {
  const folder = (lng, lat) => {
    const y = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 4096
    return areaOfTile(12, Math.floor(((lng + 180) / 360) * 4096), Math.floor(y))?.folder.split('-')[0]
  }
  const places = {
    서울: [126.98, 37.57, 'sudogwon'], 천안: [127.15, 36.81, 'sudogwon'], 춘천: [127.73, 37.88, 'sudogwon'], 세종: [127.29, 36.48, 'seonam'], 대전: [127.38, 36.35, 'seonam'], 광주: [126.85, 35.16, 'seonam'],
    여수: [127.66, 34.76, 'seonam'], 부산: [129.08, 35.18, 'yeongnam'], 포항: [129.37, 36.02, 'yeongnam'], 통영: [128.43, 34.85, 'yeongnam'], 강릉: [128.88, 37.75, 'gangwon'], 고성: [128.47, 38.38, 'gangwon'],
    울릉: [130.9, 37.48, 'gangwon'], 홍도: [125.2, 34.68, 'seonam'], 철원_북쪽: [127.3, 38.3, 'cheorwon'], 완도_보길도: [126.55, 34.15, 'jeju'], 추자도: [126.3, 33.96, 'jeju'], 마라도: [126.27, 33.12, 'jeju'],
  }
  for (const [name, [lng, lat, area]] of Object.entries(places)) assert.equal(folder(lng, lat), area, name)
  assert.equal(folder(125.75, 39.03), undefined) // 북한
  for (const province of Object.keys(PROVINCES)) assert.ok(areasOfProvince(province).length, province)
  assert.deepEqual(ALL_AREAS, [124.46, 32.9, 131.47, 38.81])
})
