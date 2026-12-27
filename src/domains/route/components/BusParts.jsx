// domains/route/components/BusParts.jsx — 가게 근처 정류장과 올 버스. 휴대폰과 PC가 같이 쓴다
import Button from '@/shared/ui/Button';
import Icon from '@/shared/ui/Icon';
import { formatDistance } from '@/domains/restaurant/lib/distance';
import { tr } from '@/core/i18n';
import { formatTime, localName } from '../lib/format';

const SOON = 90; // 이보다 적게 남으면 '곧 도착' (초)

function Arrivals({ bus: { arrivals, buses, routeId, number, chooseRoute } }) {
  if (arrivals.isError) return <Failed onRetry={arrivals.refetch} />;
  if (!arrivals.data) return <p className="rt-note" role="status">{tr('버스를 찾고 있어요.')}</p>;
  return (
    <>
      {!arrivals.data.length && <p className="rt-note" role="status">{tr('지금 이 정류장에 올 버스 정보가 없어요.')}</p>}
      <ul className="bus-lines">
        {arrivals.data.map((line) => (
          <li key={line.route}>
            <button type="button" aria-pressed={routeId === line.route} onClick={() => chooseRoute(line)}>
              <strong>{line.number}</strong>
              <span>
                <b>{line.seconds < SOON ? tr('곧 도착') : tr('{time} 뒤', { time: formatTime(line.seconds) })}</b>
                <small>{[
                  line.stops > 0 && tr('정류장 {count}개 전', { count: line.stops }), line.low && tr('저상버스'),
                  line.next !== null && tr('다음 버스 {time} 뒤', { time: formatTime(line.next) }),
                ].filter(Boolean).join(' · ')}</small>
              </span>
              <Icon name="map-pin" size={20} />
            </button>
          </li>
        ))}
      </ul>
      {routeId && !buses.isPending && (
        <p className="rt-note" role="status">{buses.data?.length
          ? tr('지도에 {number}번 버스 {count}대가 보여요. 30초마다 새로 받아요.', { number, count: buses.data.length })
          : tr('{number}번 버스가 지금 어디 있는지 알 수 없어요.', { number })}</p>
      )}
      {!routeId && arrivals.data.length > 0 && <p className="rt-note">{tr('버스를 누르면 지금 어디 있는지 지도에 보여요.')}</p>}
    </>
  );
}

function Failed({ onRetry }) {
  return <div className="rt-note" role="alert"><p>{tr('버스 정보를 불러오지 못했어요.')}</p><Button size="sm" onClick={() => onRetry()}>{tr('다시 시도')}</Button></div>;
}

export default function BusStops({ bus, walk }) {
  const { stops, list, stop, chooseStop } = bus;
  if (stops.isError) return <Failed onRetry={stops.refetch} />;
  if (stops.isPending) return <p className="rt-note" role="status">{tr('가게 근처 정류장을 찾고 있어요.')}</p>;
  if (!list.length) return <p className="rt-note" role="status">{tr('가게 근처의 버스 정보가 없어요. 카카오맵에서 확인해 주세요.')}</p>;
  return (
    <div className="bus-stops">
      <h3>{tr('가게 근처 정류장')}</h3>
      {list.map((s) => (
        <section key={s.id} aria-label={localName(s.name)}>
          <button type="button" className="bus-stop" aria-expanded={s === stop} onClick={() => chooseStop(s)}>
            <Icon name="bus" size={20} />
            <span><strong>{localName(s.name)}</strong><small>{[s.number, tr('가게에서 {distance}', { distance: formatDistance(s.meters) })].filter(Boolean).join(' · ')}</small></span>
          </button>
          {s === stop && walk && <p className="bus-walk"><Icon name="footprints" size={18} />{tr('가게까지 걸어서 {time}', { time: formatTime(walk.seconds) })}<small>{formatDistance(walk.meters)}</small></p>}
          {s === stop && <Arrivals bus={bus} />}
        </section>
      ))}
      <p className="bus-source">{tr('자료: 국토교통부, 서울특별시')}</p>
    </div>
  );
}
