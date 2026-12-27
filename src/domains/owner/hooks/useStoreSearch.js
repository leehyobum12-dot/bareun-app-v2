// src/domains/owner/hooks/useStoreSearch.js — 우리 가게 찾기의 상태. PC와 핸드폰 화면이 함께 쓴다
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useToast } from '@/shared/ui/ToastProvider'
import { OwnerApi } from '../api/owner.api'
import { areasOf, findStores, inArea, similarStores, suggestStores } from '../lib/storeSearch'

const PAGE = 30

/**
 * found: { term, area, id, shown } 찾은 말, 좁힌 지역, 고른 가게, 펼친 개수.
 * 방문 기록에 두어 서류 화면에서 돌아와도 그대로 보인다
 */
export function useStoreSearch(found, onFound) {
  const toast = useToast()
  const [text, setText] = useState(found?.term ?? '')
  const [typing, setTyping] = useState(false)
  const [active, setActive] = useState(-1)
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
  const areas = useMemo(() => areasOf(matched), [matched])
  const list = useMemo(() => (matched.length ? inArea(matched, found?.area) : similar), [matched, similar, found?.area])
  const shown = found?.shown ?? PAGE

  const status = !term ? 'idle'
    : !stores ? (isError && !isFetching ? 'error' : 'loading')
      : matched.length ? 'found' : similar.length ? 'similar' : 'none'

  const show = (next) => {
    document.activeElement?.blur() // 휴대폰 자판이 결과를 가리지 않게 내린다
    setTyping(false)
    if (isError) refetch()
    onFound(next)
  }

  // 자동 완성: 입력하는 동안에만 뜨고, 고르면 그 가게를 찾아 고른 상태로 보여 준다
  const suggestions = useMemo(() => (typing && stores ? suggestStores(stores, text) : []), [typing, stores, text])
  const choose = (store) => {
    setText(store.store_name)
    show({ term: store.store_name, id: store.id })
  }
  const onKeyDown = (e) => {
    if (e.nativeEvent.isComposing || !suggestions.length) return // 한글을 조합하는 중의 Enter와 화살표는 글자에 쓰인다
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const count = suggestions.length + 1 // 아무것도 고르지 않은 자리(-1)까지 돈다
      setActive((at) => ((at + 1 + (e.key === 'ArrowDown' ? 1 : -1) + count) % count) - 1)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setTyping(false)
    } else if (e.key === 'Enter' && suggestions[active]) {
      e.preventDefault()
      choose(suggestions[active])
    }
  }

  return {
    term, status, suggestions, active, choose,
    /** 검색 입력창에 그대로 펼친다. 제안 목록은 id가 store-suggest, 항목은 store-suggest-번호여야 한다 */
    input: {
      type: 'search', value: text, role: 'combobox', autoComplete: 'off', enterKeyHint: 'search',
      placeholder: '가게 이름이나 주소', 'aria-label': '가게 이름이나 주소',
      'aria-autocomplete': 'list', 'aria-expanded': suggestions.length > 0, 'aria-controls': 'store-suggest',
      'aria-activedescendant': suggestions[active] ? `store-suggest-${active}` : undefined,
      onChange: (e) => { setText(e.target.value); setTyping(true); setActive(-1) },
      onBlur: () => setTyping(false),
      onKeyDown,
    },
    total: list.length,
    areas, area: found?.area ?? '',
    setArea: (area) => onFound({ term, area }),
    all: list,
    list: list.slice(0, shown),
    rest: Math.max(list.length - shown, 0),
    picked: list.find((s) => s.id === found?.id) ?? null,
    retry: refetch,
    search: (e) => {
      e.preventDefault()
      const next = text.trim()
      if (!next) return toast.info('가게 이름이나 주소를 입력해 주세요.')
      show({ term: next })
    },
    pick: (id) => onFound({ ...found, id }),
    more: () => onFound({ ...found, shown: shown + PAGE }),
  }
}
