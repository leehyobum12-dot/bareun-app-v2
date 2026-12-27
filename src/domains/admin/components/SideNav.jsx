// 관리 화면의 메뉴. 관리자와 사장님이 함께 쓴다.
// 태블릿·PC는 왼쪽 사이드바, 휴대폰은 위에서 묶음을 고르고 그 안의 메뉴를 고른다 (모양은 admin.css)
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import BrandMark from '@/shared/ui/BrandMark'
import Icon from '@/shared/ui/Icon'

// 주소가 같고 state만 다른 메뉴(사장님)는 Link가 방문 기록을 덮어써서 뒤로 버튼이 화면 밖으로 나간다. 다른 메뉴로 갈 때는 새로 쌓는다
const historyOf = ({ state, active }) => (state ? { state, replace: Boolean(active) } : {})

/**
 * groups: { group, items: { key, to, state?, icon, name, active, badge?: [개수, 읽어 줄 말] }[] }[]
 * children: 맨 아래(휴대폰은 오른쪽 위)에 놓는 단추
 */
export default function SideNav({ title, label, groups, children }) {
  const navRef = useRef(null)
  const waiting = (items) => items.reduce((sum, { badge }) => sum + (badge?.[0] ?? 0), 0)
  // 휴대폰에서 지금 메뉴가 화면 밖에 있으면 보이게 옮긴다. 숫자가 늦게 붙어 자리가 밀려도 다시 맞춘다
  const shown = groups.flatMap(({ items }) => items.map(({ key, active, badge }) => `${key}${active}${badge?.[0] ?? 0}`)).join()
  useEffect(() => {
    navRef.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [shown])
  return (
    <aside className="admin-side">
      <p className="admin-brand"><BrandMark size={32} /><span>바른인증식당<small>{title}</small></span></p>
      <nav ref={navRef} className="admin-nav" aria-label={label}>
        <div className="admin-groups">
          {groups.map(({ group, items }) => (
            <Link key={group} to={items[0].to} {...historyOf(items[0])} aria-current={items.some((i) => i.active) || undefined}>
              {group}
              {waiting(items) > 0 && <b aria-label={`확인할 것 ${waiting(items)}건`}>{waiting(items)}</b>}
            </Link>
          ))}
        </div>
        {groups.map(({ group, items }) => (
          <div key={group} className={items.some((i) => i.active) ? 'admin-menu here' : 'admin-menu'}>
            <p>{group}</p>
            {items.map(({ key, to, state, icon, name, active, badge }) => (
              <Link key={key} to={to} {...historyOf({ state, active })} className={active ? 'active' : undefined} aria-current={active ? 'page' : undefined}>
                <Icon name={icon} size={20} />{name}
                {badge?.[0] > 0 && <b aria-label={`${badge[1]} ${badge[0]}건`}>{badge[0]}</b>}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      {children}
    </aside>
  )
}
