export const won = (n) => `${n.toLocaleString('ko-KR')}원`
export const day = (d) => new Date(d).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })
