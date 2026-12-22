// src/domains/owner/components/PinPicker.jsx — 사장님이 지도에서 가게 위치를 직접 정한다
import { useCallback, useEffect, useRef, useState } from 'react'
import { MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { TILE_URL, TILE_ATTRIBUTION } from '@/shared/constants/map'

const KOREA = { lat: 36.2, lng: 127.8 }
const START_ZOOM = { address: 18, road: 16, area: 14 }
const KOREA_ZOOM = 7
// 이보다 멀리서 보면 핀을 건물에 맞출 수 없다
const MIN_ZOOM = 16
// 이만큼(미터) 움직여야 사장님이 위치를 맞춘 것으로 본다
const MOVED_METERS = 3

const round = (n) => Math.round(n * 1e6) / 1e6

function Watcher({ onChange }) {
    const map = useMap()
    const start = useRef(null)

    const report = useCallback(() => {
        start.current ??= map.getCenter()
        onChange({
            center: map.getCenter(),
            zoom: map.getZoom(),
            moved: map.distance(start.current, map.getCenter()) > MOVED_METERS,
        })
    }, [map, onChange])

    useMapEvents({
        moveend: report,
        click: (e) => map.panTo(e.latlng),
    })
    useEffect(() => {
        map.attributionControl.setPrefix(false)
        report()
    }, [map, report])
    return null
}

/** start: 주소로 찾은 시작 위치 { lat, lng, precision } 또는 null */
export default function PinPicker({ address, start, onConfirm, onBack }) {
    const [view, setView] = useState(null)

    const close = (view?.zoom ?? 0) >= MIN_ZOOM
    const placed = start?.precision === 'address' || view?.moved
    const guide = !start || start.precision === 'area'
        ? '지도를 움직이고 확대해서 가게 위에 핀을 맞춰 주세요.'
        : start.precision === 'road'
            ? '도로까지만 찾았어요. 지도를 움직여 가게 위에 핀을 맞춰 주세요.'
            : '핀이 가게 위에 있는지 확인해 주세요. 다르면 지도를 움직여 맞춰 주세요.'

    return (
        <div className="ow-pin">
            <div className="ow-pin-info">
                <strong>{address}</strong>
                <p id="ow-pin-guide">{guide}</p>
            </div>
            <div className="ow-pin-map" role="group" aria-label="가게 위치 지도. 화살표 키로 움직이고 더하기, 빼기 키로 확대·축소합니다.">
                <MapContainer center={start ?? KOREA} zoom={start ? START_ZOOM[start.precision] : KOREA_ZOOM}
                    scrollWheelZoom="center" touchZoom="center" doubleClickZoom="center"
                    style={{ width: '100%', height: '100%' }}>
                    <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} />
                    <Watcher onChange={setView} />
                </MapContainer>
                <span className="ow-pin-mark"><Icon name="map-pin" size={44} strokeWidth={2} /></span>
            </div>
            <div className="ow-pin-actions">
                <p role="status">
                    {!close ? '지도를 더 확대하면 저장할 수 있어요.' : !placed ? '지도를 움직여 핀을 맞추면 저장할 수 있어요.' : ''}
                </p>
                <Button size="lg" block disabled={!close || !placed} aria-describedby="ow-pin-guide"
                    onClick={() => onConfirm({ lat: round(view.center.lat), lng: round(view.center.lng) })}>
                    이 위치로 저장
                </Button>
                <Button variant="ghost" block onClick={onBack}>주소 다시 검색</Button>
            </div>
        </div>
    )
}
