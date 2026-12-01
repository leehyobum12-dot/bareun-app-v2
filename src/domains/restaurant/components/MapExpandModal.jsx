// src/domains/restaurant/components/MapExpandModal.jsx
import { useState, useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import { FitBounds, hasCoords } from './MapHelpers'
import './modals.css'

export default function MapExpandModal({ center, userLoc, markers, onClose }) {
  const [show, setShow] = useState(false)
  useEffect(() => { requestAnimationFrame(() => setShow(true)) }, [])
  const handleClose = () => { setShow(false); setTimeout(onClose, 300) }

  // 좌표 없는 가게 제외 (L.latLngBounds 예외 방지)
  const located = markers.filter(hasCoords)
  const points = [...(userLoc ? [userLoc] : []), ...located.map(m => [m.lat, m.lng])]

  return (
    <div className={`mapfs-overlay ${show ? 'open' : ''}`} onClick={handleClose}>
      <div className="mapfs-card" onClick={(e) => e.stopPropagation()}>
        <div className="mapfs-head">
          <strong>🗺️ 인증식당 지도</strong>
          <button className="dir-close" onClick={handleClose} aria-label="닫기">✕</button>
        </div>
        <div className="mapfs-body">
          <MapContainer
            center={center}
            zoom={13}
            zoomControl={true}          // ✅ 줌 버튼
            scrollWheelZoom={true}     // ✅ 휠/핀치 줌
            dragging={true}            // ✅ 드래그 이동
            style={{ width: '100%', height: '100%' }}
          >
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <FitBounds points={points} />
            {userLoc && <Marker position={userLoc}><Popup>📍 내 위치</Popup></Marker>}
            {located.map(m => (
              <Marker key={m.id} position={[m.lat, m.lng]}>
                <Popup closeButton={false}><strong>{m.store_name}</strong></Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
        <p className="mapfs-hint">핀치·스크롤로 확대/축소, 드래그로 이동하세요</p>
      </div>
    </div>
  )
}
