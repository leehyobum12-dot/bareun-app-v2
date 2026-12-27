// 인증 앱에 이 계정을 등록한다: QR 찍기 또는 열쇠 옮겨 적기, 그다음 번호 확인
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import { useToast } from '@/shared/ui/ToastProvider'
import { TwoStepApi } from '../api/twoStep.api'
import CodeForm from './CodeForm'

export default function EnrollDevice({ onDone }) {
  const [name, setName] = useState('')
  const [device, setDevice] = useState(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const start = async (e) => {
    e.preventDefault()
    setBusy(true)
    try { setDevice(await TwoStepApi.enroll(name.trim())) } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  const copy = () => navigator.clipboard.writeText(device.secret)
    .then(() => toast.success('열쇠를 복사했습니다.'))
    .catch(() => toast.error('복사하지 못했습니다. 직접 옮겨 적어 주세요.'))

  if (!device) {
    return (
      <form className="gate-name" onSubmit={start}>
        <label className="label" htmlFor="device-name">기기 이름</label>
        <input id="device-name" className="input" value={name} maxLength={20} placeholder="예) 내 갤럭시, 집 태블릿" autoComplete="off"
          aria-describedby="device-name-hint" onChange={(e) => setName(e.target.value.replace(/[:()]/g, ''))} />
        <p id="device-name-hint" className="field-hint">이 화면과 인증 앱의 목록에 이 이름이 나와요.</p>
        <Button type="submit" size="lg" block disabled={busy || !name.trim()}>{busy ? '준비하는 중…' : '등록 시작하기'}</Button>
      </form>
    )
  }
  return (
    <div className="gate-enroll">
      <ol>
        <li>휴대폰에 Google Authenticator 같은 인증 앱을 설치합니다.</li>
        <li>인증 앱에서 +를 누르고 아래 그림을 찍습니다.</li>
        <li><b>앱에 나온 번호 6자리를 아래에 넣어야 등록이 끝납니다.</b></li>
      </ol>
      <img src={device.qr} alt="인증 앱으로 찍는 QR 코드" width="200" height="200" />
      <details>
        <summary>그림을 찍을 수 없어요</summary>
        <p>지금 보고 있는 휴대폰에 등록하려면 인증 앱을 바로 여세요. 열리지 않으면 아래 열쇠를 인증 앱에 직접 넣습니다. 열쇠는 다른 사람에게 보여 주지 마세요.</p>
        <code>{device.secret}</code>
        <div className="gate-row">
          <a className="btn btn-soft btn-sm" href={device.uri}>인증 앱 열기</a>
          <Button size="sm" variant="ghost" onClick={copy}>열쇠 복사</Button>
        </div>
      </details>
      <CodeForm factorId={device.id} onDone={onDone} autoFocus={false} />
    </div>
  )
}
