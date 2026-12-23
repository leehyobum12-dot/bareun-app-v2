/** 저장할 것의 번호. 저장이 끊겨 다시 눌러도 같은 번호라 두 번 쌓이지 않는다 */
export const newId = () => crypto.randomUUID?.()
  ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16))
