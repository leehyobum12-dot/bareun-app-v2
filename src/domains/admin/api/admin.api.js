// src/domains/admin/api/admin.api.js

import { from, rpc, run } from '@/core/lib/api'
import { supabase } from '@/core/lib/supabase'
import { CERT_KEY_TO_NAME } from '@/shared/constants/cert'

const NTS_ERRORS = {
  not_ready: '국세청 조회를 쓸 수 없습니다. 공공데이터포털에서 활용신청과 인증키를 확인해 주세요.',
  nts_failed: '국세청이 답하지 않습니다. 잠시 후 다시 시도해 주세요.',
  nothing_to_check: '대표자 이름과 개업일이 없는 신청입니다. 반려하고 다시 신청해 달라고 해 주세요.',
  changed: '그사이 신청 내용이 바뀌었습니다. 새로고침하고 다시 확인해 주세요.',
  forbidden: '관리자 확인이 끝났습니다. 인증 번호를 다시 넣어 주세요.',
}

export const AdminApi = {
  async getPendingVerifications() {
    const { data } = await run(
      from('owner_verifications')
        .select('*, restaurants ( store_name, road_name, biz_type, phone, certs, lat, lng, is_verified )')
        .eq('status', 'pending')
        .order('updated_at', { ascending: true }),
      '심사 대기 목록을 불러오지 못했습니다.'
    )
    // 이미 공개된 가게는 사장님이 새로 적은 값(전화번호 등)이 신청서에만 있다. 승인하면 반영될 값으로 보여 준다
    return (data ?? []).map((v) => ({ ...v, restaurants: v.restaurants && { ...v.restaurants, ...v.requested_info } }))
  },

  async getSignedUrl(path) {
    if (!path) throw new Error('제출된 서류가 없습니다. (사장님이 서류를 다시 제출해야 합니다)')
    const { data } = await run(
      supabase.storage.from('business_docs').createSignedUrl(path, 300),
      '서명된 URL을 생성하지 못했습니다.'
    )
    return data.signedUrl
  },

  /**
   * [v3.2 추가] 여러 인증 서류의 Signed URL 일괄 생성
   */
  async getSignedUrlsForCerts(certPaths) {
    if (!certPaths || typeof certPaths !== 'object') return {}

    const result = {}
    
    for (const [dbKey, path] of Object.entries(certPaths)) {
      if (path && typeof path === 'string') {
        try {
          const signedUrl = await this.getSignedUrl(path)
          // DB 키를 한글 이름으로 변환하여 반환
          const displayName = CERT_KEY_TO_NAME[dbKey] || dbKey
          result[displayName] = signedUrl
        } catch (error) {
          console.warn(`[AdminApi] ${dbKey} Signed URL 생성 실패:`, error)
        }
      }
    }

    return result
  },

  /** 국세청 · 전화 · 인증 명단 확인의 상태. missing이 비어야 승인된다 */
  async getReviewChecks(id) {
    return rpc('admin_review_checks', { p_verification_id: id }, '확인 상태를 불러오지 못했습니다.')
  },

  /** 국세청에 사업자 정보를 묻고 답을 신청에 남긴다 */
  async checkBusiness(id) {
    const { error } = await supabase.functions.invoke('check-business', { body: { id } })
    if (!error) return
    const body = await error.context?.json?.().catch(() => null)
    throw new Error(NTS_ERRORS[body?.error] ?? NTS_ERRORS.nts_failed)
  },

  /** 관리자가 직접 확인한 것을 남긴다. kind: phone, cert */
  async confirmReview(item, { kind, from, phone }) {
    return rpc('admin_confirm_review', {
      p_verification_id: item.id, p_seen_at: item.updated_at, p_kind: kind, p_from: from, p_phone: phone,
    }, '확인한 것을 저장하지 못했습니다.')
  },

  async approve(item) {
    return rpc(
      'approve_restaurant',
      { p_verification_id: item.id, p_seen_at: item.updated_at }, // 내가 본 뒤로 바뀐 신청은 DB가 승인을 막는다
      '승인 처리에 실패했습니다.'
    )
  },

  /**
   * 심사가 끝난 신청의 서류 사진을 지운다. 처리방침대로 서류는 심사에만 쓴다.
   * 앞서 지우지 못한 것도 함께 지우므로 심사 화면을 열 때와 처리한 뒤에 부른다.
   */
  async cleanReviewedDocs() {
    const { data } = await run(
      from('owner_verifications').select('id, biz_reg_url, cert_paths').neq('status', 'pending').not('biz_reg_url', 'is', null),
      '지울 서류를 확인하지 못했습니다.'
    )
    for (const v of data ?? []) {
      const paths = [v.biz_reg_url, ...Object.values(v.cert_paths ?? {})].filter(Boolean)
      await run(supabase.storage.from('business_docs').remove(paths), '심사가 끝난 서류 사진을 지우지 못했습니다.')
      await rpc('clear_review_docs', { p_verification_id: v.id }, '심사가 끝난 서류 사진을 지우지 못했습니다.')
    }
  },

  /** 전체 성과, 가입·재방문, AI 채팅, 서류 심사, 식당 정보. days: 1, 7, 30, 90 */
  async getInsights(days) {
    return rpc('admin_insights', { p_days: days }, '통계를 불러오지 못했습니다.')
  },

  /** 모니터링: 상태 점검, 앱 오류, 속도, 사용량 */
  async getStatus() {
    return rpc('monitor_report', {}, '모니터링 정보를 불러오지 못했습니다.')
  },

  /** 식당 자료, 자동 작업, 손님 움직임이 평소와 다른지 (supabase/sql/data_watch.sql) */
  async getWatch() {
    return rpc('admin_watch', {}, '매일 살펴보기를 불러오지 못했습니다.')
  },

  /** 내 기기와 슬랙으로 시험 알림을 보낸다. sent는 받은 기기 수, slack은 ok, failed, off(연결 안 함) */
  async sendTestPush(userId) {
    const { data } = await run(
      supabase.functions.invoke('send-push', {
        body: { userIds: [userId], title: '시험 알림', body: '문제가 생기면 이렇게 알려드려요.', deeplink: '/admin/status', test: true },
      }),
      '시험 알림을 보내지 못했습니다.'
    )
    const { sent = 0, slack = 'off' } = (typeof data === 'string' ? JSON.parse(data) : data) ?? {}
    return { sent, slack }
  },

  /* ── 식당 관리와 작업 기록 ── */
  async findStores({ query, filter, page }) {
    return rpc('admin_stores', { p_query: query, p_filter: filter, p_page: page }, '식당 목록을 불러오지 못했습니다.')
  },
  async getStore(id) {
    return rpc('admin_store', { p_id: id }, '식당을 불러오지 못했습니다.')
  },
  async getStoreNews(id) {
    return rpc('admin_store_news', { p_store: id }, '사장님 소식을 불러오지 못했습니다.')
  },
  async hideNews(id, hidden) {
    return rpc('admin_hide_news', { p_id: id, p_hidden: hidden }, '바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.')
  },
  /** before: 화면에서 본 값. 그사이 다른 사람이 바꿨으면 DB가 저장을 막는다 */
  async editStore(id, before, after, note) {
    return rpc('admin_edit_store', { p_id: id, p_before: before, p_after: after, p_note: note }, '식당 정보를 저장하지 못했습니다.')
  },
  async showStore(id, show, note) {
    return rpc('admin_show_store', { p_id: id, p_show: show, p_note: note }, '처리하지 못했습니다.')
  },
  async getLogs({ store = null, before = null }) {
    return rpc('admin_logs', { p_store: store, p_before: before }, '작업 기록을 불러오지 못했습니다.')
  },
  async undo(logId) {
    return rpc('admin_undo', { p_log_id: logId }, '되돌리지 못했습니다.')
  },

  /* ── 신고와 문의 ── */
  async getFeedback({ open, before = null }) {
    return rpc('admin_feedback', { p_open: open, p_before: before }, '신고와 문의를 불러오지 못했습니다.')
  },
  async closeFeedback(id, status, reply) {
    return rpc('admin_close_feedback', { p_id: id, p_status: status, p_reply: reply }, '처리하지 못했습니다.')
  },
  /** now: 화면에서 본 지금 번호, phone: 앞으로 보여 줄 번호 (null이면 비워 둔다) */
  async settlePhone(id, now, phone, reply) {
    return rpc('admin_settle_phone', { p_id: id, p_now: now, p_phone: phone, p_reply: reply }, '처리하지 못했습니다.')
  },
  /** '문을 닫았어요' 신고의 근거: 인허가 대조 결과와 국세청 기록 (supabase/sql/admin_auto_checks.sql) */
  async getClosedEvidence(id) {
    return rpc('admin_closed_evidence', { p_id: id }, '폐업 근거를 불러오지 못했습니다.')
  },

  /* ── 손님 추천 식당 ── */
  async getLocal(view) {
    return rpc('admin_local', { p_view: view }, '추천 식당을 불러오지 못했습니다.')
  },
  async decideLocal(id, show, menu, checked) {
    return rpc('admin_decide_local', { p_id: id, p_show: show, p_menu: menu, p_checked: checked }, '처리하지 못했습니다.')
  },
  async hideLocalLine(id, hidden) {
    return rpc('admin_hide_local_line', { p_id: id, p_hidden: hidden }, '처리하지 못했습니다.')
  },
  async loadLicenses(rows, asOf) {
    return rpc('admin_load_licenses', { p_rows: rows, p_as_of: asOf }, '자료를 올리지 못했습니다. 같은 파일로 다시 올려 주세요.')
  },
  /** 새 자료에 없는 곳을 지우고 그 수를 돌려준다 */
  async finishLicenses(asOf, total) {
    return rpc('admin_finish_licenses', { p_as_of: asOf, p_total: total }, '자료를 정리하지 못했습니다. 같은 파일로 다시 올려 주세요.')
  },

  /* ── 공지와 기능 ── */
  async getNotices() {
    return rpc('admin_notices', {}, '공지와 기능을 불러오지 못했습니다.')
  },
  async addNotice({ body, tone, startsAt, endsAt }) {
    return rpc('admin_add_notice', { p_body: body, p_tone: tone, p_starts_at: startsAt, p_ends_at: endsAt }, '공지를 올리지 못했습니다.')
  },
  async endNotice(id) {
    return rpc('admin_end_notice', { p_id: id }, '공지를 내리지 못했습니다.')
  },
  async setSwitch(name, enabled, message) {
    return rpc('admin_set_switch', { p_name: name, p_enabled: enabled, p_message: message }, '바꾸지 못했습니다.')
  },

  /* ── 할 일 ── */
  async getTodo() {
    return rpc('admin_todo', {}, '할 일을 불러오지 못했습니다.')
  },
  async doneChore(name) {
    return rpc('admin_done_chore', { p_name: name }, '기록하지 못했습니다.')
  },

  /** 이용 분석. days: 1, 7, 30, 90 */
  async getUsage(days) {
    return rpc('usage_report', { p_days: days }, '이용 분석을 불러오지 못했습니다.')
  },

  /**
   * [v3.2 수정] 반려 처리 (사유 지원)
   * @param {Object} item - 심사 항목
   * @param {string} reason - 반려 사유
   */
  async reject(item, reason) {
    return rpc(
      'reject_restaurant',
      { p_verification_id: item.id, p_reason: reason },
      '반려 처리에 실패했습니다.'
    )
  },
}

