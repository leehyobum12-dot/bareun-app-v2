// domains/restaurant/map/tiles.js — 우리 사이트에 올려 둔 지도 자료 읽기
// 파일을 만드는 방법과 모양은 tools/map/README.md, tools/map/build.py
import { gunzipSync } from 'fflate';
import { mapNamer } from '@/core/i18n';
import { areaOfProvince, areaOfTile, LOW } from './areas';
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

const MAX_KEPT = 40; // 넓은 도시를 오래 돌아다녀도 메모리가 계속 늘지 않게 한다

/** 한 번 받은 것은 다시 받지 않는다. 실패한 것은 기억하지 않아 다음에 다시 시도한다 */
const cache = new Map();
function once(key, load) {
  const loaded = cache.get(key) ?? load().catch((e) => { cache.delete(key); throw e; });
  cache.delete(key); // 방금 쓴 것을 맨 뒤로 옮긴다
  cache.set(key, loaded);
  if (cache.size > MAX_KEPT) cache.delete(cache.keys().next().value); // 가장 오래 안 쓴 것
  return loaded;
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
  for (const folder of folders) bundleNames(folder).then((names) => names.has('base') && bundle(`${folder}/base`)).catch(() => {});
}

/** 이 칸이 들어 있는 파일. 9~11단계는 도시에서만 넷으로 나뉜다(10-x-y). 9~11단계를 나누지 않은 지역(제주)은 11단계까지 모두 base에 있다 */
export function bundleOf(names, z, x, y) {
  if (z < 9) return `7-${x >> (z - 7)}-${y >> (z - 7)}`;
  if (z >= 12) return `${x >> (z - 12)}-${y >> (z - 12)}`;
  const middle = `9-${x >> (z - 9)}-${y >> (z - 9)}`;
  const quarter = `10-${x >> (z - 10)}-${y >> (z - 10)}`;
  if (z >= 10 && names.has(quarter)) return quarter;
  return names.has(middle) ? middle : 'base';
}

/** maplibregl.addProtocol에 넘기는 함수. 주소는 store-map://z/x/y */
export async function loadTile({ url }) {
  const key = url.split('://')[1];
  const [z, x, y] = key.split('/').map(Number);
  const folder = z < 9 ? LOW : areaOfTile(z, x, y)?.folder;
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
