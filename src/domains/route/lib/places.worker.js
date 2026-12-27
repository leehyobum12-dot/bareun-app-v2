// domains/route/lib/places.worker.js — 전국 장소 이름을 화면과 따로 받아 찾는다. 적은 글자는 이 기기 밖으로 나가지 않는다
import { download } from './download.js';
import { unpack } from './graph.js';
import { findPlaces, PLACE_FILES, readPlaces } from './places.js';

let places = [];
let asked = null; // 마지막으로 찾은 말
let ready = 0;

function answer() {
  if (!asked) return;
  const done = ready === PLACE_FILES.length;
  const list = findPlaces(places, asked.text, asked.near);
  if (done || list.length) self.postMessage({ text: asked.text, list });
}

self.onmessage = ({ data }) => {
  if (data.text !== undefined) {
    asked = data;
    answer();
    return;
  }
  for (const file of PLACE_FILES) {
    download(`${data.folder}/${file}.bin`, async (res) => readPlaces(unpack(new Uint8Array(await res.arrayBuffer()))))
      .then((more) => { places = places.concat(more); ready++; answer(); })
      .catch(() => self.postMessage({ failed: true }));
  }
};
