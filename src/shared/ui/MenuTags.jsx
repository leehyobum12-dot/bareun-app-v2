// shared/ui/MenuTags.jsx — 목록에서 대표 메뉴를 이름표로 보여 준다. 메뉴를 모르는 곳은 업종을 적는다
import { menuList, previewMenus } from '@/shared/utils/menu'
import { bizName, menuName, tr } from '@/core/i18n'

/** room: 한글 몇 글자가 들어가는 칸인지 */
export default function MenuTags({ store, room = 11 }) {
  const { shown, rest } = previewMenus(menuList(store.main_menu).map(menuName), room)
  if (!shown.length) return store.biz_type ? <span className="menu-biz">{bizName(store.biz_type)}</span> : null
  return (
    <span className="menu-tags">
      {shown.map((name) => <span key={name} className="menu-tag">{name}</span>)}
      {rest > 0 && <span className="menu-rest">{tr('외 {rest}개', { rest })}</span>}
    </span>
  )
}
