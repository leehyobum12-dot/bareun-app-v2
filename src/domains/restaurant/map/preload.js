// domains/restaurant/map/preload.js — 지도 코드(StoreMap)를 받는 동안 지도에 필요한 파일을 함께 받아 둔다
// 순서대로 받으면 느린 휴대폰에서 지도가 1초쯤 늦게 뜬다
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { preloadTiles } from './tiles';
import './fonts.css';

export { workerUrl };

const FONT_WAIT_MS = 2500;

const fonts = Promise.all([
  document.fonts.load("400 16px 'Map Regular'", '가'),
  document.fonts.load("700 16px 'Map Bold'", '가'),
]).catch(() => {});

/** 지도가 이름을 그리기 전에 글꼴이 있어야 한다. 늦으면 기기 글꼴로 먼저 보여 준다 */
export const fontsReady = () => Promise.race([fonts, new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS))]);

// 여기서 실패해도 지도가 그릴 때 다시 받는다
preloadTiles().catch(() => {});
fetch(workerUrl).catch(() => {});
