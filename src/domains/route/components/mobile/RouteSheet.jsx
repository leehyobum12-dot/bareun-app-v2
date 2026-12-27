// domains/route/components/mobile/RouteSheet.jsx — 휴대폰 길찾기. 지도 아래쪽에 놓이는 칸 (PC는 desktop/RoutePanel)
import { useEffect, useRef, useState } from 'react';
import Icon from '@/shared/ui/Icon';
import { storeName, tr } from '@/core/i18n';
import { ModeTabs, Sights, StartRow, Steps, Summary } from '../RouteParts';
import BusStops from '../BusParts';
import '../route.css';
import './route.mobile.css';

/** onCover(px): 지도 아래쪽을 가린 높이가 바뀔 때 알린다. 경로를 그 위에 맞춘다 */
export default function RouteSheet({ store, route, bus, focused, onFocus, onCover, onClose, onNavigate }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const head = useRef(null);

  useEffect(() => {
    head.current.focus();
    const sheet = box.current; // 닫힌 뒤에 한 번 더 불릴 수 있어 ref를 다시 읽지 않는다
    const watch = new ResizeObserver(() => { if (sheet.isConnected) onCover(sheet.offsetHeight); });
    watch.observe(sheet);
    return () => watch.disconnect();
  }, [onCover]);

  // 꺾는 곳을 누르면 칸을 접어 지도를 보여 준다
  const focus = (i) => { setOpen(false); onFocus(i); };
  const ready = Boolean(route.route) && !route.picking;
  const riding = route.mode === 'bus';
  return (
    <section ref={box} className={`rt rt-sheet ${open && ready ? 'open' : ''}`} aria-labelledby="rt-title">
      <header className="rt-head">
        <h2 id="rt-title" ref={head} tabIndex={-1}>{tr('{store_name} 가는 길', { store_name: storeName(store.store_name) })}</h2>
        <button type="button" className="rt-close" onClick={onClose} aria-label={tr('길찾기 닫기')}><Icon name="close" size={22} /></button>
      </header>
      <ModeTabs route={route} />
      {riding
        ? <div className="rt-more rt-bus"><BusStops bus={bus} /></div>
        : <><StartRow route={route} /><Summary route={route} /></>}
      {ready && open && (
        <div className="rt-more">
          <Steps route={route} focused={focused} onFocus={focus} />
          <Sights route={route} />
        </div>
      )}
      <div className="rt-actions">
        {ready && <button type="button" className="rt-toggle" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'map' : 'list'} size={20} />{open ? tr('지도 보기') : tr('꺾는 곳 보기')}</button>}
        <button type="button" onClick={onNavigate}><Icon name="navigation" size={20} />{tr('카카오맵으로 안내')}</button>
      </div>
    </section>
  );
}
