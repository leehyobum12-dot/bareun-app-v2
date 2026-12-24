// 관리자 화면 앞의 문. 인증 번호를 넣어야 열리고, 30분 동안 만지지 않으면 다시 잠근다
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import MobileFrame from '@/shared/ui/MobileFrame'
import { TwoStepApi } from '../api/twoStep.api'
import CodeForm from './CodeForm'
import EnrollDevice from './EnrollDevice'
import '../pages/admin.css'

const IDLE_MS = 30 * 60_000
const PING_MS = 5 * 60_000 // DB는 35분 동안 소식이 없으면 잠근다
const ACTIVE_KEY = 'admin-active' // 여러 탭이 마지막으로 만진 때를 함께 쓴다
const TOUCHES = ['pointerdown', 'keydown', 'wheel', 'touchmove']

const lastActive = () => Number(localStorage.getItem(ACTIVE_KEY)) || 0
const touch = () => localStorage.setItem(ACTIVE_KEY, String(Date.now()))

export default function AdminGate({ children }) {
  const [view, setView] = useState('loading') // loading, open, code, enroll, error
  const [devices, setDevices] = useState([])
  const [picked, setPicked] = useState(null)
  const queryClient = useQueryClient()
  const { logout } = useAuth()
  const navigate = useNavigate()
  const pingedAt = useRef(0)

  const lock = useCallback(async () => {
    setView('loading')
    queryClient.removeQueries({ queryKey: ['admin'] }) // 잠긴 동안 서류와 회원 정보가 남지 않게 한다
    try {
      const list = await TwoStepApi.devices()
      setDevices(list)
      setPicked(list[0]?.id)
      setView(list.length ? 'code' : 'enroll')
    } catch {
      setView('error')
    }
  }, [queryClient])

  /** 번호를 넣은 로그인인지 DB에 묻는다 */
  const check = useCallback(async () => {
    try {
      const ok = await TwoStepApi.ping()
      pingedAt.current = Date.now()
      if (ok) setView('open')
      else await lock()
    } catch {
      setView((v) => (v === 'open' ? v : 'error')) // 잠깐 끊긴 인터넷 때문에 쓰던 화면을 닫지 않는다
    }
  }, [lock])

  const unlocked = async () => { touch(); await check() }

  useEffect(() => {
    // 새로고침하거나 다시 열었을 때도 쉰 시간을 잇는다
    if (lastActive() && Date.now() - lastActive() > IDLE_MS) lock()
    else { touch(); check() }
  }, [check, lock])

  useEffect(() => {
    if (view !== 'open') return undefined
    let saved = 0
    const onTouch = () => {
      if (Date.now() - saved < 5_000) return
      // 잠들었던 컴퓨터를 깨우며 누른 것은 쓰고 있던 것으로 보지 않는다
      if (Date.now() - lastActive() > IDLE_MS) { lock(); return }
      saved = Date.now()
      touch()
    }
    const watch = () => {
      if (Date.now() - lastActive() > IDLE_MS) lock()
      else if (Date.now() - pingedAt.current > PING_MS && lastActive() > pingedAt.current) check()
    }
    const timer = setInterval(watch, 30_000)
    TOUCHES.forEach((name) => window.addEventListener(name, onTouch, { passive: true, capture: true }))
    document.addEventListener('visibilitychange', watch)
    return () => {
      clearInterval(timer)
      TOUCHES.forEach((name) => window.removeEventListener(name, onTouch, { capture: true }))
      document.removeEventListener('visibilitychange', watch)
    }
  }, [view, check, lock])

  if (view === 'open') return children
  return (
    <MobileFrame as="main">
      <div className="gate">
        <span className="gate-mark"><Icon name="shield" size={32} /></span>
        {view === 'loading' && <div className="spinner" role="status" aria-label="확인하는 중" />}
        {view === 'error' && (
          <>
            <h1>확인하지 못했어요</h1>
            <p>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p>
            <Button size="lg" block onClick={() => { setView('loading'); check() }}>다시 시도</Button>
          </>
        )}
        {view === 'code' && (
          <>
            <h1>관리자 확인</h1>
            <p>휴대폰의 인증 앱에 보이는 번호를 넣어 주세요. 30분 동안 쓰지 않거나 8시간이 지나면 다시 확인합니다.</p>
            {devices.length > 1 && (
              <div className="gate-pick" role="group" aria-label="번호를 볼 기기">
                {devices.map((d) => (
                  <button key={d.id} type="button" className={`chip ${picked === d.id ? 'on' : ''}`} aria-pressed={picked === d.id} onClick={() => setPicked(d.id)}>{d.friendly_name}</button>
                ))}
              </div>
            )}
            <CodeForm key={picked} factorId={picked} onDone={unlocked} />
          </>
        )}
        {view === 'enroll' && (
          <>
            <h1>2단계 인증 등록</h1>
            <p>구글이나 카카오 계정을 빼앗겨도 관리자 화면은 열리지 않게, 휴대폰의 인증 앱을 등록해 주세요. 1분이면 됩니다.</p>
            <EnrollDevice name="첫 번째 기기" onDone={unlocked} />
          </>
        )}
        {view !== 'loading' && (
          <div className="gate-foot">
            <button type="button" className="tool-link" onClick={() => navigate('/?guest=1')}>손님 화면 보기</button>
            <button type="button" className="tool-link" onClick={async () => { await logout(); navigate('/login', { replace: true }) }}>로그아웃</button>
          </div>
        )}
      </div>
    </MobileFrame>
  )
}
