// 실행: node --test src/domains/onboarding/lib/healthProfile.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ALLOWED_DISEASES, allowedStagesFor } from './healthProfile.js'
import { DISEASES_WITH_STAGES } from '../constants.js'

// 어긋나면 화면에서 고른 값을 DB가 받지 않아 저장이 실패한다
test('화면에서 고를 수 있는 질환과 단계를 DB도 받는다', () => {
  const sql = readFileSync(new URL('../../../../supabase/sql/abuse_limits.sql', import.meta.url), 'utf8')
  const quoted = (text) => [...text.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()
  assert.deepEqual(quoted(sql.match(/diseases <@ array\[(.+?)\]/)[1]), [...ALLOWED_DISEASES].sort())
  assert.deepEqual(quoted(sql.match(/stages - array\[(.+?)\]/)[1]), [...DISEASES_WITH_STAGES].sort())
  for (const disease of DISEASES_WITH_STAGES) {
    const [, stages] = sql.match(new RegExp(`stages ->> '${disease}', 'unknown'\\) in \\((.+?)\\)`))
    assert.deepEqual(quoted(stages), allowedStagesFor(disease).sort())
  }
})
