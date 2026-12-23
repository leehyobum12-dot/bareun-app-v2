/** 거리를 읽기 쉽게: 850m, 1.2km */
export const formatDistance = (m) => (m < 1000 ? `${Math.round(m)}m` : `${(m / 1000).toFixed(1)}km`);
