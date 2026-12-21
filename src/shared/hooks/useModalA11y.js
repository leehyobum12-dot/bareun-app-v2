// shared/hooks/useModalA11y.js
import { useEffect, useRef } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const getFocusable = (container) =>
  Array.from(container.querySelectorAll(FOCUSABLE)).filter(
    (el) => el.getClientRects().length > 0,
  );

/*
 * 모달 접근성 공통 처리 (LegalModal 패턴을 훅으로 정리)
 * - 열릴 때 initialFocusRef(없으면 창 안 첫 요소)로 포커스 이동
 * - Esc 키로 닫기
 * - Tab / Shift+Tab 이 창 밖으로 나가지 않게 가두기
 * - 닫힐 때 창을 열기 전 포커스가 있던 요소로 되돌리기
 *
 * visible: 창이 실제로 보이는지 여부. 슬라이드업처럼 처음엔 visibility:hidden 이라
 *          포커스를 줄 수 없는 경우, 보이게 된 뒤에 첫 포커스를 옮긴다.
 */
export function useModalA11y(containerRef, onClose, { initialFocusRef, visible = true } = {}) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 열기 전 포커스 위치를 기억했다가 닫힐 때 복원
  useEffect(() => {
    const previouslyFocused = document.activeElement;
    return () => {
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus?.();
      }
    };
  }, []);

  // 보이게 되면 첫 포커스 이동
  useEffect(() => {
    if (!visible) return;
    const container = containerRef.current;
    if (!container || container.contains(document.activeElement)) return;
    (initialFocusRef?.current || getFocusable(container)[0] || container).focus();
  }, [visible, containerRef, initialFocusRef]);

  // Esc 닫기 + Tab 가두기
  useEffect(() => {
    const container = containerRef.current;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !container) return;

      const items = getFocusable(container);
      if (items.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !container.contains(active);

      if (e.shiftKey && (active === first || active === container || outside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || outside)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [containerRef]);
}
