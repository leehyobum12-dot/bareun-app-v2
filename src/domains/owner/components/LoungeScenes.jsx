// 앱 소개에 넣는 라운지의 핵심 세 가지. 라운지는 한국어로만 쓰므로 번역하지 않고, 한국어 화면에서만 소개한다
// 매출, 급여, 직원처럼 가게의 민감한 기록은 그림에도 넣지 않는다
import Icon from '@/shared/ui/Icon'
import { DISH_SRC } from '@/shared/utils/dish'
import './LoungeScenes.css'

/** 사장님이 누르면 손님 화면에 이름표가 붙는다 */
function Tell() {
  return (
    <div className="lg lg-tell">
      <small>손님 화면</small>
      <div className="lg-store"><img src={DISH_SRC.soup} alt="" draggable="false" /><strong>우리 가게</strong><em>재료 소진</em></div>
      <small>사장님 화면</small>
      <div className="lg-buttons"><span>오늘 쉬어요</span><span className="lg-press">재료가 떨어졌어요</span></div>
    </div>
  )
}

/** 평소 수량이 한 줄씩 채워진다 */
const ITEMS = [['양파', '2망'], ['계란', '3판'], ['두부', '5모']]
function Order() {
  return (
    <div className="lg">
      <strong>오늘은 보통 발주하는 날이에요</strong>
      <ul>{ITEMS.map(([name, usual]) => <li key={name}><span>{name}</span><b>{usual}</b><i><Icon name="check" size={16} strokeWidth={3} /></i></li>)}</ul>
    </div>
  )
}

/** 가까운 날짜를 알린다 */
const DATES = [['위생교육', '7일 남음'], ['건강진단', '21일 남음'], ['인증 다시 받기', '30일 남음']]
function Dates() {
  return (
    <div className="lg lg-dates">
      <strong><i><Icon name="bell" size={18} /></i>곧 챙길 날짜</strong>
      <ul>{DATES.map(([name, left]) => <li key={name}><span>{name}</span><b>{left}</b></li>)}</ul>
    </div>
  )
}

export const LOUNGE_FEATURES = [
  { kind: 'tell', Scene: Tell, title: '오늘 영업을 손님에게 바로 알려요', text: '쉬는 날이나 재료가 떨어진 때를 한 번에 알릴 수 있어요.' },
  { kind: 'order', Scene: Order, title: '평소 발주를 기억해 둬요', text: '세 번 적으면 보통 사는 수량과 발주하는 날을 알려 드려요.' },
  { kind: 'dates', Scene: Dates, title: '챙길 날짜를 놓치지 않아요', text: '위생교육, 건강진단, 인증 날짜를 적어 두면 미리 알려 드려요.' },
]
