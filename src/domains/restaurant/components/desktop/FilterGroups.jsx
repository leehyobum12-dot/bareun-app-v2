// domains/restaurant/components/desktop/FilterGroups.jsx — PC 목록 위의 조건 묶음. 이름을 눌러 펼치고 여러 개를 고른다 (휴대폰은 mobile/FilterMenu.jsx)
import { useState } from 'react';
import Dish from '@/shared/ui/Dish';
import Icon from '@/shared/ui/Icon';
import { tr } from '@/core/i18n';
import { FILTER_GROUPS } from '../../constants';
import { useFilterStore } from '../../stores/filterStore';

export default function FilterGroups() {
  const filters = useFilterStore();
  const [opened, setOpened] = useState(['food']); // 가장 많이 쓰는 음식만 처음부터 펼쳐 둔다
  const toggle = (key) => setOpened((now) => (now.includes(key) ? now.filter((k) => k !== key) : [...now, key]));

  return (
    <div className="d-filters" role="group" aria-label={tr('식당 조건')}>
      {FILTER_GROUPS.map(({ key, name, options }) => {
        const picks = filters[key];
        const open = opened.includes(key);
        return (
          <section key={key} className="d-filter" aria-label={tr(name)}>
            <h2>
              <button type="button" className="d-filter-name" aria-expanded={open} onClick={() => toggle(key)}>
                {tr(name)}
                <span>{options.filter((o) => picks.includes(o.value)).map((o) => tr(o.label)).join(', ')}</span>
                <Icon name="chevron-right" size={18} />
              </button>
            </h2>
            {open && (
              <div className="d-filter-options">
                {options.map(({ value, label, dish, icon }) => (
                  <button key={value} type="button" className={`chip ${dish ? 'chip-food' : 'chip-cert'} ${picks.includes(value) ? 'on' : ''}`} aria-pressed={picks.includes(value)}
                    onClick={() => filters.togglePick(key, value)}>{dish ? <Dish kind={dish} /> : <Icon name={icon} size={16} />}{tr(label)}</button>
                ))}
                {picks.length > 0 && <button type="button" className="d-filter-clear" onClick={() => filters.setPicks(key, [])}>{tr('선택 지우기')}</button>}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
