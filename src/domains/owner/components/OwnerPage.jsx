// 라운지 안쪽 화면의 틀: 뒤로 버튼과 제목
import MobileFrame from '@/shared/ui/MobileFrame'
import Icon from '@/shared/ui/Icon'

export default function OwnerPage({ title, onBack, children, foot = null }) {
  return (
    <MobileFrame>
      <header className="ow-subheader">
        <button className="ow-back" onClick={onBack} aria-label="뒤로"><Icon name="arrow-left" size={24} /></button>
        <h1>{title}</h1>
      </header>
      <main className="ow-main">{children}</main>
      {foot && <footer className="sup-foot"><div className="sup-foot-in">{foot}</div></footer>}
    </MobileFrame>
  )
}
