// supabase/functions/_shared/slack.ts — 관리자 알림을 슬랙 채널로도 보낸다
//
// 비밀 값 SLACK_WEBHOOK_URL이 있을 때만 보낸다. 아침 요약은 SLACK_DAILY_WEBHOOK_URL이 있으면 그 채널로, 없으면 같은 채널로 보낸다.
// 주소를 아는 사람은 누구나 그 채널에 글을 쓸 수 있으므로 로그에 남기지 않는다.
// 바깥 서비스로 나가는 글이므로 회원 정보, 신고나 문의 내용은 넣지 않는다.

export type SlackResult = 'ok' | 'failed' | 'off'

/** ring: 휴대폰을 울린다. daily: 아침 요약 채널로 보낸다. 실패해도 던지지 않는다. 슬랙이 멈춰도 다른 알림은 가야 한다 */
export async function sendSlack(text: string, { ring = false, daily = false } = {}): Promise<SlackResult> {
  const hook = ((daily && Deno.env.get('SLACK_DAILY_WEBHOOK_URL')?.trim()) || Deno.env.get('SLACK_WEBHOOK_URL')?.trim())
  if (!hook) return 'off'
  if (!hook.startsWith('https://hooks.slack.com/services/')) {
    console.error(`[slack] ${daily ? '아침 요약' : '알림'}의 주소가 슬랙 웹훅 주소가 아닙니다`)
    return 'failed'
  }
  try {
    const res = await fetch(hook, {
      method: 'POST',
      // 슬랙 앱은 기본 설정에서 이름을 부른 글만 휴대폰으로 알리므로 울릴 글에만 <!channel>을 붙인다
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: ring ? `<!channel> ${text}` : text, unfurl_links: false }),
      signal: AbortSignal.timeout(10_000),
    })
    const reason = await res.text() // 거절하면 no_service처럼 짧은 까닭이 온다
    if (!res.ok) console.error('[slack]', res.status, reason.slice(0, 60))
    return res.ok ? 'ok' : 'failed'
  } catch (error) {
    console.error('[slack]', error instanceof Error ? error.name : 'error')
    return 'failed'
  }
}
