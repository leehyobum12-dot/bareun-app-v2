// src/domains/onboarding/api/onboarding.api.js

import { from, run } from '@/core/lib/api'
import { HEALTH_INPUT_ENABLED } from '@/core/config/env'
import { validateHealthProfile } from '../lib/healthProfile'
import { tr } from '@/core/i18n'

export const OnboardingApi = {
  /**
   * 약관 동의 저장
   *
   * [C-2 수정 사항]
   * - upsert → update 변경 (handle_new_user 트리거가 이미 INSERT 수행)
   * - user_type 제거 (기존 역할 유지, owner 강등 방지)
   * - email/nickname/provider 제거 (트리거가 이미 설정)
   * - profile 파라미터 제거 (불필요한 의존성)
   */
  async saveTermsAgreement(userId) {
    const { data, error } = await run(
      from('profiles')
        .update({
          terms_agreed: true,
          location_agreed: true,
          privacy_agreed: true,
          agreed_version: 'v1.2' /* 건강 필터 안내를 가입 동의에서 뺀 판 */,
          // 건강정보를 받지 않는 동안에는 여기서 가입이 끝난다
          ...(HEALTH_INPUT_ENABLED ? {} : { onboarding_completed: true }),
          agreed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId)
        .select('id')
        .maybeSingle(),
      tr('약관 동의 저장에 실패했습니다.')
    )

    // .maybeSingle() → 결과 없으면 { data: null, error: null }
    // 트리거가 프로필을 생성하지 못한 예외 상황 방어
    if (!data && !error) {
      throw new Error(tr('프로필이 존재하지 않습니다. 다시 로그인해 주세요.'))
    }
  },

  /**
   * 건강 정보 저장 + 온보딩 완료
   *
   * [기존 로직 유지]
   * - user_type을 건드리지 않으므로 C-2 영향 없음
   * - updated_at 추가 (원본에 누락)
   *
   * [마이페이지 수정 대응]
   * - 질환을 모두 해제하면 예전 질환·단계를 비움 (전에는 그대로 남았음)
   *   행이 없으면(처음부터 건너뛴 사용자) 아무것도 바뀌지 않음
   * - 선택에서 뺀 질환의 단계 값은 저장하지 않음
   */
  async saveHealthProfile(userId, { diseases, stages }) {
    // 저장 전에 허용목록·단계 필수 여부를 검증한다.
    // 검증 실패 시 아무것도 쓰지 않으므로 부분 반영이 생기지 않는다.
    const { diseases: selected, stages: keptStages } =
      validateHealthProfile({ diseases, stages })

    if (selected.length === 0) {
      await run(
        from('user_health')
          .update({ diseases: [], stages: {}, health_data_agreed: false }) // 모두 지우면 동의도 거둔 것으로 본다
          .eq('id', userId),
        tr('건강 정보 삭제에 실패했습니다.')
      )
    } else {
      const payload = {
        id: userId,
        diseases: selected,
        stages: keptStages,
        health_data_agreed: true,
      }

      await run(
        from('user_health').upsert([payload], { onConflict: 'id' }),
        tr('건강 정보 저장에 실패했습니다.')
      )
    }

    // 건강정보와 완료 표시는 서로 다른 테이블이라 프론트만으로는
    // 원자적으로 묶을 수 없다. 완료 표시가 실패하면 건강정보는 이미
    // 저장된 상태임을 알리고, 같은 저장을 재시도하면 멱등하게
    // 완료까지 이어지도록 한다. (RPC 신설은 SQL 작업 범위)
    try {
      await run(
        from('profiles')
          .update({
            onboarding_completed: true,
            // 건강 필터 안내는 건강 정보를 넣는 화면에서 함께 보여 주고 동의를 받는다
            disclaimer_agreed: selected.length > 0,
            updated_at: new Date().toISOString(),
          })
          .eq('id', userId),
        tr('온보딩 완료 처리에 실패했습니다.')
      )
    } catch (error) {
      console.error('[OnboardingApi] onboarding completion failed', error)
      throw new Error(
        tr('건강 정보는 저장됐지만 완료 처리에 실패했습니다. 다시 시도해 주세요.')
      )
    }
  },
}