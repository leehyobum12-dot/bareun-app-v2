// domains/restaurant/components/ListSheet.jsx — 지도 위로 끌어올리는 식당 목록 (휴대폰·세로 태블릿)
import { useRef } from 'react';
import Icon from '@/shared/ui/Icon';
import { snapTo } from '../lib/sheetSnap';
import { tr } from '@/core/i18n';

const DRAG_START = 6;    // 이만큼 움직이기 전까지는 누르기로 본다 (px)
const RECENT = 100;      // 놓기 직전 이만큼의 움직임으로 빠르기를 잰다 (ms)
export const HANDLE = 28; // 숨겼을 때 남는 손잡이의 높이 (px)

/**
 * view: 'list'(펼침) | 'map'(접음) | 'hidden'(손잡이만 남기고 숨김)
 * peek: 접었을 때 보이는 높이(px). preview는 접은 상태에서도 보이는 부분
 * 끌지 못하는 사람도 제목 버튼과 내리기 버튼으로 똑같이 여닫고 숨길 수 있다
 */
export default function ListSheet({ view, onChange, peek, title, preview, scrollRef, children }) {
  const open = view === 'list';
  const hidden = view === 'hidden';
  const sheetRef = useRef(null);
  const toggleRef = useRef(null);
  const drag = useRef(null);
  const dragged = useRef(false); // 끈 직후의 click으로 카드가 눌리지 않게

  const onPointerDown = (e) => {
    dragged.current = false;
    if (e.button !== 0 || (open && !e.target.closest('.sheet-head'))) return;
    const height = sheetRef.current.offsetHeight;
    const stops = { list: 0, map: height - peek, hidden: height - HANDLE };
    drag.current = { from: e.clientY, stops, y: 0, trail: [{ at: e.timeStamp, y: e.clientY }] };
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.from;
    if (!dragged.current) {
      if (Math.abs(dy) < DRAG_START) return;
      dragged.current = true;
      sheetRef.current.setPointerCapture(e.pointerId);
      sheetRef.current.dataset.dragging = '';
    }
    d.trail = [...d.trail.filter(({ at }) => e.timeStamp - at < RECENT), { at: e.timeStamp, y: e.clientY }];
    d.y = Math.min(d.stops.hidden, Math.max(0, d.stops[view] + dy));
    sheetRef.current.style.transform = `translateY(${d.y}px)`;
  };

  const finish = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !dragged.current) return;
    delete sheetRef.current.dataset.dragging;
    sheetRef.current.style.transform = '';
    if (e.type === 'pointercancel') return;
    // 멈췄다 놓으면 최근 움직임이 없어 튕긴 것으로 보지 않는다
    const recent = d.trail.find(({ at }) => e.timeStamp - at < RECENT);
    const speed = recent ? (d.trail.at(-1).y - recent.y) / Math.max(1, e.timeStamp - recent.at) : 0;
    onChange(snapTo(view, d.y, speed, d.stops));
  };

  return (
    <section
      ref={sheetRef}
      className={`list-sheet ${open ? 'open' : hidden ? 'hidden' : ''}`}
      aria-label={tr('식당 목록')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onClickCapture={(e) => {
        if (!dragged.current) return;
        dragged.current = false;
        if (e.detail === 0) return; // 키보드나 화면 읽기로 누른 것은 끌기와 상관없다
        e.stopPropagation();
        e.preventDefault();
      }}
    >
      <div className="sheet-head">
        <h2>
          <button type="button" ref={toggleRef} className="sheet-toggle" aria-expanded={open} aria-controls="sheet-list" onClick={() => onChange(view === 'map' ? 'list' : 'map')}>
            <span>{title}</span>
            <small><Icon name={open ? 'map' : 'list'} size={18} />{open ? tr('지도 보기') : tr('목록 보기')}</small>
          </button>
        </h2>
        {view === 'map' && (
          <button type="button" className="sheet-hide" aria-label={tr('목록 숨기기')} onClick={() => { onChange('hidden'); toggleRef.current.focus(); }}>
            <Icon name="chevron-right" size={22} />
          </button>
        )}
      </div>
      <div className="sheet-scroll" ref={scrollRef} inert={hidden ? '' : undefined}>
        {preview}
        {/* 접혀 있을 때 화면 밖의 카드로 초점이 가지 않게 한다 (React 18은 inert를 문자열로 받는다) */}
        <div id="sheet-list" inert={open ? undefined : ''}>{children}</div>
      </div>
    </section>
  );
}
