// domains/route/hooks/useRoute.js — 가게까지 가는 길. 계산은 기기 안에서만 하고 출발한 곳을 어디에도 보내거나 저장하지 않는다
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCurrentPosition } from '@/core/utils/geo';
import { tr } from '@/core/i18n';
import { routeAreaAt } from '../lib/areas';
import { readGraph } from '../lib/graph';
import { findRoute } from '../lib/search';
import { guide, sightsAround } from '../lib/guide';

const WALK_FIRST = 1000; // 이보다 가까우면 걷는 길부터 보여 준다 (m)

async function loadGraph(file) {
  const res = await fetch(`/assets/route/${file}.bin`);
  if (!res.ok) throw new Error(`길 자료 ${file} ${res.status}`);
  return readGraph(new Uint8Array(await res.arrayBuffer()));
}

/** store가 없으면 아무것도 하지 않는다 */
export function useRoute(store) {
  const goal = useMemo(() => (store ? [store.lng, store.lat] : null), [store?.lng, store?.lat]); // eslint-disable-line react-hooks/exhaustive-deps
  const [start, setStart] = useState(null); // { at: [경도, 위도], mine: 내 위치인지 }
  const [locating, setLocating] = useState(false);
  const [picking, setPicking] = useState(false); // 지도에서 출발할 곳을 고르는 중
  const [problem, setProblem] = useState(null);  // 내 위치를 쓰지 못한 까닭
  const [chosen, setChosen] = useState(null);    // 손님이 고른 이동 방법
  const asked = useRef(0);

  const area = goal ? routeAreaAt(goal) : null;
  const { data: graph, isError, refetch } = useQuery({
    queryKey: ['route', 'graph', area?.file],
    queryFn: () => loadGraph(area.file),
    enabled: Boolean(area),
    staleTime: Infinity,
    structuralSharing: false, // 큰 숫자 배열을 하나씩 비교하지 않는다
  });

  const locate = useCallback(async () => {
    const turn = ++asked.current;
    setLocating(true);
    setProblem(null);
    setPicking(false);
    try {
      const [lat, lng] = await getCurrentPosition({ precise: true });
      if (turn !== asked.current) return;
      if (routeAreaAt([lng, lat]) === area) setStart({ at: [lng, lat], mine: true });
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
  }, [area]);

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

  const pick = useCallback((at) => {
    asked.current++;
    setLocating(false);
    setProblem(null);
    setPicking(false);
    setStart({ at, mine: false });
  }, []);

  const routes = useMemo(() => {
    if (!graph || !start || !goal) return null;
    return { car: findRoute(graph, start.at, goal, 'car'), walk: findRoute(graph, start.at, goal, 'walk') };
  }, [graph, start, goal]);
  const mode = chosen ?? (routes && !routes.walk.error && (routes.walk.meters < WALK_FIRST || routes.car.error) ? 'walk' : 'car');
  const route = routes?.[mode] ?? null; // 버스를 볼 때는 경로가 없다
  const steps = useMemo(() => (route && !route.error ? guide(graph, route) : []), [graph, route]);
  const sights = useMemo(() => (graph && goal ? sightsAround(graph, goal, store.store_name) : []), [graph, goal, store?.store_name]);

  return {
    start, locating, picking: picking && mode !== 'bus', problem, mode, routes, route: route?.error ? null : route, error: route?.error ?? null, steps, sights,
    loading: Boolean(start) && !graph && !isError, failed: isError, retry: refetch,
    setMode: setChosen, locate, pick, startPicking: () => { asked.current++; setLocating(false); setPicking(true); },
  };
}
