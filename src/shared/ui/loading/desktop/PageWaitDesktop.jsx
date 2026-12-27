// PC에서 화면이 열리기 전의 자리: 가운데 본문, side면 왼쪽에 메뉴 자리를 함께 둔다
import './pageWait.desktop.css'

export default function PageWaitDesktop({ side, children }) {
  return (
    <div className={side ? 'wait-d wait-d--side' : 'wait-d'}>
      {side && (
        <div className="wait-d-menu" aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => <span key={i} className="skeleton wait-line" />)}
        </div>
      )}
      <div className="wait-d-body">
        <div className="wait-d-top" aria-hidden="true"><span className="skeleton wait-line wait-line--title" /></div>
        {children}
      </div>
    </div>
  )
}
