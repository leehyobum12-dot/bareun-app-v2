// domains/restaurant/components/RegionPicker.jsx — 어디의 식당을 볼지 고르는 창 (휴대폰은 아래에서, PC는 목록 자리에)
import { useEffect, useMemo, useRef, useState } from 'react';
import Button from '@/shared/ui/Button';
import Icon from '@/shared/ui/Icon';
import { useModalA11y } from '@/shared/hooks/useModalA11y';
import { locale, placeName, tr } from '@/core/i18n';
import { findRegions, groupByProvince, PROVINCE_AT_ONCE, shortProvince } from '../lib/regions';
import { regionName } from '../lib/regionName';
import './RegionPicker.css';

const places = (count) => tr('{totalCount}곳', { totalCount: count.toLocaleString(locale()) });

const Row = ({ name, count, on, onClick }) => (
  <li>
    <button type="button" className={`rp-row ${on ? 'on' : ''}`} aria-current={on || undefined} onClick={onClick}>
      <span>{name}</span><small>{places(count)}</small>
    </button>
  </li>
);

/**
 * regions: 식당이 있는 시·군·구 전체. province: 처음에 펼칠 시·도
 * onPick({ province, sigungu }): sigungu가 null이면 시·도 전체
 * onAll: 전국 보기. 없으면 전국을 고를 수 없다
 */
export default function RegionPicker({ regions, failed, onRetry, scope, recent, province, locating, onNear, onPick, onAll, onClose }) {
  const sheet = useRef(null);
  const closeRef = useRef(null);
  const provinceList = useRef(null);
  useModalA11y(sheet, onClose, { initialFocusRef: closeRef });

  const groups = useMemo(() => groupByProvince(regions), [regions]);
  const [chosen, setChosen] = useState(province ?? (scope?.kind === 'region' ? scope.province : null));
  const [text, setText] = useState('');
  const open = groups.find((g) => g.province === chosen) ?? groups[0];
  const found = useMemo(() => findRegions(regions, text, (r) => `${placeName(shortProvince(r.province))} ${placeName(r.sigungu)}`), [regions, text]);
  const known = recent.filter((r) => groups.some((g) => g.province === r.province && (!r.sigungu || g.sigungu.some((s) => s.sigungu === r.sigungu))));
  const isOn = (r) => scope?.kind === 'region' && scope.province === r.province && scope.sigungu === (r.sigungu ?? null);

  // 아래쪽에 있는 시·도가 펼쳐진 채로 열려도 보이게 한다
  useEffect(() => { provinceList.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); }, []);

  return (
    <div className="rp-overlay" onClick={onClose}>
      <div className="rp" ref={sheet} role="dialog" aria-modal="true" aria-labelledby="rp-title" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="rp-head">
          <h2 id="rp-title">{tr('어디를 볼까요?')}</h2>
          <button type="button" className="rp-close" ref={closeRef} aria-label={tr('닫기')} onClick={onClose}><Icon name="close" size={20} /></button>
        </div>
        <div className="rp-top">
          <button type="button" className="rp-near" disabled={locating} onClick={onNear}>
            <Icon name="locate" size={22} /><span>{locating ? tr('찾는 중') : tr('내 주변 식당 보기')}</span><Icon name="chevron-right" size={20} />
          </button>
          <label className="rp-search">
            <Icon name="search" size={20} />
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={20} enterKeyHint="search" autoComplete="off"
              placeholder={tr('지역 이름 검색 (예: 서귀포)')} aria-label={tr('지역 이름 검색')} />
          </label>
          {!text.trim() && known.length > 0 && (
            <div className="rp-recent" role="group" aria-label={tr('최근 본 지역')}>
              <span aria-hidden="true">{tr('최근')}</span>
              {known.map((r) => (
                <button key={`${r.province} ${r.sigungu}`} type="button" onClick={() => onPick(r)}>
                  {regionName(r)}
                </button>
              ))}
            </div>
          )}
        </div>

        {failed ? (
          <div className="rp-empty" role="alert">
            <p>{tr('지역 목록을 불러오지 못했어요.')}</p>
            <Button size="sm" onClick={onRetry}>{tr('다시 시도')}</Button>
          </div>
        ) : text.trim() ? (
          <div className="rp-results" role="status">
            {found.length
              ? <ul>{found.map((r) => <Row key={`${r.province} ${r.sigungu}`} name={regionName(r)} count={r.count} on={isOn(r)} onClick={() => onPick(r)} />)}</ul>
              : <p className="rp-empty">{tr('\'{text}\' 지역에는 아직 식당이 없어요', { text: text.trim() })}</p>}
          </div>
        ) : (
          <div className="rp-columns">
            <div className="rp-provinces" ref={provinceList} role="group" aria-label={tr('시·도')}>
              {onAll && <button type="button" aria-pressed="false" onClick={onAll}>{tr('전국')}</button>}
              {groups.map((g) => (
                <button key={g.province} type="button" aria-pressed={g === open} onClick={() => setChosen(g.province)}>{placeName(shortProvince(g.province))}</button>
              ))}
            </div>
            <ul key={open?.province} aria-label={tr('시·군·구')}>
              {open?.sigungu.length > 1 && open.count <= PROVINCE_AT_ONCE && (
                <Row name={regionName({ province: open.province })} count={open.count} on={isOn({ province: open.province })}
                  onClick={() => onPick({ province: open.province, sigungu: null })} />
              )}
              {open?.sigungu.map((r) => <Row key={r.sigungu} name={placeName(r.sigungu)} count={r.count} on={isOn(r)} onClick={() => onPick(r)} />)}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
