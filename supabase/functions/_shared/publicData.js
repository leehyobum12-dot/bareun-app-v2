// 공공데이터포털 API를 부르는 함수들이 함께 쓰는 것

/** 포털은 같은 인증키를 두 모양으로 준다. Encoding 키를 그대로 보내면 두 번 바뀌어 거절되므로 되돌린다 */
export function plainKey(key) {
  const text = (key ?? '').trim()
  return /%[0-9a-f]{2}/i.test(text) ? decodeURIComponent(text) : text
}

/** 거절된 까닭. 인증 오류는 본문 모양이 달라 알려진 칸만 꺼내고, 없으면 앞부분만 남긴다 */
export function reasonOf(text) {
  const found = ['returnReasonCode', 'returnAuthMsg', 'errMsg', 'resultMsg']
    .map((name) => text.match(new RegExp(`${name}["'>\\s:]+([^"'<,}]+)`))?.[1]?.trim()).filter(Boolean)
  return (found.join(' ') || text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 200)
}
