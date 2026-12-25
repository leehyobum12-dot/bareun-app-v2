// 실행: node --test src/domains/restaurant/map/rename.test.js
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { mapName } from '../../../core/i18n/en/names.js'
import { renameTile } from './rename.js'

const DIR = new URL('../../../../public/assets/map/', import.meta.url)
const file = readFileSync(new URL(`${readdirSync(DIR).find((name) => name.startsWith('jeju'))}/9-436-205.bin`, DIR)) // 제주시가 있는 칸
const head = file.readUInt32LE(0)
const tiles = Object.values(JSON.parse(file.subarray(4, 4 + head))).map(([start, size]) => new Uint8Array(gunzipSync(file.subarray(4 + head + start, 4 + head + start + size))))
const features = (tile) => Object.entries(new VectorTile(new PbfReader(tile)).layers).flatMap(([name, layer]) =>
  Array.from({ length: layer.length }, (_, i) => {
    const f = layer.feature(i)
    return { name, props: { ...f.properties }, shape: JSON.stringify(f.loadGeometry()) }
  }))

test('이름만 영어로 바뀌고 모양과 다른 값은 그대로다', () => {
  let names = 0
  for (const tile of tiles) {
    const before = features(tile)
    const after = features(renameTile(tile, mapName))
    assert.equal(after.length, before.length)
    before.forEach((f, i) => {
      if (/[가-힣]/.test(f.props.name)) {
        names++
        assert.equal(after[i].props.name, mapName(f.props.name))
        assert.doesNotMatch(after[i].props.name, /[가-힣]/)
      }
      assert.deepEqual({ ...after[i], props: { ...after[i].props, name: '' } }, { ...f, props: { ...f.props, name: '' } })
    })
  }
  assert.ok(names > 10)
})

test('바꿀 이름이 없으면 받은 조각을 그대로 쓴다', () => {
  const english = renameTile(tiles[0], mapName)
  assert.equal(renameTile(english, mapName), english)
})
