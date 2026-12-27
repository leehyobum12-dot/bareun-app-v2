// 라운지 화면 하나의 틀: 제목과 본문. 메뉴는 OwnerLayout이 그린다
import Icon from '@/shared/ui/Icon'

/**
 * onBack: 메뉴에 없는 안쪽 화면에서만 준다. action: 제목 오른쪽 단추. foot: 아래에 붙어 있는 칸
 * cols: 넓은 화면에서 카드를 두 줄로 놓는다
 */
export default function OwnerPage({ title, sub, onBack, action, cols, className = '', children, foot = null }) {
  return (
    <div className={`admin-page ow-page ${className}`}>
      <header className="admin-head">
        <div className="ow-title">
          {onBack && <button className="ow-back" onClick={onBack} aria-label="뒤로"><Icon name="arrow-left" size={24} /></button>}
          <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
        </div>
        {action}
      </header>
      <main className={`ow-main ${cols ? 'ow-cols' : ''}`}>{children}</main>
      {foot && <footer className="sup-foot"><div className="sup-foot-in">{foot}</div></footer>}
    </div>
  )
}
