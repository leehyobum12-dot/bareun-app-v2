// shared/ui/MobileFrame.jsx — 화면 바깥 틀
// as="main": 안쪽에 <main>이 따로 없는 화면에서 화면 읽기 프로그램이 본문을 찾게 한다
// wide: 태블릿·PC에서 화면 전체 폭을 쓰는 화면 (홈·로그인). 나머지는 읽기 좋은 폭으로 가운데 정렬
export default function MobileFrame({ children, bg, wide = false, as: Tag = 'div' }) {
  return <Tag className={`frame ${wide ? 'frame--wide' : ''}`} style={bg ? { background: bg } : undefined}>{children}</Tag>;
}
