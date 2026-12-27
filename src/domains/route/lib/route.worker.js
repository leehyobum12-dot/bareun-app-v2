// domains/route/lib/route.worker.js — 길찾기 계산을 화면과 따로 돌린다. 먼 길은 몇 초 걸려서 화면이 멈추지 않게 한다
// 출발한 곳은 이 기기 안에서만 쓴다. 밖으로 나가는 요청은 길 자료 파일의 이름뿐이다
import { unpack } from './graph.js';
import { guide, sightsAround } from './guide.js';
import { filesAt, findRoutes, join } from './tiles.js';

const RETRY_MS = [500, 2000];
const MAX_KEPT = 60;

async function download(address, read) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(address);
      if (!res.ok) throw new Error(`길 자료 ${address} ${res.status}`);
      return await read(res);
    } catch (e) {
      if (i === RETRY_MS.length) throw e;
      await new Promise((done) => setTimeout(done, RETRY_MS[i]));
    }
  }
}

const kept = new Map();
function once(address, read) {
  const loaded = kept.get(address) ?? download(address, read).catch((e) => { kept.delete(address); throw e; });
  kept.delete(address);
  kept.set(address, loaded);
  if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value);
  return loaded;
}

let last = { key: null, graph: null }; // 이동 방법이나 출발지를 바꿔도 같은 칸이면 다시 잇지 않는다
async function load(folder, files, skip) {
  const key = `${files} ${skip}`;
  if (last.key !== key) {
    const parts = await Promise.all(files.map((file) => once(`${folder}/${file}.bin`, async (res) => ({ ...unpack(new Uint8Array(await res.arrayBuffer())), main: file.startsWith('main') }))));
    last = { key, graph: join(parts, skip) };
  }
  return last.graph;
}

const withSteps = (graph, route) => {
  if (route.error) return { error: route.error };
  const { seconds, meters, line } = route;
  return { seconds, meters, line, steps: guide(graph, route) };
};

self.onmessage = async ({ data: { id, folder, start, goal, storeName } }) => {
  try {
    const index = await once(`${folder}/index.json`, (res) => res.json());
    if (!start) {
      const graph = await load(folder, filesAt(index, goal));
      self.postMessage({ id, sights: sightsAround(graph, goal, storeName) });
      return;
    }
    const { graph, car, walk } = await findRoutes(index, (files, skip) => load(folder, files, skip), start, goal);
    self.postMessage({ id, routes: { car: withSteps(graph, car), walk: withSteps(graph, walk) } });
  } catch (e) {
    self.postMessage({ id, failed: String(e?.message ?? e) });
  }
};
