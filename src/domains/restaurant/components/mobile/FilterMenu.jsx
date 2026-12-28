// domains/restaurant/components/mobile/FilterMenu.jsx — 휴대폰 지도 위의 조건 묶음. 이름을 누르면 아래로 펼쳐 여러 개를 고른다 (PC는 desktop/FilterGroups.jsx)
import { useEffect, useRef } from 'react';
import Button from '@/shared/ui/Button';
import Dish from '@/shared/ui/Dish';
import Icon from '@/shared/ui/Icon';
import { locale, tr } from '@/core/i18n';
import { FILTER_GROUPS } from '../../constants';
import { useFilterStore } from '../../stores/filterStore';

/** open: 펼친 묶음의 key, count: 지금 조건에 맞는 식당 수(받는 중이면 null) */
export default function FilterMenu({ open, count, onOpen, onClose }) {
  const filters = useFilterStore();
  const group = FILTER_GROUPS.find((g) => g.key === open);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!group) return;
    const onKey = (e) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [group]);

  return (
    <>
      {group && <div className="m-filter-back" onClick={onClose} />}
      <nav className="scroll-x m-filters" aria-label={tr('식당 조건')}>
        {FILTER_GROUPS.map((g) => {
          const picks = filters[g.key].length;
          const on = g === group;
          return (
            <button key={g.key} type="button" className={`chip m-filter ${picks ? 'on' : ''}`} aria-expanded={on} aria-controls={on ? 'm-filter-panel' : undefined}
              onClick={() => (on ? onClose() : onOpen(g.key))}>
              {tr(g.name)}
              {picks > 0 && <b>{picks}</b>}
              <Icon name="chevron-right" size={16} />
            </button>
          );
        })}
      </nav>
      {group && (
        <section className="m-filter-panel" id="m-filter-panel" aria-labelledby="m-filter-title">
          <div className="m-filter-head">
            <h2 id="m-filter-title">{tr(group.name)}</h2>
            <p>{tr('여러 개 고를 수 있어요')}</p>
          </div>
          <div className="m-filter-options">
            {group.options.map(({ value, label, dish, icon }) => {
              const picked = filters[group.key].includes(value);
              return (
                <button key={value} type="button" className={`chip ${dish ? 'chip-food' : 'chip-cert'} ${picked ? 'on' : ''}`} aria-pressed={picked}
                  onClick={() => filters.togglePick(group.key, value)}>
                  {dish ? <Dish kind={dish} /> : <Icon name={icon} size={18} />}<span>{tr(label)}</span>{picked && <Icon name="check" size={16} />}
                </button>
              );
            })}
          </div>
          <div className="m-filter-end">
            <Button variant="ghost" disabled={!filters[group.key].length} onClick={() => filters.setPicks(group.key, [])}>{tr('선택 지우기')}</Button>
            <Button onClick={onClose}>
              {count === null ? tr('찾는 중') : count ? tr('{totalCount}곳 보기', { totalCount: count.toLocaleString(locale()) }) : tr('조건에 맞는 식당이 없어요')}
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
