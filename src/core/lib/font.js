// src/core/lib/font.js — 앱 글꼴(Pretendard, OFL)을 붙인다
//
// 파일은 우리 사이트에 있다(public/assets/fonts). 1년 동안 바뀌지 않는 파일이라, 새 판은 폴더 이름의 번호를 바꿔 넣는다.
// CSS의 @import로 부르면 글꼴이 오지 않는 동안 화면이 통째로 비어 있다.
// 코드로 붙인 스타일시트는 화면을 막지 않아, 글꼴이 늦거나 오지 않아도 기기 글꼴로 바로 보인다.
const FONT_CSS = '/assets/fonts/pretendard-1.3.9/words.css'

export function loadFont() {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = FONT_CSS
  document.head.append(link)
}
