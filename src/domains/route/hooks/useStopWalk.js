// domains/route/hooks/useStopWalk.js — 고른 정류장에서 가게까지 걷는 길 { seconds, meters, line }. 없으면 null
import { useEffect, useMemo, useRef, useState } from 'react';
import { ROADS } from '../lib/areas';

/** stop이 없으면 아무것도 하지 않는다 */
export function useStopWalk(store, stop) {
  const on = Boolean(store && stop);
  const [found, setFound] = useState(null); // { id: 정류장, walk }
  const worker = useRef(null);
  useEffect(() => {
    if (!on) return;
    const mine = new Worker(new URL('../lib/route.worker.js', import.meta.url), { type: 'module' });
    worker.current = mine;
    mine.onmessage = ({ data }) => setFound(data);
    return () => { mine.terminate(); setFound(null); };
  }, [on]);
  useEffect(() => {
    if (on) worker.current.postMessage({ id: stop.id, folder: `/assets/route/${ROADS}`, start: [stop.lng, stop.lat], goal: [store.lng, store.lat], onlyWalk: true });
  }, [on, stop?.id, store?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => (found?.walk && !found.walk.error && found.id === stop?.id ? found.walk : null), [found, stop?.id]);
}
