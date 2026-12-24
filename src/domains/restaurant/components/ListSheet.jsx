// domains/restaurant/components/ListSheet.jsx — 지도 위로 끌어올리는 식당 목록 (휴대폰·세로 태블릿)
import { useRef } from 'react';
import Icon from '@/shared/ui/Icon';
import { tr } from '@/core/i18n';

const DRAG_START = 6;    // 이만큼 움직이기 전까지는 누르기로 본다 (px)
const FLICK = 0.4;       // 이보다 빠르게 튕기면 거리와 상관없이 그 방향으로 (px/ms)

/**
 * peek: 접었을 때 보이는 높이(px). preview는 접은 상태에서도 보이는 부분
 * 끌지 못하는 사람도 제목 버튼으로 똑같이 여닫을 수 있다
 */
export default function ListSheet({ open, onChange, peek, title, preview, scrollRef, children }) {
  const sheetRef = useRef(null);
  const drag = useRef(null);
  const dragged = useRef(false); // 끈 직후의 click으로 카드가 눌리지 않게

  const onPointerDown = (e) => {
    dragged.current = false;
    if (e.button !== 0 || (open && !e.target.closest('.sheet-head'))) return;
    const max = sheetRef.current.offsetHeight - peek;
    drag.current = { from: e.clientY, base: open ? 0 : max, max, y: 0, at: e.timeStamp, lastY: e.clientY, speed: 0 };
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
    d.speed = (e.clientY - d.lastY) / Math.max(1, e.timeStamp - d.at);
    d.lastY = e.clientY;
    d.at = e.timeStamp;
    d.y = Math.min(d.max, Math.max(0, d.base + dy));
    sheetRef.current.style.transform = `translateY(${d.y}px)`;
  };

  const finish = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !dragged.current) return;
    delete sheetRef.current.dataset.dragging;
    sheetRef.current.style.transform = '';
    if (e.type === 'pointercancel') return;
    onChange(Math.abs(d.speed) > FLICK ? d.speed < 0 : d.y < d.max / 2);
  };

  return (
    <section
      ref={sheetRef}
      className={`list-sheet ${open ? 'open' : ''}`}
      aria-label={tr('식당 목록')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onClickCapture={(e) => {
        if (!dragged.current) return;
        dragged.current = false;
        e.stopPropagation();
        e.preventDefault();
      }}
    >
      <h2 className="sheet-head">
        <button type="button" className="sheet-toggle" aria-expanded={open} aria-controls="sheet-list" onClick={() => onChange(!open)}>
          <span>{title}</span>
          <small><Icon name={open ? 'map' : 'list'} size={18} />{open ? tr('지도 보기') : tr('목록 보기')}</small>
        </button>
      </h2>
      <div className="sheet-scroll" ref={scrollRef}>
        {preview}
        {/* 접혀 있을 때 화면 밖의 카드로 초점이 가지 않게 한다 (React 18은 inert를 문자열로 받는다) */}
        <div id="sheet-list" inert={open ? undefined : ''}>{children}</div>
      </div>
    </section>
  );
}
