// domains/restaurant/lib/todayPick.js — 지도 아래 '오늘의 인증 밥상' 고르기
import { officialCerts } from '@/shared/utils/certs';
import { sodiumLevel } from '@/shared/utils/sodium';

/*
 * 정부·지자체 지정이 있고 나트륨이 '높음'이 아닌 식당 중에서 날짜로 하나를 고른다.
 * 같은 날에는 같은 식당이 나오고, 광고나 순위의 뜻은 없다.
 */
export function pickToday(restaurants, now = new Date()) {
  const pool = restaurants.filter((r) =>
    officialCerts(r.certs).length > 0 && sodiumLevel(r.est_sodium_mg)?.cls !== 'na-danger');
  if (pool.length === 0) return null;
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  return pool[day % pool.length];
}
