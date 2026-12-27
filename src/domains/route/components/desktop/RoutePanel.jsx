// domains/route/components/desktop/RoutePanel.jsx — PC 길찾기. 가게 상세처럼 목록 자리에 놓여 지도를 가리지 않는다 (휴대폰은 mobile/RouteSheet)
import { useEffect, useRef } from 'react';
import Button from '@/shared/ui/Button';
import Icon from '@/shared/ui/Icon';
import { storeName, tr } from '@/core/i18n';
import { ModeTabs, Sights, StartPicker, StartRow, Steps, Summary } from '../RouteParts';
import BusStops from '../BusParts';
import '../route.css';
import './route.desktop.css';

export default function RoutePanel({ store, route, bus, stopWalk, focused, onFocus, onClose, onNavigate }) {
  const head = useRef(null);
  useEffect(() => { head.current.focus(); }, []);
  const ready = Boolean(route.route) && !route.picking;
  const riding = route.mode === 'bus';
  return (
    <div className="dir-overlay rd-overlay open">
      <section className="dir-card rd-card rt rt-panel" aria-labelledby="rt-title">
        <header className="rt-head">
          <h2 id="rt-title" ref={head} tabIndex={-1}>{tr('{store_name} 가는 길', { store_name: storeName(store.store_name) })}</h2>
          <button type="button" className="rt-close" onClick={onClose} aria-label={tr('길찾기 닫기')}><Icon name="close" size={22} /></button>
        </header>
        <div className="rt-top">
          <ModeTabs route={route} />
          {!riding && (route.picking ? <StartPicker route={route} autoFocus /> : <><StartRow route={route} /><Summary route={route} /></>)}
        </div>
        <div className="rt-more">
          {riding && <BusStops bus={bus} walk={stopWalk} />}
          {ready && <Steps route={route} focused={focused} onFocus={onFocus} />}
          {!riding && !route.picking && <Sights route={route} />}
        </div>
        <div className="rd-actions">
          <Button size="lg" variant="ghost" onClick={onNavigate}><Icon name="navigation" size={20} />{tr('카카오맵으로 안내')}</Button>
        </div>
      </section>
    </div>
  );
}
