// shared/ui/MobileFrame.jsx
// as="main": 안쪽에 <main>이 따로 없는 화면에서 화면 읽기 프로그램이 본문을 찾게 한다
export default function MobileFrame({ children, bg, as: Tag = 'div' }) {
  return <Tag className="frame" style={bg ? { background: bg } : undefined}>{children}</Tag>;
}
