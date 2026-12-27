// domains/route/hooks/useStoreBus.js — 가게 근처 정류장, 고른 정류장에 올 버스, 고른 버스가 있는 자리
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchArrivals, fetchBuses, fetchStops } from '../api/bus.api';
import { byRoute, uniqueStops } from '../lib/bus';

const EVERY = 30_000; // 도착 시간과 버스 자리를 새로 받는 간격. 화면을 보고 있을 때만 받는다
const NONE = [];

/** on: 버스 화면을 보고 있는지. 아니면 아무것도 묻지 않는다 */
export function useStoreBus(store, on) {
  const id = on ? store?.id : undefined;
  const [stopId, setStopId] = useState(null);
  const [routeId, setRouteId] = useState(null);
  useEffect(() => { setStopId(null); setRouteId(null); }, [id]);

  const stops = useQuery({
    queryKey: ['bus', 'stops', id], queryFn: ({ signal }) => fetchStops(id, signal), select: uniqueStops,
    enabled: Boolean(id), staleTime: Infinity, retry: 1,
  });
  const list = id ? stops.data ?? NONE : NONE;
  const stop = list.find((s) => s.id === stopId) ?? list[0] ?? null;
  const arrivals = useQuery({
    queryKey: ['bus', 'arrivals', stop?.city, stop?.id], queryFn: ({ signal }) => fetchArrivals(stop, signal), select: byRoute,
    enabled: Boolean(stop), staleTime: EVERY, refetchInterval: EVERY, retry: 1,
  });
  const buses = useQuery({
    queryKey: ['bus', 'buses', stop?.city, routeId], queryFn: ({ signal }) => fetchBuses({ city: stop.city, route: routeId }, signal),
    enabled: Boolean(stop && routeId), staleTime: EVERY, refetchInterval: EVERY, retry: 1,
  });
  const [number, setNumber] = useState(null); // 고른 버스가 도착해 목록에서 빠져도 번호를 기억한다
  const moving = stop && routeId ? buses.data ?? NONE : NONE;
  const map = useMemo(() => (id ? { stops: list, stop, buses: moving, route: routeId, number } : null), [id, list, stop, moving, routeId, number]);
  return {
    list, stop, stops, arrivals, buses, routeId, number, map,
    chooseStop: (next) => { setStopId(next.id); setRouteId(null); },
    chooseRoute: (line) => { setRouteId(line.route === routeId ? null : line.route); setNumber(line.number); }, // 다시 누르면 지도에서 지운다
  };
}
