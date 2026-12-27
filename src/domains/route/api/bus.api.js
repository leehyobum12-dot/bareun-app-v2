// domains/route/api/bus.api.js — 버스 자료(국토교통부, 서울특별시)를 묻는다. 가게 번호와 정류장만 보내고 손님 위치는 보내지 않는다
import { supabase } from '@/core/lib/supabase';

const REGION = 'ap-northeast-2'; // 서울 버스 자료는 해외 서버가 부르면 답하지 않는다

async function ask(body, signal) {
  const { data, error } = await supabase.functions.invoke('bus', { body, signal, region: REGION });
  if (error) throw error;
  return data;
}

export const fetchStops = (store, signal) => ask({ action: 'stops', store }, signal).then((d) => d.stops);
export const fetchArrivals = ({ city, id }, signal) => ask({ action: 'arrivals', city, stop: id }, signal).then((d) => d.arrivals);
export const fetchBuses = ({ city, route }, signal) => ask({ action: 'buses', city, route }, signal).then((d) => d.buses);
