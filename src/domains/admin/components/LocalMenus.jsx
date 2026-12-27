// 소개 중인 추천 식당의 대표 메뉴. 저장된 것만 목록에 보이고, 하나씩 추가 · 수정 · 삭제한다
import { useState } from 'react'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useConfirm } from '@/shared/ui/ConfirmProvider'
import { menuList } from '@/shared/utils/menu'
import { AdminApi } from '../api/admin.api'

const MAX = 40 // 메뉴를 쉼표로 이은 길이. local_menu.sql과 같다
const ADD = -1
const join = (menus) => menuList(menus.join(',')).join(', ')

/** run(work, message)은 저장하고 다시 읽은 뒤 성공했는지 돌려준다 */
export default function LocalMenus({ store: s, busy, run }) {
  const confirm = useConfirm()
  const [open, setOpen] = useState(null) // 고치는 메뉴의 순서. ADD면 새로 추가하는 중
  const [text, setText] = useState('')
  const menus = menuList(s.main_menu)
  const input = `menu-${s.id}`

  const next = open === ADD ? join([...menus, text]) : join(menus.map((m, i) => (i === open ? text : m)))
  const tooLong = next.length > MAX
  const same = !text.trim() || next === join(menus)

  const start = (index) => {
    setText(menus[index] ?? '')
    setOpen(index)
  }
  const save = async (e) => {
    e.preventDefault()
    if (same || tooLong || busy) return
    if (await run(() => AdminApi.setLocalMenu(s.id, next), open === ADD ? '메뉴를 추가했습니다.' : '메뉴를 수정했습니다.')) setOpen(null)
  }
  const remove = async (index) => {
    const rest = menus.filter((_, i) => i !== index)
    const after = rest.length ? '손님 화면에서 바로 사라져요.' : `남은 메뉴가 없어 손님에게는 ${s.biz_type ? `업종(${s.biz_type})` : '업종'}만 보여요.`
    if (!(await confirm(`${menus[index]}을(를) 삭제할까요?\n${after}`, { danger: true, confirmLabel: '삭제' }))) return
    run(() => AdminApi.setLocalMenu(s.id, join(rest)), '메뉴를 삭제했습니다.')
  }

  const form = (
    <form className="tool-menu-form" onSubmit={save}>
      <label className="label" htmlFor={input}>{open === ADD ? '추가할 메뉴' : '메뉴 수정'}</label>
      <input id={input} className="input" autoFocus autoComplete="off" maxLength={MAX} value={text} placeholder="예) 고기국수" aria-describedby={`${input}-hint`} onChange={(e) => setText(e.target.value)} />
      <p id={`${input}-hint`} className="tool-hint" role={tooLong ? 'alert' : undefined}>{tooLong ? `메뉴를 모두 합쳐 ${MAX}자까지 적을 수 있어요. ${next.length - MAX}자를 줄여 주세요.` : '저장하면 손님 화면에 바로 보여요.'}</p>
      <div className="admin-actions">
        <Button variant="ghost" block disabled={busy} type="button" onClick={() => setOpen(null)}>취소</Button>
        <Button block type="submit" disabled={busy || same || tooLong}>저장</Button>
      </div>
    </form>
  )

  return (
    <section className="tool-menus" aria-label={`${s.store_name} 대표 메뉴`}>
      <div className="tool-menus-head">
        <strong>대표 메뉴</strong>
        {menus.length > 0 && <span className="status-tone good"><Icon name="check" size={16} />저장됨{s.open && !s.certified && ' · 손님에게 보여요'}</span>}
      </div>
      {menus.length ? (
        <ul>
          {menus.map((m, i) => (
            <li key={m}>
              {open === i ? form : (
                <>
                  <b>{m}</b>
                  <Button size="sm" variant="ghost" disabled={busy} aria-label={`${m} 수정`} onClick={() => start(i)}>수정</Button>
                  <Button size="sm" variant="ghost" disabled={busy} aria-label={`${m} 삭제`} onClick={() => remove(i)}>삭제</Button>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : open !== ADD && <p className="tool-hint">아직 저장한 메뉴가 없어요. 손님에게는 {s.biz_type ? `업종(${s.biz_type})` : '업종'}만 보여요.</p>}
      {open === ADD ? form : open === null && <Button variant="ghost" block disabled={busy} onClick={() => start(ADD)}><Icon name="plus" size={18} />메뉴 추가</Button>}
    </section>
  )
}
