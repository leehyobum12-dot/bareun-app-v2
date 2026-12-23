// cloudflare/rules.js — vercel.json의 보안 헤더와 봇 차단을 Cloudflare에서도 그대로 쓴다
// 두 곳의 규칙이 어긋나지 않게 vercel.json만 고친다.
import config from '../vercel.json' with { type: 'json' }

const whole = (pattern) => new RegExp(`^${pattern}$`)

const headerRules = config.headers.map(({ source, headers }) => ({ path: whole(source), headers }))
const botRules = config.routes.map(({ src, has: [agent] }) => ({ path: whole(src), agent: whole(agent.value) }))

/** Vercel은 저절로 붙여 주지만 Cloudflare는 직접 붙여야 한다 */
const HTTPS_ONLY = { key: 'Strict-Transport-Security', value: 'max-age=63072000' }

export const headersFor = (path) => [
  HTTPS_ONLY,
  ...headerRules.filter((rule) => rule.path.test(path)).flatMap((rule) => rule.headers),
]

export const isBlockedBot = (path, agent) =>
  botRules.some((rule) => rule.path.test(path) && rule.agent.test(agent))

/** Worker를 거치지 않고 바로 나가는 파일(assets)에 붙일 헤더. 빌드할 때 dist/_headers가 된다 */
export const assetHeadersFile = () =>
  ['/assets/*', ...headersFor('/assets/file').map(({ key, value }) => `  ${key}: ${value}`), ''].join('\n')
