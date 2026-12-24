// domains/restaurant/components/ScopeCards.jsx — 보는 범위와 함께 나오는 칸: 처음 묻기, 거리 넓히기, 시·도별 식당 수
import Button from '@/shared/ui/Button';
import Icon from '@/shared/ui/Icon';
import { locale, placeName, rich, tr } from '@/core/i18n';
import { shortProvince } from '../lib/regions';

const places = (count) => tr('{totalCount}곳', { totalCount: count.toLocaleString(locale()) });

/** 아직 아무 곳도 고르지 않은 손님에게 어디에서 찾을지 묻는다 */
export function WhereToEat({ locating, onNear, onPick }) {
  return (
    <section className="where" aria-labelledby="where-title">
      <h2 id="where-title">{rich('어디에서 드실 <br>식당을 찾으세요?')}</h2>
      <p>{tr('나중에 언제든 바꿀 수 있어요.')}</p>
      <div className="where-buttons">
        <Button size="lg" block disabled={locating} onClick={onNear}><Icon name="locate" size={22} />{locating ? tr('찾는 중') : tr('내 주변에서 찾기')}</Button>
        <Button size="lg" block variant="soft" onClick={onPick}><Icon name="map-pin" size={22} />{tr('지역을 직접 고르기')}</Button>
      </div>
      <div className="where-note"><Icon name="shield" size={20} /><span>{tr('내 위치는 이 기기 안에서 거리를 재는 데만 써요. 정확한 위치는 서버로 보내지 않아요.')}</span></div>
    </section>
  );
}

/** options: [{ radius(m), count }] */
export function WidenNear({ options, radius, onChange }) {
  return (
    <section className="widen">
      <h3>{tr('가까운 식당이 적어요. 더 넓게 볼까요?')}</h3>
      <div role="group" aria-label={tr('찾는 거리')}>
        {options.map((o) => (
          <button key={o.radius} type="button" aria-pressed={o.radius === radius} onClick={() => onChange(o.radius)}>
            {o.radius / 1000}km<small>{places(o.count)}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

/** groups: groupByProvince의 결과 */
export function ProvinceRows({ groups, onPick }) {
  return (
    <ul className="region-rows">
      {groups.map((g) => (
        <li key={g.province}>
          <button type="button" onClick={() => onPick(g)}>
            <span>{placeName(shortProvince(g.province))}</span><small>{places(g.count)}</small><Icon name="chevron-right" size={20} />
          </button>
        </li>
      ))}
    </ul>
  );
}
