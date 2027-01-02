// 가이드, 약관, 문의로 가는 링크. 소개 화면 아래와 홈 목록 끝에 같은 것을 둔다
// 단추가 아니라 링크여야 손님이 새 창으로 열 수 있고, 검색 로봇도 따라간다
import { Link } from 'react-router-dom'
import { tr } from '@/core/i18n'
import './siteLinks.css'

/** intro: 소개 화면 밖에서는 소개로 가는 링크도 보인다 */
export default function SiteLinks({ intro = false }) {
  return (
    <nav className="site-links" aria-label={tr('사이트 안내')}>
      {intro && <Link to="/intro">{tr('서비스 소개')}</Link>}
      <Link to="/guide">{tr('식당 정보 가이드')}</Link>
      <Link to="/abroad">{tr('해외 한식당')}</Link>
      <Link to="/terms">{tr('서비스 이용약관')}</Link>
      <Link to="/privacy">{tr('개인정보처리방침')}</Link>
      <Link to="/help">{tr('문의 · 신고')}</Link>
    </nav>
  )
}
