// domains/restaurant/map/StoreMap.jsx — 홈 지도 (MapLibre). 용량이 커서 Home.jsx가 따로 불러온다
import { useEffect, useRef, useState } from 'react';
import { addProtocol, AttributionControl, LngLatBounds, Map as MapLibre, Marker, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import Icon from '@/shared/ui/Icon';
import { fontsReady, workerUrl } from './preload';
import { loadTile } from './tiles';
import { spread } from './spread';
import { mapStyle } from './style';
import { addImages } from './images';
import { canRise, raise, rememberFlat, wantsFlat } from './buildings';
import { showRoute } from '@/domains/route/map/routeLayers';
import { moveBuses, showStops } from '@/domains/route/map/busLayers';
import { addStoreLayers, CLUSTER, hideStores, PIN, PIN_ON, selectStore, showAllNames, showCircle, STORES, toGeoJSON } from './storeLayers';
import './StoreMap.css';
import { tr } from '@/core/i18n';

setWorkerUrl(workerUrl);
addProtocol('store-map', loadTile);

const KOREA = [[125.75, 33.1], [129.75, 38.3]];
const MAINLAND = [127.75, 36.4];
const PAN_LIMIT = [[119, 22], [137, 42]]; // 남쪽은 휴대폰 아래 칸이 지도를 반쯤 가려도 제주가 그 위로 올라올 만큼 둔다
const MIN_ZOOM = 4.8;
const MAX_ZOOM = 18.5;
const DRAW_WAIT_MS = 4000;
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

/** 지도 위 [위도, 경도]에서 반경(m)만큼의 범위 */
function boxAround([lat, lng], radius) {
  const dLat = radius / 111195;
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  return [[lng - dLng, lat - dLat], [lng + dLng, lat + dLat]];
}

/**
 * stores: 표시할 식당 [{ id, lat, lng, store_name, … }]
 * fit: 식당이 바뀌면 모두 보이게 맞춘다. fitKey가 그대로면 손님이 움직인 지도는 건드리지 않는다
 * start: 식당을 받기 전에 보여 줄 범위 [[서, 남], [동, 북]]. 없으면 전국
 * position, radius: 내 위치와 찾는 거리(m). 그 원이 보이게 맞춘다
 * places: 전국을 볼 때 식당 대신 놓는 시·도 이름표 [{ key, name, count, weight, at }]
 * padding: 지도를 가린 검색창과 목록의 크기 { top, right, bottom, left }
 * route: 길찾기 { store(가려는 식당), goal, start, line, mode, steps, sights, picking, focus(크게 볼 자리), bus(정류장과 버스. useStoreBus의 map) }. 좌표는 [경도, 위도]. 없으면 null
 * onPick([경도, 위도]): 출발할 곳을 고름
 * bottom: 지도 단추와 출처 표시를 띄울 높이(px)
 * onView(ids, view): 지도를 움직여 보이는 식당이 바뀜(가운데에서 가까운 순). 전체에 맞춘 상태면 null
 *   view는 보고 있는 곳 { center: [위도, 경도], radius(m), zoom }
 * onReady(준비됨): 지도가 그려지면 true, 치워지면 false
 * onSpot(ids): 같은 자리에 겹친 식당들을 누름
 */
export default function StoreMap({ stores, start, places, selectedId, position, radius, fit, fitKey, padding, bottom, allNames, locating, route = null, onPick, onLocate, onOpen, onPlace, onView, onSpot, onUnavailable, onReady }) {
  const box = useRef(null);
  const [map, setMap] = useState(null); // 식당 층까지 준비된 지도
  const [zoom, setZoom] = useState(null);
  const [flat, setFlat] = useState(wantsFlat);
  const [canTilt, setCanTilt] = useState(false); // 입체와 평면을 바꿀 수 있는 곳인지
  const moved = useRef(false); // 손님이 지도를 움직였는지
  const fitted = useRef(null); // 마지막으로 맞춘 fitKey
  const latest = useRef({});
  latest.current = {
    stores, padding, route, onPick, onOpen, onPlace, onSpot, onUnavailable,
    onView: (ids, view) => { moved.current = ids !== null; onView(ids, view); },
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
          bounds: start ?? KOREA,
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
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!map || !onReady) return;
    // 땅 그림이 오기 전에는 온통 바다색이라 잘못 보인다. 다 그려진 뒤에 알리되, 못 받아도 기다리게만 하지 않는다
    const done = () => onReady(true);
    const timer = setTimeout(done, DRAW_WAIT_MS);
    map.once('idle', done);
    return () => { clearTimeout(timer); map.off('idle', done); onReady(false); };
  }, [map, onReady]);

  // 연결이 돌아오면 못 받은 지도를 다시 받는다
  useEffect(() => {
    if (!map) return;
    const retry = () => map.refreshTiles('base');
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [map]);

  useEffect(() => { map?.getSource(STORES).setData(toGeoJSON(stores)); }, [map, stores]);
  const selected = selectedId == null ? undefined : stores.find((s) => String(s.id) === String(selectedId));
  useEffect(() => { if (map) selectStore(map, selected); }, [map, selected]);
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
  // 보던 자리를 지키는 동안 식당을 새로 받으면, 그 자리에 보이는 식당을 다시 알린다
  useEffect(() => { if (map && !fit && moved.current) tellView(map, latest); }, [map, stores, fit]);
  // 가려진 크기만 바뀌었을 때는 손님이 보던 자리나 내 위치를 지킨다
  useEffect(() => {
    if (map && fit && !position && stores.length && !moved.current) fitAll();
  }, [padding]); // eslint-disable-line react-hooks/exhaustive-deps

  // 확대하면 건물이 서고, 멀어지면 눕는다
  useEffect(() => {
    if (!map) return;
    const update = () => { raise(map, flat); setCanTilt(canRise(map)); };
    // moveend 안에서 바로 기울이면 지도의 남은 moveend와 서로를 끝없이 불러 화면이 멈춘다. 이동이 다 끝난 뒤에 한다
    let timer;
    const later = () => { clearTimeout(timer); timer = setTimeout(update); };
    update();
    map.on('moveend', later);
    return () => { clearTimeout(timer); map.off('moveend', later); };
  }, [map, flat]);

  useEffect(() => (map && position && !route ? placeDot(map, [position[1], position[0]], tr('내 위치')) : undefined), [map, position, route]);

  // ── 길찾기 ── 보던 자리를 기억했다가 닫을 때 돌아간다
  const routing = Boolean(route);
  useEffect(() => {
    if (!map || !routing) return;
    const before = { center: map.getCenter(), zoom: map.getZoom() };
    hideStores(map, true);
    return () => {
      if (!map.style) return; // 지도가 먼저 지워졌다
      hideStores(map, false);
      showRoute(map, null);
      map.jumpTo(before, { resized: true });
    };
  }, [map, routing]);
  const { store: goalStore, line, mode, steps, sights, start: from, goal, picking, focus, bus } = route ?? {};
  const { stops, stop, buses, number, route: busLine } = bus ?? {};
  useEffect(() => {
    if (map && routing) showRoute(map, { store: goalStore, line, mode, steps, sights, start: from, goal });
  }, [map, routing, goalStore, line, mode, steps, sights, from, goal]);
  useEffect(() => (map && from && !stops ? placeDot(map, from, tr('출발')) : undefined), [map, from, stops]);
  // ── 버스 ── 새 자리를 받을 때마다 옛 자리에서 미끄러지듯 옮긴다
  useEffect(() => {
    if (map) showStops(map, stops ? { stops: busLine ? [stop] : stops, stop } : null); // 버스를 고르면 탈 정류장만 남긴다
  }, [map, stops, stop, busLine]);
  const drawn = useRef({ line: null, buses: [] });
  useEffect(() => {
    if (!map) return;
    const before = drawn.current.line === busLine ? drawn.current.buses : [];
    drawn.current = { line: busLine, buses: buses ?? [] };
    return moveBuses(map, before, buses ?? [], number);
  }, [map, buses, number, busLine]);
  const { top, right, bottom: under, left } = padding;
  useEffect(() => {
    if (!map || !routing || focus || busLine) return;
    const bounds = new LngLatBounds(goal, goal);
    for (const point of picking ? [] : stops ? stops.map((s) => [s.lng, s.lat]) : [from, ...(line ?? [])]) if (point) bounds.extend(point);
    const alone = picking || (stops ? !stops.length : !from);
    // 핀은 그 자리 위로 서고 이름은 아래에 적혀서 위아래를 더 비운다
    map.fitBounds(bounds, { padding: { top: top + 64, right: right + 16, bottom: under + 32, left: left + 16 }, maxZoom: alone ? 13 : 16.5, duration: 600 }, { resized: true });
  }, [map, routing, line, from, goal, picking, focus, stops, busLine, top, right, under, left]);
  const shown = useRef(null);
  useEffect(() => {
    const apart = (at) => Math.hypot((at.lng - stop.lng) * .8, at.lat - stop.lat); // 0.8: 우리나라에서 경도 1도는 위도 1도보다 짧다
    const near = map && stop && [...buses ?? []].sort((a, b) => apart(a) - apart(b))[0];
    if (!near || shown.current === busLine) { if (!busLine) shown.current = null; return; }
    shown.current = busLine; // 노선을 고를 때 한 번만 맞춘다. 버스를 따라 지도가 계속 움직이지 않게
    const bounds = new LngLatBounds();
    for (const at of [near, stop, goalStore]) bounds.extend([at.lng, at.lat]);
    map.fitBounds(bounds, { padding: { top: top + 64, right: right + 32, bottom: under + 56, left: left + 32 }, maxZoom: 16.5, duration: 600 }, { resized: true });
  }, [map, buses, busLine, stop, goalStore, top, right, under, left]);
  useEffect(() => {
    if (map && focus) map.easeTo({ center: focus, zoom: 17, offset: [(left - right) / 2, (top - under) / 2], duration: 600 }, { resized: true });
  }, [map, focus, top, right, under, left]);
  useEffect(() => {
    if (!map) return;
    showCircle(map, position, radius);
    if (!position || fit || latest.current.route) return;
    const { top, right, bottom, left } = latest.current.padding;
    map.fitBounds(boxAround(position, radius), { padding: { top, right, bottom, left }, duration: 900 });
  }, [map, position, radius, fit]);

  // 전국: 시·도 이름표
  useEffect(() => {
    if (!map || !places) return;
    const { top, right, bottom, left } = latest.current.padding;
    const view = map.cameraForBounds(KOREA, { padding: { top, right, bottom, left } });
    // 작은 휴대폰에서는 전국이 다 들어가지 않는다. 그대로 맞추면 제주만 남으니 육지를 가운데에 둔다
    if (view?.zoom >= MIN_ZOOM) map.jumpTo(view, { fitted: true });
    else map.easeTo({ center: MAINLAND, zoom: MIN_ZOOM, offset: [0, (top - bottom) / 2], animate: false }, { fitted: true });
    const markers = places.map(({ key, name, count, at: [lat, lng] }) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'place-marker';
      el.setAttribute('aria-label', `${name} ${count}`); // 자리가 좁아 개수를 숨겨도 읽어 준다
      el.append(name, Object.assign(document.createElement('b'), { textContent: count }));
      el.addEventListener('click', () => latest.current.onPlace(key));
      return new Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
    });
    const measure = (small) => markers.map((marker) => {
      const el = marker.getElement();
      el.classList.toggle('small', small);
      return [el.offsetWidth, el.offsetHeight];
    });
    const [full, small] = [measure(false), measure(true)];
    // 서로 가리지 않게 놓는다. 확대할수록 제자리로 돌아온다
    const arrange = () => {
      const { clientWidth, clientHeight } = map.getContainer();
      const { cover = 0, coverTop = 0 } = latest.current.padding;
      const result = spread(markers.map((marker, i) => {
        const { x, y } = map.project(marker.getLngLat());
        return { x, y, full: full[i], small: small[i], weight: places[i].weight };
      }), { left: 4, top: coverTop + 4, right: clientWidth - 4, bottom: clientHeight - cover - 4 });
      markers.forEach((marker, i) => {
        marker.getElement().classList.toggle('small', result.small);
        marker.getElement().hidden = !result.offsets[i];
        marker.setOffset(result.offsets[i] ?? [0, 0]);
      });
    };
    arrange();
    map.on('zoomend', arrange);
    return () => { map.off('zoomend', arrange); markers.forEach((m) => m.remove()); };
  }, [map, places]);

  const step = (delta) => map?.easeTo({ zoom: Math.round(map.getZoom() + delta), duration: 250 });
  return (
    <div className="store-map" style={{ '--map-bottom': `${bottom}px` }}>
      <div ref={box} className="store-map-canvas" data-ready={map ? '' : undefined} />
      {canTilt && (
        <button type="button" className="map-tilt" aria-label={flat ? tr('입체로 보기') : tr('평면으로 보기')} onClick={() => { rememberFlat(!flat); setFlat(!flat); }}>{flat ? '3D' : '2D'}</button>
      )}
      <button type="button" className="map-locate" hidden={routing} aria-label={tr('내 주변 식당 보기')} disabled={locating} onClick={onLocate}><Icon name="locate" size={24} /></button>
      <div className="map-zoom">
        <button type="button" aria-label={tr('확대')} disabled={zoom >= MAX_ZOOM} onClick={() => step(1)}><Icon name="plus" size={22} /></button>
        <button type="button" aria-label={tr('축소')} disabled={zoom !== null && zoom <= MIN_ZOOM} onClick={() => step(-1)}><Icon name="minus" size={22} /></button>
      </div>
    </div>
  );
}

