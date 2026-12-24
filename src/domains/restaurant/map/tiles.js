// domains/restaurant/map/tiles.js — 우리 사이트에 올려 둔 지도 자료 읽기
// 파일을 만드는 방법과 모양은 tools/map/README.md, tools/map/build.py
import { gunzipSync } from 'fflate';
import { mapNamer } from '@/core/i18n';
import { areaOfProvince, areaOfTile } from './areas';
import { renameTile } from './rename';

const RETRY_MS = [500, 2000];

// 지도가 받은 버퍼를 worker로 옮기고 나면 다시 쓸 수 없어 매번 새로 만든다
const emptyTile = () => ({ data: new ArrayBuffer(0) });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function download(file) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(`/assets/map/${file}`);
      if (!res.ok) throw new Error(`지도 자료 ${file} ${res.status}`);
      return res;
    } catch (e) {
      if (i === RETRY_MS.length) throw e;
      await wait(RETRY_MS[i]);
    }
  }
}

/** 한 번 받은 것은 다시 받지 않는다. 실패한 것은 기억하지 않아 다음에 다시 시도한다 */
const cache = new Map();
function once(key, load) {
  if (!cache.has(key)) {
    cache.set(key, load().catch((e) => { cache.delete(key); throw e; }));
  }
  return cache.get(key);
}

const bundleNames = (folder) => once(folder, async () => new Set(await (await download(`${folder}/index.json`)).json()));

const bundle = (path) => once(path, async () => {
  const buffer = await (await download(`${path}.bin`)).arrayBuffer();
  const headLength = new DataView(buffer).getUint32(0, true);
  const head = new TextDecoder().decode(new Uint8Array(buffer, 4, headLength));
  return { buffer, index: JSON.parse(head), start: 4 + headLength };
});

/** 볼 지역이 정해지면 지도가 열리기 전에 첫 화면에 쓸 자료를 받아 둔다. 실패하면 지도가 그릴 때 다시 받는다 */
export function preloadTiles(regions) {
  const folders = new Set(regions.map((r) => areaOfProvince(r.province)?.folder).filter(Boolean));
  for (const folder of folders) Promise.all([bundle(`${folder}/base`), bundleNames(folder)]).catch(() => {});
}

/** 이 칸이 들어 있는 파일. 9~11단계를 나누지 않은 지역(제주)은 11단계까지 모두 base에 있다 */
export function bundleOf(names, z, x, y) {
  if (z >= 12) return `${x >> (z - 12)}-${y >> (z - 12)}`;
  const middle = `9-${x >> (z - 9)}-${y >> (z - 9)}`;
  return z >= 9 && names.has(middle) ? middle : 'base';
}

/** maplibregl.addProtocol에 넘기는 함수. 주소는 store-map://z/x/y */
export async function loadTile({ url }) {
  const key = url.split('://')[1];
  const [z, x, y] = key.split('/').map(Number);
  const folder = areaOfTile(z, x, y)?.folder;
  if (!folder) return emptyTile();
  const names = await bundleNames(folder);
  const name = bundleOf(names, z, x, y);
  if (!names.has(name)) return emptyTile(); // 자료가 없는 바다
  const { buffer, index, start } = await bundle(`${folder}/${name}`);
  const found = index[key];
  if (!found) return emptyTile();
  const tile = gunzipSync(new Uint8Array(buffer, start + found[0], found[1]));
  const rename = mapNamer();
  return { data: (rename ? renameTile(tile, rename) : tile).buffer };
}
