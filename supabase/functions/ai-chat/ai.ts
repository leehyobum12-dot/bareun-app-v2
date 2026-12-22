// AI 서비스를 부르는 유일한 파일. 다른 서비스로 바꿀 때는 여기만 고친다.
// Cloudflare Workers AI: 무료 요금제는 하루 10,000뉴런이고, 넘으면 요금 대신 오류가 온다.
// 질문은 학습에 쓰지 않고 처리 뒤 보관하지 않는다 (AI Gateway 기록 기능은 쓰지 않을 것).
// https://developers.cloudflare.com/workers-ai/platform/data-usage/
import { ANSWER_SCHEMA } from './logic.js'

const MODEL = '@cf/google/gemma-4-26b-a4b-it'
const TIMEOUT_MS = 10_000 // 보통 2~4초에 답한다. 가끔 응답이 없을 때가 있어 한 번 더 묻는다
const FREE_LIMIT_CODES = [3036, 4006] // 오늘 무료 분량을 다 씀 (문서의 코드는 3036, REST에서는 4006으로 오기도 한다)

export class FreeLimitError extends Error {}

type Message = { role: string; content: string }

export async function askAi(system: string, messages: Message[]): Promise<unknown> {
  const account = Deno.env.get('CLOUDFLARE_ACCOUNT_ID')
  const token = Deno.env.get('CLOUDFLARE_API_TOKEN')
  if (!account || !token) throw new Error('CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN이 없습니다')

  const request = async () => {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${MODEL}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'system', content: system }, ...messages],
        response_format: { type: 'json_schema', json_schema: ANSWER_SCHEMA },
        chat_template_kwargs: { enable_thinking: false },
        max_completion_tokens: 700,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const data = await res.json().catch((error) => {
      if (error?.name === 'TimeoutError') throw error
      return null
    })
    return { res, data }
  }
  const { res, data } = await request().catch((error) => {
    if (error?.name !== 'TimeoutError') throw error
    return request()
  })
  if (!res.ok || !data?.success) {
    const codes: number[] = (data?.errors ?? []).map((e: { code: number }) => e.code)
    if (codes.some((c) => FREE_LIMIT_CODES.includes(c))) throw new FreeLimitError()
    throw new Error(`Workers AI ${res.status} ${codes.join(',')}`)
  }
  // 모델에 따라 response 또는 choices로 온다
  return data.result?.response ?? data.result?.choices?.[0]?.message?.content
}