/** 파란 점을 놓고, 지우는 함수를 돌려준다 */
function placeDot(map, at, label) {
  const el = document.createElement('div');
  el.className = 'me-marker';
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label);
  const marker = new Marker({ element: el }).setLngLat(at).addTo(map);
  return () => { marker.remove(); };
}

function listen(map, latest) {
  const at = (id) => latest.current.stores.find((s) => String(s.id) === id);

  map.on('click', async ({ point: { x, y }, lngLat }) => {
    if (latest.current.route) {
      if (latest.current.route.picking) latest.current.onPick([lngLat.lng, lngLat.lat]);
      return;
    }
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
    if (e.resized || latest.current.route) return;
    tellView(map, latest);
  });
}

/** 지금 보이는 곳과 그 안의 식당을 알린다 */
function tellView(map, latest) {
  const { stores, padding } = latest.current;
  const { clientWidth, clientHeight } = map.getContainer();
  const cover = padding.cover ?? 0;
  // 검색창과 접힌 목록에 가려진 곳은 보이지 않는 것으로 본다
  const above = padding.coverTop ?? 0;
  const inView = new LngLatBounds();
  // 지도를 기울이면 위쪽이 더 넓게 보이므로 네 귀퉁이를 모두 담는다
  for (const x of [0, clientWidth]) for (const y of [above, clientHeight - cover]) inView.extend(map.unproject([x, y]));
  const center = inView.getCenter();
  const narrow = Math.cos((center.lat * Math.PI) / 180);
  const far = (s) => ((s.lng - center.lng) * narrow) ** 2 + (s.lat - center.lat) ** 2;
  latest.current.onView(stores.filter((s) => inView.contains([s.lng, s.lat])).sort((a, b) => far(a) - far(b)).map((s) => s.id), {
    center: [center.lat, center.lng],
    radius: center.distanceTo(inView.getNorthEast()),
    zoom: map.getZoom(),
  });
}
