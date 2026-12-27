// src/core/lib/font.js — 앱 글꼴(Pretendard, OFL)을 붙인다
//
// CSS의 @import로 부르면 글꼴 서버가 답하지 않는 동안 화면이 통째로 비어 있다.
// 코드로 붙인 스타일시트는 화면을 막지 않아, 글꼴이 늦거나 오지 않아도 기기 글꼴로 바로 보인다.
const FONT_CSS = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css'

export function loadFont() {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = FONT_CSS
  link.crossOrigin = 'anonymous' // 없으면 서비스 워커가 저장하지 못한다
  document.head.append(link)
}
