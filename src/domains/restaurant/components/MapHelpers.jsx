// src/domains/restaurant/components/MapHelpers.jsx
//
// 지도 공용 헬퍼
// - hasCoords: 좌표 없는 가게(신규·공공데이터)로 Leaflet이 예외를 던지지 않도록 필터
// - Recenter: MapContainer의 center prop은 마운트 후 무시되므로 위치 변경 시 직접 이동
// - FitBounds: 좌표 "내용"이 바뀔 때만 범위 맞춤 (매 렌더 재실행 → 사용자 줌/이동 초기화 방지)

import { useEffect } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'

export const hasCoords = (p) =>
  p != null && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))

const isLatLng = (pt) =>
  Array.isArray(pt) && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1]))

export function Recenter({ center, zoom }) {
  const map = useMap()
  const lat = center?.[0]
  const lng = center?.[1]
  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.setView([lat, lng], zoom ?? map.getZoom())
    }
  }, [lat, lng, zoom, map])
  return null
}

export function FitBounds({ points, padding = 40 }) {
  const map = useMap()
  const valid = (points ?? []).filter(isLatLng)
  // 배열 참조가 아닌 좌표 값으로 비교
  const key = valid.map((p) => `${p[0]},${p[1]}`).join('|')
  useEffect(() => {
    if (valid.length > 1) {
      map.fitBounds(L.latLngBounds(valid), { padding: [padding, padding] })
    } else if (valid.length === 1) {
      map.setView(valid[0], Math.max(map.getZoom(), 15))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map, padding])
  return null
}