export const reviewChecksQuery = (item) => ({
  queryKey: ['admin', 'review-checks', item.id, item.updated_at],
  queryFn: () => AdminApi.getReviewChecks(item.id),
  staleTime: 0,
})

/** 대기 중인 심사. 심사 화면과 메뉴의 숫자가 같은 목록을 쓴다 */
export const pendingQuery = {
  queryKey: ['admin', 'pending-verifications'],
  queryFn: AdminApi.getPendingVerifications,
  staleTime: 0, // 새로 접수된 심사가 바로 보이도록 들어올 때마다 조회
}

/** 모니터링 화면과 메뉴의 표시가 함께 쓴다. 점검은 5분마다 하므로 열어 두면 1분마다 다시 읽는다 */
export const statusQuery = {
  queryKey: ['admin', 'status'],
  queryFn: AdminApi.getStatus,
  staleTime: 30_000,
  refetchInterval: 60_000,
}

/** 하루 단위로 바뀌는 값이라 자주 읽지 않는다 */
export const watchQuery = { queryKey: ['admin', 'watch'], queryFn: AdminApi.getWatch, staleTime: 5 * 60_000 }

/** 여러 통계 화면이 같은 결과를 나눠 쓴다. 새 기간을 받는 동안 이전 숫자가 보이므로 어느 기간인지 함께 담는다 */
export const insightsQuery = (days) => ({
  queryKey: ['admin', 'insights', days],
  queryFn: async () => ({ days, data: await AdminApi.getInsights(days) }),
  staleTime: 60_000,
})

/** 할 일 화면과 메뉴의 숫자가 함께 쓴다 */
export const todoQuery = {
  queryKey: ['admin', 'todo'],
  queryFn: AdminApi.getTodo,
  staleTime: 30_000,
}
