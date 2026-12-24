// domains/restaurant/map/rename.js — 지도 조각에 적힌 한국어 이름을 다른 말로 바꾼다
//
// 조각은 벡터 타일(MVT) 모양의 프로토콜 버퍼다: 조각.layers(3) > 층.values(4) > 값.string_value(1).
// 이 세 단계만 다시 쓰고 나머지는 그대로 옮긴다. https://github.com/mapbox/vector-tile-spec
const LAYERS = 3;
const VALUES = 4;
const STRING = 1;
const BYTES = 2; // 길이가 앞에 적힌 값의 종류
const HANGUL = /[가-힣]/;

const decoder = new TextDecoder();
const encoder = new TextEncoder();

function readNumber(bytes, at) {
  let value = 0;
  for (let shift = 1; ; shift *= 128) {
    const byte = bytes[at++];
    value += (byte & 127) * shift;
    if (byte < 128) return [value, at];
  }
}

function writeNumber(value) {
  const out = [];
  while (value > 127) {
    out.push((value % 128) + 128);
    value = Math.floor(value / 128);
  }
  return [...out, value];
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** field 번호의 값을 change로 바꾼다. 바뀐 것이 없으면 받은 것을 그대로 돌려준다 */
function mapField(bytes, field, change) {
  const parts = [];
  let copied = 0;
  let at = 0;
  while (at < bytes.length) {
    const start = at;
    let tag;
    [tag, at] = readNumber(bytes, at);
    const type = tag % 8;
    if (type === BYTES) {
      let length;
      [length, at] = readNumber(bytes, at);
      const body = bytes.subarray(at, at + length);
      at += length;
      if ((tag - type) / 8 !== field) continue;
      const next = change(body);
      if (next === body) continue;
      parts.push(bytes.subarray(copied, start), writeNumber(tag), writeNumber(next.length), next);
      copied = at;
    } else if (type === 0) [, at] = readNumber(bytes, at);
    else at += type === 1 ? 8 : 4;
  }
  return parts.length ? concat([...parts, bytes.subarray(copied)]) : bytes;
}

/** @param {Uint8Array} tile @param {(name: string) => string} rename */
export const renameTile = (tile, rename) =>
  mapField(tile, LAYERS, (layer) => mapField(layer, VALUES, (value) => mapField(value, STRING, (text) => {
    const name = decoder.decode(text);
    return HANGUL.test(name) ? encoder.encode(rename(name)) : text;
  })));
