// domains/route/hooks/useRoute.js — 가게까지 가는 길. 계산은 기기 안에서만 하고 출발한 곳을 어디에도 보내거나 저장하지 않는다
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCurrentPosition } from '@/core/utils/geo';
import { tr } from '@/core/i18n';
import { inRouteArea, ROADS } from '../lib/areas';

const WALK_FIRST = 1000; // 이보다 가까우면 걷는 길부터 보여 준다 (m)
const FOLDER = `/assets/route/${ROADS}`;
const NONE = [];

/** store가 없으면 아무것도 하지 않는다 */
export function useRoute(store) {
  const goal = useMemo(() => (store ? [store.lng, store.lat] : null), [store?.lng, store?.lat]); // eslint-disable-line react-hooks/exhaustive-deps
  const [start, setStart] = useState(null); // { at: [경도, 위도], mine: 내 위치인지, name: 이름으로 찾은 곳 }
  const [locating, setLocating] = useState(false);
  const [picking, setPicking] = useState(false); // 이름이나 지도로 출발할 곳을 고르는 중
  const [problem, setProblem] = useState(null);  // 내 위치를 쓰지 못한 까닭
  const [chosen, setChosen] = useState(null);    // 손님이 고른 이동 방법
  const [found, setFound] = useState(null);      // worker의 답 { routes } 또는 { failed }
  const [sights, setSights] = useState(NONE);
  const [tries, setTries] = useState(0);
  const asked = useRef(0);

  const locate = useCallback(async () => {
    const turn = ++asked.current;
    setLocating(true);
    setProblem(null);
    setPicking(false);
    try {
      const [lat, lng] = await getCurrentPosition({ precise: true });
      if (turn !== asked.current) return;
      if (inRouteArea([lng, lat])) setStart({ at: [lng, lat], mine: true });
      else {
        setProblem(tr('지금 계신 곳은 앱 안 길찾기가 되는 지역이 아니에요.'));
        setPicking(true);
      }
    } catch (e) {
      if (turn !== asked.current) return;
      setProblem(e.message);
      setPicking(true);
    } finally {
      if (turn === asked.current) setLocating(false);
    }
  }, []);

  // 화면을 닫으면 출발한 곳을 잊는다
  const id = store?.id;
  useEffect(() => {
    if (!id) return;
    locate();
    return () => {
      asked.current++;
      setStart(null);
      setChosen(null);
      setPicking(false);
      setProblem(null);
      setLocating(false);
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = useCallback((at, name = null) => {
    asked.current++;
    setLocating(false);
    setProblem(null);
    setPicking(false);
    setStart({ at, mine: false, name });
  }, []);

  // 계산은 따로 도는 worker가 한다. 화면을 닫으면 함께 끝나 받아 둔 자료와 출발한 곳이 남지 않는다
  const worker = useRef(null);
  const wanted = useRef(0); // 마지막으로 물은 것의 번호. 늦게 온 옛 답은 버린다
  useEffect(() => {
    if (!goal) return;
    const mine = new Worker(new URL('../lib/route.worker.js', import.meta.url), { type: 'module' });
    worker.current = mine;
    mine.onmessage = ({ data }) => {
      if (data.sights) setSights(data.sights);
      else if (data.id === wanted.current) setFound(data);
    };
    mine.onerror = () => setFound({ id: wanted.current, failed: true });
    mine.postMessage({ id: 0, folder: FOLDER, goal, storeName: store.store_name });
    return () => {
      mine.terminate();
      worker.current = null;
      setFound(null);
      setSights(NONE);
    };
  }, [goal]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setFound(null);
    if (goal && start) worker.current.postMessage({ id: ++wanted.current, folder: FOLDER, start: start.at, goal });
  }, [goal, start, tries]);

  const routes = found?.routes ?? null;
  const mode = chosen ?? (routes && !routes.walk.error && (routes.walk.meters < WALK_FIRST || routes.car.error) ? 'walk' : 'car');
  const route = routes?.[mode] ?? null; // 버스를 볼 때는 경로가 없다
  const failed = Boolean(found?.failed);

  return {
    goal, start, locating, picking: picking && mode !== 'bus', problem, mode, routes, route: route?.error ? null : route, error: route?.error ?? null, steps: route?.steps ?? NONE, sights,
    loading: Boolean(start) && !found, failed, retry: () => setTries((n) => n + 1),
    setMode: setChosen, locate, pick, startPicking: () => { asked.current++; setLocating(false); setPicking(true); },
    stopPicking: () => { setPicking(false); setProblem(null); },
  };
}
