// domains/restaurant/map/tiles.js — 우리 사이트에 올려 둔 지도 자료 읽기
// 파일을 만드는 방법과 모양은 tools/map/README.md, tools/map/build.py
import { gunzipSync } from 'fflate';
import { mapNamer } from '@/core/i18n';
import { renameTile } from './rename';

const MAP_DATA = '/assets/map/jeju-20261216';
const BUNDLE_ZOOM = 12; // 이보다 먼 단계는 모두 base 파일에 들어 있다
const RETRY_MS = [500, 2000];

// 지도가 받은 버퍼를 worker로 옮기고 나면 다시 쓸 수 없어 매번 새로 만든다
const emptyTile = () => ({ data: new ArrayBuffer(0) });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function download(file) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(`${MAP_DATA}/${file}`);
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

const bundleNames = () => once('index', async () => new Set(await (await download('index.json')).json()));

const bundle = (name) => once(name, async () => {
  const buffer = await (await download(`${name}.bin`)).arrayBuffer();
  const headLength = new DataView(buffer).getUint32(0, true);
  const head = new TextDecoder().decode(new Uint8Array(buffer, 4, headLength));
  return { buffer, index: JSON.parse(head), start: 4 + headLength };
});

/** 지도가 열리기 전에 첫 화면에 쓸 자료를 받아 둔다 */
export function preloadTiles() {
  return Promise.all([bundle('base'), bundleNames()]);
}

/** maplibregl.addProtocol에 넘기는 함수. 주소는 jeju://z/x/y */
export async function loadTile({ url }) {
  const key = url.split('://')[1];
  const [z, x, y] = key.split('/').map(Number);
  const shift = z - BUNDLE_ZOOM;
  const name = shift < 0 ? 'base' : `${x >> shift}-${y >> shift}`;
  if (!(await bundleNames()).has(name)) return emptyTile(); // 바다
  const { buffer, index, start } = await bundle(name);
  const found = index[key];
  if (!found) return emptyTile();
  const tile = gunzipSync(new Uint8Array(buffer, start + found[0], found[1]));
  const rename = mapNamer();
  return { data: (rename ? renameTile(tile, rename) : tile).buffer };
}
