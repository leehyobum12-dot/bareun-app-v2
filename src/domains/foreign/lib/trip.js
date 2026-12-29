// domains/foreign/lib/trip.js — 외국어로 보는 손님이 여행 전인지 한국에 있는지. 이 기기에만 기억한다
import { useState } from 'react'
import { lang } from '@/core/i18n'
import { onKoreaTime } from '@/core/lib/usage'
import { startCity } from './abroad'

const TRIP_KEY = 'trip'
const CITY_KEY = 'abroad-city'
const read = (key) => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key, value) => { try { localStorage.setItem(key, value) } catch { /* 이번에만 바뀐다 */ } }

/** 'before' 여행 전, 'korea' 한국에서. 고른 적이 없으면 기기가 한국 시간대인지로 정한다 */
export function useTrip() {
  const [trip, setTrip] = useState(() => {
    const saved = read(TRIP_KEY)
    return ['before', 'korea'].includes(saved) ? saved : onKoreaTime() ? 'korea' : 'before'
  })
  return [trip, (next) => { write(TRIP_KEY, next); setTrip(next) }]
}

export function useCity() {
  const [city, setCity] = useState(() => startCity({
    saved: read(CITY_KEY), zone: Intl.DateTimeFormat().resolvedOptions().timeZone, language: lang(),
  }))
  return [city, (id) => { write(CITY_KEY, id); setCity(startCity({ saved: id })) }]
}
