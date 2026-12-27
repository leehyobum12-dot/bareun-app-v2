// 발주 기록과 거기서 셈한 값. 여러 사장님 화면이 같은 캐시를 쓴다
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SupplyApi } from '../api/supply.api'
import { todayKst } from '@/shared/utils/day'
import { orderRhythm, suggestItems, summarizeItems } from '../lib/supply'

export function useSupply(storeId, enabled = true) {
  const query = useQuery({
    queryKey: ['owner', 'supply', storeId],
    queryFn: () => SupplyApi.list(storeId),
    enabled,
  })
  const today = todayKst()
  const summary = useMemo(() => {
    const orders = query.data ?? []
    const items = summarizeItems(orders)
    const rhythm = orderRhythm(orders, today)
    return { orders, items, rhythm, suggested: suggestItems(items, rhythm.last, today), today }
  }, [query.data, today])
  return { ...summary, isLoading: query.isLoading, isError: query.isError && !query.data, refetch: query.refetch }
}

export const useMarketPrices = () =>
  useQuery({ queryKey: ['market-prices'], queryFn: SupplyApi.marketPrices, staleTime: 60 * 60 * 1000 })

export const useRetailPrices = () =>
  useQuery({ queryKey: ['retail-prices'], queryFn: SupplyApi.retailPrices, staleTime: 60 * 60 * 1000 })
