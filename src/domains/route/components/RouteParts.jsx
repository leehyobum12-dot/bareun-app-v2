// domains/route/components/RouteParts.jsx — 휴대폰과 PC의 길찾기 화면이 같이 쓰는 조각
import { useState } from 'react';
import Icon from '@/shared/ui/Icon';
import Button from '@/shared/ui/Button';
import { formatDistance } from '@/domains/restaurant/lib/distance';
import { tr } from '@/core/i18n';
import { usePlaces } from '../hooks/usePlaces';
import { formatTime, localName, stepIcon, stepTitle } from '../lib/format';

const MODES = [
  { mode: 'car', icon: 'car', name: () => tr('자동차') },
  { mode: 'bus', icon: 'bus', name: () => tr('버스') },
  { mode: 'walk', icon: 'footprints', name: () => tr('도보') },
];

export function ModeTabs({ route: { mode, setMode, routes } }) {
  return (
    <div className="rt-modes" role="group" aria-label={tr('이동 방법')}>
      {MODES.map((m) => {
        const found = routes?.[m.mode];
        return (
          <button key={m.mode} type="button" aria-pressed={mode === m.mode} onClick={() => setMode(m.mode)}>
            <Icon name={m.icon} size={20} />
            <span>{m.name()}</span>
            {found && !found.error && <b>{formatTime(found.seconds)}</b>}
          </button>
        );
      })}
    </div>
  );
}

export function StartRow({ route: { start, locating, locate, startPicking } }) {
  const from = locating ? tr('내 위치를 찾는 중') : start?.mine ? tr('내 위치에서 출발') : start?.name ? tr('{place}에서 출발', { place: localName(start.name) })
    : start ? tr('지도에서 고른 곳에서 출발') : tr('출발할 곳을 정해 주세요');
  return (
    <div className="rt-start">
      <span><Icon name="locate" size={18} /><b>{from}</b></span>
      {!locating && start && !start.mine && <button type="button" onClick={locate}>{tr('내 위치로')}</button>}
      <button type="button" onClick={startPicking}>{tr('출발지 바꾸기')}</button>
    </div>
  );
}

/** 출발할 곳 고르기: 이름으로 찾거나, 내 위치를 쓰거나, 지도를 누른다. autoFocus: PC에서 바로 글자를 적게 */
export function StartPicker({ route: { goal, start, problem, pick, locate, stopPicking }, autoFocus = false }) {
  const [text, setText] = useState('');
  const { list, loading, failed, retry } = usePlaces(text, goal);
  const choose = (place) => pick(place.at, place.name);
  return (
    <div className="rt-pick">
      {problem && <p className="rt-note" role="status">{problem}</p>}
      <form className="rt-find" role="search" onSubmit={(e) => { e.preventDefault(); if (list?.length && !loading) choose(list[0]); }}>
        <Icon name="search" size={20} />
        <input className="input" type="search" value={text} maxLength={40} enterKeyHint="search" autoComplete="off" autoFocus={autoFocus} aria-label={tr('출발할 곳 찾기')} placeholder={tr('역, 동네, 건물 이름')} onChange={(e) => setText(e.target.value)} />
      </form>
      {failed ? <div className="rt-note" role="alert"><p>{tr('장소 자료를 불러오지 못했어요.')}</p><Button size="sm" onClick={retry}>{tr('다시 시도')}</Button></div>
        : !text.trim() ? null
        : list?.length ? (
          <ul className="rt-places">
            {list.map((place) => (
              <li key={`${place.name} ${place.at}`}>
                <button type="button" onClick={() => choose(place)}>
                  <Icon name="map-pin" size={20} />
                  <span><strong>{localName(place.name)}</strong><small>{localName(place.area)}</small></span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="rt-note" role="status">{loading ? tr('장소를 찾고 있어요.') : tr('찾는 곳이 없어요. 다른 이름으로 찾거나 지도를 눌러 주세요.')}</p>}
      <div className="rt-start">
        <span>{tr('지도를 눌러 골라도 돼요.')}</span>
        <button type="button" onClick={locate}>{tr('내 위치로')}</button>
        {start && <button type="button" onClick={stopPicking}>{tr('취소')}</button>}
      </div>
    </div>
  );
}

const PROBLEMS = {
  'start-far': () => tr('출발할 곳 가까이에 길이 없어요. 길에 더 가까운 곳을 골라 주세요.'),
  'goal-far': () => tr('가게 가까이에 이 방법으로 갈 수 있는 길이 없어요.'),
  'walk-far': () => tr('걸어가기에는 먼 곳이에요. 자동차나 버스를 골라 주세요.'),
  apart: () => tr('배를 타야 하거나 길이 이어지지 않는 곳이에요.'),
};

/** 걸리는 시간과 거리. 아직 없으면 지금 무엇을 하는지, 왜 못 찾았는지 */
export function Summary({ route: r }) {
  if (r.failed) {
    return <div className="rt-note" role="alert"><p>{tr('길 자료를 불러오지 못했어요.')}</p><Button size="sm" onClick={() => r.retry()}>{tr('다시 시도')}</Button></div>;
  }
  if (r.locating || r.loading) return <p className="rt-note" role="status">{tr('길을 찾고 있어요.')}</p>;
  if (r.error) return <p className="rt-note" role="alert">{PROBLEMS[r.error]()}</p>;
  if (!r.route) return null;
  return (
    <div className="rt-sum" role="status">
      <p><strong>{formatTime(r.route.seconds)}</strong><span>{formatDistance(r.route.meters)}</span></p>
      <small>{r.mode === 'car' ? tr('지금 막히는 길은 반영하지 않은 예상 시간이에요.') : tr('보통 걸음으로 걸을 때의 예상 시간이에요.')}</small>
    </div>
  );
}

export function Sights({ route: { sights } }) {
  if (!sights.length) return null;
  return (
    <section className="rt-sights" aria-labelledby="rt-sights-title">
      <h3 id="rt-sights-title">{tr('가게 근처에서 찾을 건물')}</h3>
      <ul>{sights.map((s) => <li key={s.name}><Icon name="stores" size={18} /><span>{localName(s.name)}</span><small>{formatDistance(s.meters)}</small></li>)}</ul>
    </section>
  );
}

/** 꺾는 곳. 누르면 지도가 그 자리로 간다 */
export function Steps({ route: { steps }, focused, onFocus }) {
  return (
    <ol className="rt-steps">
      {steps.map((step, i) => (
        <li key={i}>
          <button type="button" aria-pressed={focused === i} onClick={() => onFocus(i)}>
            <Icon name={stepIcon(step.type)} size={22} />
            <span>
              <strong>{stepTitle(step)}{step.road && <em>{localName(step.road)}</em>}</strong>
              {step.sight && <small>{tr('{place} 근처', { place: localName(step.sight) })}</small>}
              {step.meters >= 1 && <small>{tr('{distance} 이동', { distance: formatDistance(step.meters) })}</small>}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}
