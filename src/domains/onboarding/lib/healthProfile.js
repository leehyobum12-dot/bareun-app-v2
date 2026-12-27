// src/domains/onboarding/lib/healthProfile.js
//
// 건강정보 저장 전 검증.
// 화면에서 고를 수 있는 값만 저장되도록 질환·단계 허용목록을 강제한다.
// 같은 목록이 DB(supabase/sql/abuse_limits.sql)에도 있다. 검증 실패 시
// 저장 자체를 시작하지 않아 부분 반영이 생기지 않는다.

import { DISEASE_CATEGORIES, STAGE_QUESTIONS } from '../constants.js'
import { tr } from '../../../core/i18n/index.js'

export const ALLOWED_DISEASES = DISEASE_CATEGORIES.flatMap((c) => c.diseases)

// 단계 질문 화면의 "잘 모르겠어요"도 유효한 선택으로 취급한다.
export const UNKNOWN_STAGE = 'unknown'

export function allowedStagesFor(disease) {
  const question = STAGE_QUESTIONS[disease]
  if (!question) return []
  return [...question.options.map((o) => o.id), UNKNOWN_STAGE]
}

/**
 * 질환·단계 입력을 검증하고 저장 가능한 형태로 정리한다.
 * - 허용목록 밖 질환/단계가 있으면 Error를 던진다.
 * - 단계 질문이 있는 질환은 단계 선택이 필수다.
 * - 단계 질문이 없는 질환에 붙은 단계 값은 버린다.
 * - 질환이 비어 있으면 모두 해제 저장으로 취급한다 (기존 동작 유지).
 */
export function validateHealthProfile({ diseases, stages } = {}) {
  const selected = [...new Set(Array.isArray(diseases) ? diseases : [])]

  const invalidDiseases = selected.filter((d) => !ALLOWED_DISEASES.includes(d))
  if (invalidDiseases.length > 0) {
    throw new Error(tr('선택할 수 없는 질환이 포함되어 있습니다: {invalidDiseases}', { invalidDiseases: invalidDiseases.join(', ') }))
  }

  const inputStages = stages && typeof stages === 'object' ? stages : {}
  const keptStages = {}

  for (const disease of selected) {
    const allowed = allowedStagesFor(disease)
    if (allowed.length === 0) continue

    const stage = inputStages[disease]
    if (!stage) {
      throw new Error(tr('{disease} 단계를 선택해 주세요.', { disease: tr(disease) }))
    }
    if (!allowed.includes(stage)) {
      throw new Error(tr('선택할 수 없는 {disease} 단계입니다: {stage}', { disease: tr(disease), stage }))
    }
    keptStages[disease] = stage
  }

  return { diseases: selected, stages: keptStages }
}
