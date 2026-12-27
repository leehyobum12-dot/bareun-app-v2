// 핸드폰에서 화면이 열리기 전의 자리: 위쪽 제목과 본문 한 단
import './pageWait.mobile.css'

export default function PageWaitMobile({ children }) {
  return (
    <div className="wait-m">
      <div className="wait-m-top" aria-hidden="true"><span className="skeleton wait-line wait-line--title" /></div>
      {children}
    </div>
  )
}
