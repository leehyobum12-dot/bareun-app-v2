// 반려 사유 초안. 실행: node --test src/domains/admin/lib/rejectDrafts.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rejectDraft } from './rejectDrafts.js'

test('국세청이 맞지 않다고 하면 다시 신청하는 방법을 적는다', () => {
  assert.match(rejectDraft('mismatch'), /사업자등록증에 적힌 그대로/)
  assert.match(rejectDraft('suspended'), /휴업/)
  assert.match(rejectDraft('closed'), /폐업/)
})

test('맞거나 아직 조회하지 않았으면 비워 둔다', () => {
  assert.equal(rejectDraft('match'), '')
  assert.equal(rejectDraft(null), '')
  assert.equal(rejectDraft(undefined), '')
})
