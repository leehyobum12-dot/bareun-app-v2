// domains/route/hooks/usePlaces.js — 출발할 곳을 이름으로 찾기. 고르는 화면을 열 때 자료를 받고 닫으면 잊는다
import { useEffect, useRef, useState } from 'react';
import { PLACES } from '../lib/areas';

const FOLDER = `/assets/find/${PLACES}`;

/** near: 가게 자리 [경도, 위도]. 이름이 같으면 가까운 곳부터 보인다 */
export function usePlaces(text, near) {
  const [found, setFound] = useState(null); // { text, list } 또는 { failed }
  const [tries, setTries] = useState(0);
  const worker = useRef(null);
  const query = text.trim();
  useEffect(() => {
    const mine = new Worker(new URL('../lib/places.worker.js', import.meta.url), { type: 'module' });
    worker.current = mine;
    mine.onmessage = ({ data }) => setFound(data);
    mine.onerror = () => setFound({ failed: true });
    mine.postMessage({ folder: FOLDER });
    return () => { mine.terminate(); setFound(null); };
  }, [tries]);
  useEffect(() => {
    if (query) worker.current.postMessage({ text: query, near });
  }, [query, near, tries]);
  return {
    list: query && found?.list ? found.list : null, // 새 답이 올 때까지 앞의 답을 그대로 둔다
    loading: Boolean(query) && !found?.failed && found?.text !== query,
    failed: Boolean(found?.failed), retry: () => setTries((n) => n + 1),
  };
}
