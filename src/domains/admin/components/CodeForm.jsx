// 인증 앱의 6자리 번호 넣기. 다 넣으면 누르지 않아도 확인한다
import { useRef, useState } from 'react'
import Button from '@/shared/ui/Button'
import { TwoStepApi } from '../api/twoStep.api'

export default function CodeForm({ factorId, onDone, autoFocus = true }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  const verify = async (value) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await TwoStepApi.verify(factorId, value)
      await onDone()
    } catch (e) {
      setError(e.message)
      setCode('')
      inputRef.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="gate-code" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) verify(code) }}>
      <label className="label" htmlFor="admin-code">인증 번호 6자리</label>
      <input
        id="admin-code" ref={inputRef} className="input" value={code} readOnly={busy} autoFocus={autoFocus}
        inputMode="numeric" autoComplete="one-time-code" placeholder="000000"
        aria-invalid={Boolean(error)} aria-describedby={error ? 'admin-code-error' : undefined}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, '').slice(0, 6)
          setCode(next)
          if (next.length === 6 && next !== code) verify(next)
        }}
      />
      {error && <p id="admin-code-error" className="gate-error" role="alert">{error}</p>}
      <Button type="submit" size="lg" block disabled={busy || code.length < 6}>{busy ? '확인하는 중…' : '확인'}</Button>
    </form>
  )
}
