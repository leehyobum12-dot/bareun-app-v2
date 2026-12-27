// 첫 화면의 '오늘'과 '빠진 것'을 셈한다. 화면이 없는 순수 함수만 둔다
import { addDays, daysBetween } from '../../../shared/utils/day.js'
import { counter, orderTotal, won } from './supply.js'
import { categoryName } from './team.js'

const STALE = 10 // 센 지 이만큼 지나면 다시 세어 보라고 한다

export function todayBook({ orders, ledger, shifts, pays, stock, staff, events = [] }, today) {
  const bought = orders.filter((o) => o.day === today)
  const entries = ledger.filter((e) => e.day === today)
  const worked = shifts.filter((s) => s.day === today)
  const sum = (list, of) => list.reduce((total, x) => total + of(x), 0)
  const sales = entries.filter((e) => e.kind === 'sales')
  const spent = sum(bought, (o) => orderTotal(o.items)) + sum(entries.filter((e) => e.kind === 'cost'), (e) => e.amount)
    + sum(pays.filter((p) => p.paidOn === today), (p) => p.amount)
  const nameOf = (id) => staff.find((p) => p.id === id)?.name ?? '직원'
  const done = [
    ...bought.flatMap((o) => o.items.map((i, n) => ({ key: `${o.id}-${n}`, tag: '발주', title: `${i.name} ${i.qty}${counter(i.unit)}`, sub: i.price ? won(i.price * i.qty) : '가격 안 적음', view: 'order', target: o.id }))),
    ...worked.map((s) => ({ key: s.id, tag: '근무', title: nameOf(s.staff), sub: `${s.start} ~ ${s.end}`, view: 'staffer', target: s.staff })),
    ...entries.map((e) => ({ key: e.id, tag: e.kind === 'sales' ? '매출' : '지출', title: categoryName[e.category], sub: won(e.amount), view: 'ledger' })),
    ...stock.filter((s) => s.day === today).map((s) => ({ key: s.key, tag: '재고', title: s.name, sub: `${s.qty} 남음`, view: 'stock' })),
    ...events.filter((e) => e.day === today).map((e) => ({ key: e.id, tag: '일정', title: e.title, sub: e.at ?? '', view: 'schedule' })),
  ]
  return { sales: sales.length ? sum(sales, (e) => e.amount) : null, spent, workers: new Set(worked.map((s) => s.staff)).size, done }
}

/** 평소에 적던 것인데 비어 있는 것. 한 번도 안 적은 것은 묻지 않는다 */
export function missing({ ledger, shifts, stock, staff }, today) {
  const yesterday = addDays(today, -1)
  const list = []
  const sales = ledger.filter((e) => e.kind === 'sales')
  if (sales.some((e) => e.day < yesterday) && !sales.some((e) => e.day === yesterday)) {
    list.push({ key: 'sales', tag: '매출', title: '어제 매출이 비어 있어요', view: 'ledger' })
  }
  for (const person of staff.filter((p) => !p.leftOn)) {
    const mine = shifts.filter((s) => s.staff === person.id)
    // 지난 2주 같은 요일에 모두 일했는데 어제만 없으면 빠뜨렸을 수 있다
    const usual = [7, 14].every((n) => mine.some((s) => s.day === addDays(yesterday, -n)))
    if (usual && !mine.some((s) => s.day === yesterday)) {
      list.push({ key: person.id, tag: '근무', title: `${person.name} 어제 근무가 비어 있어요`, view: 'staffer', target: person.id })
    }
  }
  const old = stock.filter((s) => daysBetween(s.day, today) >= STALE)
  if (old.length) {
    list.push({ key: 'stock', tag: '재고', title: `${old[0].name}${old.length > 1 ? ` 말고 ${old.length - 1}개` : ''}를 센 지 ${STALE}일이 넘었어요`, view: 'stock' })
  }
  return list
}
