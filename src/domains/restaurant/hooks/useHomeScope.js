// domains/restaurant/hooks/useHomeScope.js — 홈에서 어디의 식당을 볼지, 그래서 어느 시·군·구를 받을지
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCurrentPosition } from '@/core/utils/geo';
import { useToast } from '@/shared/ui/ToastProvider';
import { regionsAround } from '../lib/regions';
import { regionsQuery } from '../lib/storeQueries';
import { useFilterStore } from '../stores/filterStore';

/** 내 주변에서 고를 수 있는 거리(m) */
export const NEAR_STEPS = [3000, 5000, 10000];
const [NEAREST] = NEAR_STEPS;
const FARTHEST = NEAR_STEPS.at(-1);
const NO_REGIONS = [];

/** 위치 권한을 이미 허용했는지. 알 수 없는 브라우저면 다시 묻게 false */
const alreadyAllowed = async () => {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted';
  } catch {
    return false;
  }
};

export function useHomeScope() {
  const { scope, setScope, askScope } = useFilterStore();
  const toast = useToast();
  const { data: index = NO_REGIONS, isError, refetch } = useQuery(regionsQuery);
  const [userLoc, setUserLoc] = useState(null); // 이 화면 안에만 있고 어디에도 저장하지 않는다
  const [locating, setLocating] = useState(false);

  /** 위치를 한 번 읽고 내 주변으로 바꾼다. 읽지 못하면 보던 범위를 지키고 false */
  const goNear = useCallback(async () => {
    const before = useFilterStore.getState().scope;
    setLocating(true);
    try {
      const at = await getCurrentPosition();
      if (useFilterStore.getState().scope !== before) return false; // 기다리는 동안 다른 곳을 골랐다
      setUserLoc(at);
      setScope({ kind: 'near', radius: NEAREST });
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    } finally {
      setLocating(false);
    }
  }, [setScope, toast]);

  // 지난번에 내 주변을 봤으면 이어서 보여 준다. 권한을 묻는 창이 갑자기 뜨지 않게, 이미 허용한 기기에서만 한다
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    if (scope?.kind !== 'near') return;
    alreadyAllowed().then((ok) => ok && goNear()).then((ok) => {
      if (!ok && useFilterStore.getState().scope?.kind === 'near') askScope();
    });
  }, [scope, goNear, askScope]);

  const near = scope?.kind === 'near' && userLoc ? { at: userLoc, radius: scope.radius } : null;
  const nearIndex = scope?.kind === 'near' ? index : NO_REGIONS; // 고른 지역을 볼 때는 지역 목록이 바뀌어도 다시 받지 않는다
  /** 받을 지역. undefined면 아직 모르거나 고르지 않음, null이면 전국 */
  const regions = useMemo(() => {
    if (!scope) return undefined;
    if (scope.kind === 'all') return null;
    if (scope.kind === 'region') return [{ province: scope.province, sigungu: scope.sigungu }];
    if (scope.kind === 'spot') return scope.regions;
    // 3km보다 넓히면 10km까지 한 번에 받아, 5km와 10km를 오갈 때 다시 받지 않는다
    return userLoc && nearIndex.length ? regionsAround(nearIndex, userLoc, scope.radius > NEAREST ? FARTHEST : NEAREST) : undefined;
  }, [scope, userLoc, nearIndex]);
  /** 가까운 식당이 적을 때 더 넓게 보면 몇 곳인지 세려고 받는 지역 */
  const widerRegions = useMemo(() => (userLoc && nearIndex.length ? regionsAround(nearIndex, userLoc, FARTHEST) : NO_REGIONS), [userLoc, nearIndex]);

  return { scope, setScope, index, indexFailed: isError && !index.length, retryIndex: refetch, near, goNear, locating, regions, widerRegions };
}
