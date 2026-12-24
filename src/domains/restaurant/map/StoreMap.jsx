// domains/restaurant/map/StoreMap.jsx — 홈 지도 (MapLibre). 용량이 커서 Home.jsx가 따로 불러온다
import { useEffect, useRef, useState } from 'react';
import { addProtocol, AttributionControl, LngLatBounds, Map as MapLibre, Marker, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import Icon from '@/shared/ui/Icon';
import { fontsReady, workerUrl } from './preload';
import { loadTile } from './tiles';
import { mapStyle } from './style';
import { addImages } from './images';
import { addStoreLayers, CLUSTER, PIN, PIN_ON, selectStore, showAllNames, STORES, toGeoJSON } from './storeLayers';
import './StoreMap.css';
import { tr } from '@/core/i18n';

setWorkerUrl(workerUrl);
addProtocol('jeju', loadTile);

const JEJU = [[126.14, 33.19], [126.98, 33.57]];
const PAN_LIMIT = [[125.4, 32.6], [127.7, 34.4]];
const MIN_ZOOM = 7;
const MAX_ZOOM = 18.5;
const TAP_SLOP = 8;       // 손가락이 핀에서 조금 벗어나도 누른 것으로 본다 (px)
const SAME_SPOT = 4e-5;   // 약 4m. 더 확대해도 따로 누를 수 없는 거리

/** 식당이 모인 범위. 많을 때는 멀리 떨어진 몇 곳(추자도) 때문에 섬 전체가 작아지지 않게 양 끝 1%를 뺀다 */
function boundsOf(stores) {
  const range = (key) => {
    const values = stores.map((s) => s[key]).sort((a, b) => a - b);
    const cut = values.length >= 100 ? Math.floor(values.length / 100) : 0;
    return [values[cut], values[values.length - 1 - cut]];
  };
  const [west, east] = range('lng');
  const [south, north] = range('lat');
  return new LngLatBounds([west, south], [east, north]);
}

/**
 * stores: 표시할 식당 [{ id, lat, lng, store_name, … }]
 * fit: 식당이 바뀌면 모두 보이게 맞춘다. fitKey가 그대로면 손님이 움직인 지도는 건드리지 않는다
 * padding: 지도를 가린 검색창과 목록의 크기 { top, right, bottom, left }
 * onView(ids): 지도를 움직여 보이는 식당이 바뀜(가운데에서 가까운 순). 전체에 맞춘 상태면 null
 * onSpot(ids): 같은 자리에 겹친 식당들을 누름
 */
export default function StoreMap({ stores, selectedId, position, fit, fitKey, padding, allNames, onOpen, onView, onSpot, onUnavailable }) {
  const box = useRef(null);
  const [map, setMap] = useState(null); // 식당 층까지 준비된 지도
  const [zoom, setZoom] = useState(null);
  const moved = useRef(false); // 손님이 지도를 움직였는지
  const fitted = useRef(null); // 마지막으로 맞춘 fitKey
  const latest = useRef({});
  latest.current = {
    stores, padding, onOpen, onSpot, onUnavailable,
    onView: (ids) => { moved.current = ids !== null; onView(ids); },
  };

  useEffect(() => {
    let made = null;
    let gone = false;
    let resize = null;

    (async () => {
      await fontsReady();
      if (gone) return;
      try {
        made = new MapLibre({
          container: box.current,
          style: mapStyle(),
          bounds: JEJU,
          fitBoundsOptions: { padding: latest.current.padding },
          minZoom: MIN_ZOOM,
          maxZoom: MAX_ZOOM,
          maxBounds: PAN_LIMIT,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          fadeDuration: 150,
          attributionControl: false,
          trackResize: false, // 아래에서 직접 하고, 손님이 움직인 것과 구별한다
          locale: { 'Map.Title': tr('식당 지도. 화살표 키로 움직이고 더하기, 빼기 키로 확대·축소합니다.') },
        });
      } catch (e) {
        console.warn('[map] 지도를 만들지 못함:', e.message); // WebGL2가 없는 기기
        latest.current.onUnavailable();
        return;
      }
      made.touchZoomRotate.disableRotation();
      made.keyboard.disableRotation();
      made.addControl(new AttributionControl({ compact: false }), 'bottom-left');
      made.on('zoomend', () => setZoom(made.getZoom()));
      // 화면이 바뀌는 동안(회전, 창 크기) 빈 칸이 생기지 않게 한다
      resize = new ResizeObserver(() => made.resize({ resized: true }));
      resize.observe(box.current);

      made.once('style.load', async () => {
        await addImages(made, () => gone);
        if (gone) return;
        addStoreLayers(made, latest.current.stores);
        listen(made, latest);
        setZoom(made.getZoom());
        setMap(made);
      });
    })();

    return () => {
      gone = true;
      resize?.disconnect();
      made?.remove();
    };
  }, []);

  // 연결이 돌아오면 못 받은 지도를 다시 받는다
  useEffect(() => {
    if (!map) return;
    const retry = () => map.refreshTiles('base');
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [map]);

  useEffect(() => { map?.getSource(STORES).setData(toGeoJSON(stores)); }, [map, stores]);
  useEffect(() => { if (map) selectStore(map, selectedId); }, [map, selectedId]);
  useEffect(() => { if (map) showAllNames(map, Boolean(allNames)); }, [map, allNames]);

  const fitAll = () => {
    const { top, right, bottom, left } = padding;
    fitted.current = fitKey;
    map.fitBounds(boundsOf(stores), { padding: { top, right, bottom, left }, maxZoom: 15, animate: false }, { fitted: true });
  };
  useEffect(() => {
    if (!fit) fitted.current = null; // 내 위치를 보다가 끄면 다시 맞춘다
    // 지난 목록을 새 목록으로 바꿨을 뿐이면 보던 자리를 지킨다
    if (map && fit && stores.length && !(moved.current && fitted.current === fitKey)) fitAll();
  }, [map, stores, fit, fitKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // 가려진 크기만 바뀌었을 때는 손님이 보던 자리나 내 위치를 지킨다
  useEffect(() => {
    if (map && fit && !position && stores.length && !moved.current) fitAll();
  }, [padding]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!map || !position) return;
    const [lat, lng] = position;
    const el = document.createElement('div');
    el.className = 'me-marker';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', tr('내 위치'));
    const marker = new Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
    const { padding: pad } = latest.current;
    map.flyTo({
      center: [lng, lat],
      zoom: Math.max(map.getZoom(), 14),
      offset: [(pad.left - pad.right) / 2, (pad.top - pad.bottom) / 2],
      duration: 900,
    });
    return () => { marker.remove(); };
  }, [map, position]);

  const step = (delta) => map?.easeTo({ zoom: Math.round(map.getZoom() + delta), duration: 250 });
  return (
    <div className="store-map" style={{ '--map-bottom': `${padding.cover ?? 0}px` }}>
      <div ref={box} className="store-map-canvas" data-ready={map ? '' : undefined} />
      <div className="map-zoom">
        <button type="button" aria-label={tr('확대')} disabled={zoom >= MAX_ZOOM} onClick={() => step(1)}><Icon name="plus" size={22} /></button>
        <button type="button" aria-label={tr('축소')} disabled={zoom !== null && zoom <= MIN_ZOOM} onClick={() => step(-1)}><Icon name="minus" size={22} /></button>
      </div>
    </div>
  );
}

function listen(map, latest) {
  const at = (id) => latest.current.stores.find((s) => String(s.id) === id);

  map.on('click', async ({ point: { x, y } }) => {
    const [hit] = map.queryRenderedFeatures([[x - TAP_SLOP, y - TAP_SLOP], [x + TAP_SLOP, y + TAP_SLOP]], { layers: [PIN_ON, PIN, CLUSTER] });
    if (!hit) return;
    if (hit.properties.cluster) {
      const zoom = await map.getSource(STORES).getClusterExpansionZoom(hit.properties.cluster_id).catch(() => null);
      if (zoom !== null) map.easeTo({ center: hit.geometry.coordinates, zoom: Math.min(zoom + .3, MAX_ZOOM), duration: 450 });
      return;
    }
    const store = at(hit.properties.id);
    if (!store) return;
    const same = latest.current.stores.filter((s) => Math.abs(s.lat - store.lat) + Math.abs(s.lng - store.lng) < SAME_SPOT);
    if (same.length > 1) latest.current.onSpot(same.map((s) => s.id));
    else latest.current.onOpen(store.id);
  });
  for (const layer of [CLUSTER, PIN, PIN_ON]) {
    map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
  }

  map.on('moveend', (e) => {
    if (e.fitted) return latest.current.onView(null);
    if (e.resized) return;
    const { stores, padding } = latest.current;
    const { clientWidth, clientHeight } = map.getContainer();
    const cover = padding.cover ?? 0;
    // 검색창과 접힌 목록에 가려진 곳은 보이지 않는 것으로 본다
    const inView = new LngLatBounds(
      map.unproject([0, clientHeight - cover]),
      map.unproject([clientWidth, padding.coverTop ?? 0]),
    );
    const center = inView.getCenter();
    const narrow = Math.cos((center.lat * Math.PI) / 180);
    const far = (s) => ((s.lng - center.lng) * narrow) ** 2 + (s.lat - center.lat) ** 2;
    latest.current.onView(stores.filter((s) => inView.contains([s.lng, s.lat])).sort((a, b) => far(a) - far(b)).map((s) => s.id));
  });
}
