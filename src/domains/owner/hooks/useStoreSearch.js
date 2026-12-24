// src/domains/owner/hooks/useStoreSearch.js — 우리 가게 찾기의 상태. PC와 핸드폰 화면이 함께 쓴다
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useToast } from '@/shared/ui/ToastProvider'
import { OwnerApi } from '../api/owner.api'
import { findStores, similarStores } from '../lib/storeSearch'

const PAGE = 30

/**
 * found: { term, id, shown } 찾은 말, 고른 가게, 펼친 개수.
 * 방문 기록에 두어 서류 화면에서 돌아와도 그대로 보인다
 */
export function useStoreSearch(found, onFound) {
  const toast = useToast()
  const [text, setText] = useState(found?.term ?? '')
  const { data: stores, isError, isFetching, refetch } = useQuery({
    queryKey: ['owner', 'claimable'],
    queryFn: OwnerApi.listClaimable,
    staleTime: 5 * 60 * 1000,
  })

  const term = found?.term ?? ''
  const { matched, similar } = useMemo(() => {
    const matched = stores && term ? findStores(stores, term) : []
    return { matched, similar: stores && term && !matched.length ? similarStores(stores, term) : [] }
  }, [stores, term])
  const list = matched.length ? matched : similar
  const shown = found?.shown ?? PAGE

  const status = !term ? 'idle'
    : !stores ? (isError && !isFetching ? 'error' : 'loading')
      : matched.length ? 'found' : similar.length ? 'similar' : 'none'

  return {
    text, setText, term, status,
    total: matched.length,
    all: list,
    list: list.slice(0, shown),
    rest: Math.max(list.length - shown, 0),
    picked: list.find((s) => s.id === found?.id) ?? null,
    retry: refetch,
    search: (e) => {
      e.preventDefault()
      const next = text.trim()
      if (!next) return toast.info('가게 이름이나 주소를 입력해 주세요.')
      document.activeElement?.blur() // 휴대폰 자판이 결과를 가리지 않게 내린다
      if (isError) refetch()
      onFound({ term: next })
    },
    pick: (id) => onFound({ ...found, id }),
    more: () => onFound({ ...found, shown: shown + PAGE }),
  }
}
