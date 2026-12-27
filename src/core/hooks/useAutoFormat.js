// src/core/hooks/useAutoFormat.js
import { useCallback } from 'react'
import { formatPhoneNumber, formatBizNumber, formatDate } from '@/core/utils/formatters'

/**
 * [v3.2] 자동 포맷팅 커스텀 훅
 * 
 * 사용법:
 * const { handlePhone, handleBizNumber } = useAutoFormat(setValue)
 */
export function useAutoFormat(setValue) {
  const createHandler = useCallback((fieldName, formatter) => {
    return (e) => {
      const input = e.target
      const oldValue = input.value
      const formatted = formatter(oldValue)
      if (oldValue === formatted) return

      // 커서 앞의 숫자 개수를 기준으로 새 위치를 잡는다.
      // 하이픈 개수로 계산하면 자동으로 붙은 하이픈 앞에 커서가 남아 숫자 순서가 뒤섞인다.
      const digitsBefore = oldValue.slice(0, input.selectionStart).replace(/\D/g, '').length
      let cursor = 0
      for (let seen = 0; cursor < formatted.length && seen < digitsBefore; cursor++) {
        if (/\d/.test(formatted[cursor])) seen++
      }

      setValue(fieldName, formatted, { shouldValidate: false })
      input.setSelectionRange(cursor, cursor)
    }
  }, [setValue])

  return {
    handlePhone: useCallback((e) => createHandler('phone', formatPhoneNumber)(e), [createHandler]),
    handleBizNumber: useCallback((e) => createHandler('biz_reg_number', formatBizNumber)(e), [createHandler]),
    handleOpenedOn: useCallback((e) => createHandler('opened_on', formatDate)(e), [createHandler]),
  }
}