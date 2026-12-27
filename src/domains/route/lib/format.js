// domains/route/lib/format.js — 길찾기 화면의 글자
import { mapNamer, tr } from '@/core/i18n';

export function formatTime(seconds) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  if (!hours) return tr('{minutes}분', { minutes });
  return minutes % 60 ? tr('{hours}시간 {minutes}분', { hours, minutes: minutes % 60 }) : tr('{hours}시간', { hours });
}

/** 길과 건물 이름을 보는 언어에 맞춘다 */
export const localName = (name) => (name ? mapNamer()?.(name) ?? name : name);

/** 안내 한 줄의 제목 */
export function stepTitle({ type, exit, side }) {
  switch (type) {
    case 'start': return tr('출발');
    case 'straight': return tr('직진');
    case 'left': return tr('좌회전');
    case 'right': return tr('우회전');
    case 'slight-left': return tr('왼쪽 길');
    case 'slight-right': return tr('오른쪽 길');
    case 'sharp-left': return tr('크게 좌회전');
    case 'sharp-right': return tr('크게 우회전');
    case 'u-turn': return tr('돌아서 반대쪽으로');
    case 'roundabout': return tr('회전교차로에서 {exit}번째 출구', { exit });
    default: return side === 'left' ? tr('도착. 가게는 왼쪽에 있어요') : side === 'right' ? tr('도착. 가게는 오른쪽에 있어요') : tr('도착');
  }
}

export const stepIcon = (type) => (type === 'start' ? 'locate' : type === 'arrive' ? 'map-pin' : type === 'straight' ? 'arrow-up'
  : type === 'roundabout' ? 'refresh' : type.endsWith('right') ? 'turn-right' : 'turn-left');
