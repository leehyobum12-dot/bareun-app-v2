// 관리자 2단계 인증. 번호를 넣었는지는 화면이 아니라 DB의 is_admin()이 판단한다 (supabase/sql/admin_two_step.sql)
import { rpc, run } from '@/core/lib/api'
import { supabase } from '@/core/lib/supabase'

const MESSAGES = {
  mfa_verification_failed: '번호가 맞지 않아요. 인증 앱에 지금 보이는 번호를 넣어 주세요.',
  mfa_challenge_expired: '시간이 지났어요. 지금 보이는 번호를 다시 넣어 주세요.',
  mfa_factor_name_conflict: '같은 이름의 기기가 있어요. 다른 이름을 적어 주세요.',
  over_request_rate_limit: '여러 번 틀렸어요. 1분 뒤에 다시 시도해 주세요.',
}

const ask = async (request, fallback) => {
  const { data, error } = await request
  if (error && MESSAGES[error.code]) throw new Error(MESSAGES[error.code])
  if (error) return run({ error }, fallback)
  return data
}

export const TwoStepApi = {
  /** 관리자 기능을 쓸 수 있으면 true. 쓰는 동안 부르면 잠기지 않는다 */
  ping: () => rpc('admin_ping', {}, '관리자 확인에 실패했습니다.'),

  /** 등록을 마친 기기 */
  async devices() {
    return (await TwoStepApi.registrations()).done
  },

  /** 마친 등록과, QR만 찍고 번호를 넣지 않아 쓸 수 없는 등록 */
  async registrations() {
    const { all } = await ask(supabase.auth.mfa.listFactors(), '등록한 기기를 불러오지 못했습니다.')
    const totp = all.filter((f) => f.factor_type === 'totp')
    return { done: totp.filter((f) => f.status === 'verified'), unfinished: totp.filter((f) => f.status !== 'verified') }
  },

  /** 새 기기 등록을 시작한다. 이름은 인증 앱의 목록에도 나온다. 하다가 만 등록은 지우고 새로 만든다 */
  async enroll(name) {
    const { all } = await ask(supabase.auth.mfa.listFactors(), '등록한 기기를 불러오지 못했습니다.')
    await Promise.all(all.filter((f) => f.status !== 'verified').map((f) => supabase.auth.mfa.unenroll({ factorId: f.id })))
    const { id, totp } = await ask(
      supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: name, issuer: `바른인증식당 관리자 (${name})` }),
      '등록을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.'
    )
    // 그림 안의 #이 주소로 읽히지 않게 바꾼다
    const svg = totp.qr_code.replace('data:image/svg+xml;utf-8,', '')
    return { id, secret: totp.secret, uri: totp.uri, qr: `data:image/svg+xml;utf-8,${encodeURIComponent(svg)}` }
  },

  verify: (factorId, code) =>
    ask(supabase.auth.mfa.challengeAndVerify({ factorId, code }), '번호를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'),

  remove: (factorId) => ask(supabase.auth.mfa.unenroll({ factorId }), '기기를 지우지 못했습니다.'),
}
