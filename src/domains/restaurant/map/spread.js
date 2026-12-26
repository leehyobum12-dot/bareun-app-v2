// domains/restaurant/map/spread.js — 지도 이름표가 서로 가리지 않게 자리를 정한다

const GAP = 4;     // 이름표 사이 (px)
const REACH = 44;  // 제자리에서 이만큼까지만 옮긴다. 더 멀면 다른 지역의 이름표로 보인다 (px)
const ROUNDS = 400;

/** 두 이름표가 겹친 크기 [가로, 세로]. 겹치지 않으면 null */
function overlap(a, b) {
  const x = (a.w + b.w) / 2 + GAP - Math.abs(a.x - b.x);
  const y = (a.h + b.h) / 2 + GAP - Math.abs(a.y - b.y);
  return x > .5 && y > .5 ? [x, y] : null;
}

/** 보이는 곳 안에 있던 이름표는 밖으로 나가지 않게 한다. from: 제자리, size: 이름표의 너비나 높이 */
const keep = (at, from, size, low, high) => Math.max(Math.min(from, low + size / 2), Math.min(Math.max(from, high - size / 2), at));

/** 겹친 이름표를 조금씩 서로 밀어낸다. labels: [{ x, y, w, h }] (가운데 자리와 크기, px) */
function push(labels, view) {
  const now = labels.map((label) => ({ ...label }));
  for (let round = 0; round < ROUNDS; round++) {
    let crowded = false;
    for (let i = 0; i < now.length; i++) {
      for (let j = i + 1; j < now.length; j++) {
        const [a, b] = [now[i], now[j]];
        const over = overlap(a, b);
        if (!over) continue;
        crowded = true;
        const axis = over[0] < over[1] ? 'x' : 'y'; // 덜 움직여도 되는 쪽으로
        const side = Math.sign(a[axis] - b[axis]) || 1;
        const by = Math.min(over[axis === 'x' ? 0 : 1], 6) / 2;
        a[axis] += side * by;
        b[axis] -= side * by;
      }
    }
    if (!crowded) break;
    now.forEach((label, i) => {
      const { x, y } = labels[i];
      const far = Math.max(1, Math.hypot(label.x - x, label.y - y) / REACH);
      label.x = keep(x + (label.x - x) / far, x, label.w, view.left, view.right);
      label.y = keep(y + (label.y - y) / far, y, label.h, view.top, view.bottom);
    });
  }
  return now;
}

/**
 * 이름표마다 옮길 거리를 정한다.
 * places: [{ x, y, full: [너비, 높이], small: [너비, 높이], weight }]
 * view: 가려지지 않은 지도의 범위 { left, top, right, bottom }
 * 개수까지 적은 이름표로 자리가 모자라면 모두 이름만 적고, 그래도 모자라면 weight가 작은 곳부터 뺀다(확대하면 나온다).
 * 돌려주는 값: { small, offsets: [[dx, dy] 또는 뺀 곳은 null] }
 */
export function spread(places, view) {
  /** ids의 이름표를 놓아 본다. 끝내 겹친 것이 stuck */
  const place = (ids, size) => {
    const from = ids.map((i) => ({ x: places[i].x, y: places[i].y, w: places[i][size][0], h: places[i][size][1] }));
    const to = push(from, view);
    return {
      stuck: ids.filter((_, a) => to.some((other, b) => a !== b && overlap(to[a], other))),
      moves: new Map(ids.map((i, n) => [i, [Math.round(to[n].x - from[n].x), Math.round(to[n].y - from[n].y)]])),
    };
  };
  const done = (small, moves) => ({ small, offsets: places.map((_, i) => moves.get(i) ?? null) });

  let ids = places.map((_, i) => i);
  const full = place(ids, 'full');
  if (!full.stuck.length) return done(false, full.moves);

  let now = place(ids, 'small');
  const dropped = [];
  while (now.stuck.length) {
    const drop = now.stuck.reduce((least, i) => (places[i].weight < places[least].weight ? i : least));
    dropped.push(drop);
    ids = ids.filter((i) => i !== drop);
    now = place(ids, 'small');
  }
  // 다른 곳을 빼면서 자리가 났으면 식당이 많은 곳부터 다시 넣는다
  for (const i of dropped.sort((a, b) => places[b].weight - places[a].weight)) {
    const next = place([...ids, i], 'small');
    if (next.stuck.length) continue;
    ids.push(i);
    now = next;
  }
  return done(true, now.moves);
}
