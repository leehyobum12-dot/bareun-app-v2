// 가게 물건 거래. 글, 내 글, 연락을 한 번에 받아 여러 화면이 함께 쓴다
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/shared/ui/ToastProvider'
import { MarketApi } from '../api/market.api'

export const useMarket = (storeId) => useQuery({ queryKey: ['owner', 'market', storeId], queryFn: () => MarketApi.get(storeId), staleTime: 30_000 })

/** 사진 주소. 한 시간 뒤에 닫히므로 그 전에 새로 받는다 */
export function usePhotos(paths) {
  const { data = {} } = useQuery({
    queryKey: ['owner', 'market-photos', ...paths], queryFn: () => MarketApi.photoUrls(paths),
    enabled: paths.length > 0, staleTime: 50 * 60_000, refetchInterval: 50 * 60_000,
  })
  return data
}

/** 저장하고, 새로 받고, 결과를 알린다. 실패하면 false */
export function useMarketSave(storeId) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const save = async (work, message) => {
    setBusy(true)
    try {
      await work()
      await queryClient.invalidateQueries({ queryKey: ['owner', 'market', storeId] })
      toast.success(message)
      return true
    } catch (e) {
      toast.error(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, save }
}
