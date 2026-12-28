// src/domains/admin/api/admin.api.js

import { rpc, run } from '@/core/lib/api'
import { supabase } from '@/core/lib/supabase'
import { ON_CLOUDFLARE } from '@/core/config/env'
import { findRisks } from '../lib/risks'

const NTS_ERRORS = {
  not_ready: '국세청 조회를 쓸 수 없습니다. 공공데이터포털에서 활용신청과 인증키를 확인해 주세요.',
  nts_failed: '국세청이 답하지 않습니다. 잠시 후 다시 시도해 주세요.',
  nothing_to_check: '대표자 이름과 개업일이 없는 신청입니다. 반려하고 다시 신청해 달라고 해 주세요.',
  changed: '그사이 신청 내용이 바뀌었습니다. 새로고침하고 다시 확인해 주세요.',
  forbidden: '관리자 확인이 끝났습니다. 인증 번호를 다시 넣어 주세요.',
}

export const AdminApi = {
  async getPendingVerifications() {
    // 관리자는 이 표를 바로 읽지 못한다. 누가 봤는지 기록하는 함수로만 읽는다
    const data = await rpc('admin_reviews', {}, '심사 대기 목록을 불러오지 못했습니다.')
    // 이미 공개된 가게는 사장님이 새로 적은 값(전화번호 등)이 신청서에만 있다. 승인하면 반영될 값으로 보여 준다
    return (data ?? []).map((v) => ({ ...v, restaurants: v.restaurants && { ...v.restaurants, ...v.requested_info } }))
  },

  /** 연다고 먼저 기록해야 저장소가 열린다 (supabase/sql/access_log.sql) */
  async getSignedUrl(id, path) {
    if (!path) throw new Error('제출된 서류가 없습니다. (사장님이 서류를 다시 제출해야 합니다)')
    await rpc('admin_open_doc', { p_verification_id: id, p_path: path }, '서류를 열지 못했습니다.')
    const { data } = await run(
      supabase.storage.from('business_docs').createSignedUrl(path, 300),
      '서명된 URL을 생성하지 못했습니다.'
    )
    return data.signedUrl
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
    const done = await rpc('admin_docs_to_clear', {}, '지울 서류를 확인하지 못했습니다.')
    for (const v of done ?? []) {
      await run(supabase.storage.from('business_docs').remove(v.paths), '심사가 끝난 서류 사진을 지우지 못했습니다.')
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

  /** 곧 막힐 수 있는 것의 지금 숫자 (supabase/sql/risk_forecast.sql) */
  async getRisks() {
    return rpc('admin_risks', {}, '문제 예측에 쓸 숫자를 불러오지 못했습니다.')
  },

  /** 사장님이나 손님 한 사람에게 알린다. 하던 일은 이미 끝났으므로 실패해도 던지지 않고 false를 준다 */
  async notify(userId, { title, body, deeplink }) {
    const { error } = await supabase.functions.invoke('send-push', { body: { userIds: [userId], title, body, deeplink } })
      .catch((e) => ({ error: e }))
    if (error) console.warn('[AdminApi] 알림 보내기 실패:', error)
    return !error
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
  /** 손님이 알려 준 영업시간과 쉬는 날 최근 30개 (supabase/sql/hour_tips.sql) */
  async getHourTips(id = null) {
    return rpc('admin_hour_tips', { p_store: id }, '손님이 알려 준 영업시간을 불러오지 못했습니다.')
  },
  async hideHourTip(id, hidden) {
    return rpc('admin_hide_hour_tip', { p_id: id, p_hidden: hidden }, '바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.')
  },

  /** 손님이 알려 준 메뉴와 가격 최근 30개. 식당 번호가 없으면 모든 식당 (supabase/sql/menu_tips.sql) */
  async getMenuTips(id = null) {
    return rpc('admin_menu_tips', { p_store: id }, '손님이 알려 준 메뉴를 불러오지 못했습니다.')
  },
  async hideMenuTip(id, hidden) {
    return rpc('admin_hide_menu_tip', { p_id: id, p_hidden: hidden }, '바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.')
  },
  async getStoreNews(id) {
    return rpc('admin_store_news', { p_store: id }, '사장님 소식을 불러오지 못했습니다.')
  },
  async hideNews(id, hidden) {
    return rpc('admin_hide_news', { p_id: id, p_hidden: hidden }, '바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.')
  },
  async getStoreEvents(id) {
    return rpc('admin_store_events', { p_store: id }, '사장님 행사를 불러오지 못했습니다.')
  },
  async hideEvent(id, hidden) {
    return rpc('admin_hide_event', { p_id: id, p_hidden: hidden }, '바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.')
  },
  /* 가게 물건 거래 (supabase/sql/owner_market.sql) */
  async getMarket() {
    return rpc('admin_market', {}, '가게 물건 거래를 불러오지 못했습니다.')
  },
  async openMarket(open) {
    return rpc('admin_open_market', { p_open: open }, '바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.')
  },
  async actMarket(post, action, reason) {
    return rpc('admin_act_market', { p_post: post, p_action: action, p_reason: reason }, '처리하지 못했습니다.')
  },
  /** days: 0이면 풀고, null이면 풀 때까지 */
  async banMarket(post, days, reason) {
    return rpc('admin_ban_market', { p_post: post, p_days: days, p_reason: reason }, '처리하지 못했습니다.')
  },
  /* 친구와 채팅 (supabase/sql/friends.sql). 대화를 읽는 기능은 없고, 회원이 신고하며 고른 메시지만 온다 */
  async getFriends() {
    return rpc('admin_friends', {}, '친구와 채팅을 불러오지 못했습니다.')
  },
  async openFriends(open, chat) {
    return rpc('admin_open_friends', { p_open: open, p_chat: chat }, '바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.')
  },
  /** ban: none, 7, 30, long(풀 때까지) */
  async closeFriendReport(id, ban, reason) {
    return rpc('admin_close_friend_report', { p_id: id, p_ban: ban, p_reason: reason }, '처리하지 못했습니다.')
  },
  async unbanFriend(user) {
    return rpc('admin_unban_friend', { p_user: user }, '처리하지 못했습니다.')
  },

  /* 사장님 이야기 (supabase/sql/owner_talk.sql) */
  async getTalk() {
    return rpc('admin_talk', {}, '사장님 이야기를 불러오지 못했습니다.')
  },
  async openTalk(open) {
    return rpc('admin_open_talk', { p_open: open }, '바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.')
  },
  /** 켜면 모든 글과 댓글이 운영자가 확인한 뒤에 보인다 */
  async checkTalk(on) {
    return rpc('admin_check_talk', { p_on: on }, '바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.')
  },
  async saveTalk(id, { topic, title, body }) {
    return rpc('admin_save_talk', { p_id: id, p_topic: topic, p_title: title.trim(), p_body: body.trim() }, '저장하지 못했습니다.')
  },
  async actTalk(post, action, reason) {
    return rpc('admin_act_talk', { p_post: post, p_action: action, p_reason: reason }, '처리하지 못했습니다.')
  },
  /** target: 글이나 신고의 번호. days: 0이면 풀고, null이면 풀 때까지 */
  async banTalk(target, days, reason) {
    return rpc('admin_ban_talk', { p_target: target, p_days: days, p_reason: reason }, '처리하지 못했습니다.')
  },
  /** before: 화면에서 본 값. 그사이 다른 사람이 바꿨으면 DB가 저장을 막는다 */
  async editStore(id, before, after, note) {
    return rpc('admin_edit_store', { p_id: id, p_before: before, p_after: after, p_note: note }, '식당 정보를 저장하지 못했습니다.')
  },
  async showStore(id, show, note) {
    return rpc('admin_show_store', { p_id: id, p_show: show, p_note: note }, '처리하지 못했습니다.')
  },
  /** auto: 수집 저장소가 저절로 채운 것(store_auto_fill)도 함께. 식당별로 볼 때는 늘 함께 온다 */
  async getLogs({ store = null, before = null, auto = false }) {
    return rpc('admin_logs', { p_store: store, p_before: before, p_auto: auto }, '작업 기록을 불러오지 못했습니다.')
  },
  /** 개인정보를 열어 본 기록과 최근 30일 동안 접속한 곳 */
  async getAccessLogs(before = null) {
    return rpc('admin_access_logs', { p_before: before }, '개인정보 조회 기록을 불러오지 못했습니다.')
  },
  /** 보안 자동 점검이 찾은, 아직 확인하지 않은 변화 (supabase/sql/security_watch.sql) */
  async getSecurity() {
    return rpc('admin_security', {}, '보안 점검 결과를 불러오지 못했습니다.')
  },
  async acceptSecurity(keys) {
    return rpc('admin_accept_security', { p_keys: keys }, '확인을 저장하지 못했습니다.')
  },
  /** 내 계정이 로그인되어 있는 곳 (supabase/sql/admin_sessions.sql) */
  async getSessions() {
    return rpc('admin_sessions', {}, '로그인한 곳을 불러오지 못했습니다.')
  },
  async endSession(id) {
    return rpc('admin_end_session', { p_id: id }, '로그아웃하지 못했습니다.')
  },
  async undo(logId) {
    return rpc('admin_undo', { p_log_id: logId }, '되돌리지 못했습니다.')
  },

  /* ── 신고와 문의 ── */
  async getFeedback({ open, before = null, kind = null, query = '', store = null }) {
    return rpc('admin_feedback', { p_open: open, p_before: before, p_kind: kind, p_query: query || null, p_store: store }, '신고와 문의를 불러오지 못했습니다.')
  },
  async findMembers({ query, blocked, page }) {
    return rpc('admin_members', { p_query: query, p_blocked: blocked, p_page: page }, '회원 목록을 불러오지 못했습니다.')
  },
  async blockMember(id, reason, days) {
    return rpc('admin_block_member', { p_user: id, p_reason: reason, p_days: days }, '이용을 멈추지 못했습니다.')
  },
  async unblockMember(id) {
    return rpc('admin_unblock_member', { p_user: id }, '풀지 못했습니다.')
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
  /** 소개 중인 식당의 대표 메뉴. 비우면 지운다 (supabase/sql/local_menu.sql) */
  async setLocalMenu(id, menu) {
    return rpc('admin_set_local_menu', { p_id: id, p_menu: menu }, '대표 메뉴를 저장하지 못했습니다.')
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

  /** 외국인 유입, 내국인 유입: 한국어 화면으로 본 방문인지로 나눈다 (supabase/sql/usage_language.sql). days: 1, 7, 30, 90 */
  async getVisitors(days, korean) {
    return rpc('admin_visitors', { p_days: days, p_korean: korean }, '유입을 불러오지 못했습니다.')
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

/** 대기 중인 심사. 부를 때마다 조회 기록이 남으므로 심사 화면에서만 쓴다 (메뉴의 숫자는 todoQuery) */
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

/** 문제 예측 화면, 첫 화면과 할 일의 알림이 함께 쓴다. DB에 부담을 주지 않게 화면을 옮길 때마다 다시 읽지 않는다 */
export const risksQuery = {
  queryKey: ['admin', 'risks'],
  queryFn: async () => findRisks(await AdminApi.getRisks(), { onCloudflare: ON_CLOUDFLARE }),
  staleTime: 10 * 60_000,
}

/** 여러 통계 화면이 같은 결과를 나눠 쓴다. 새 기간을 받는 동안 이전 숫자가 보이므로 어느 기간인지 함께 담는다 */
export const insightsQuery = (days) => ({
  queryKey: ['admin', 'insights', days],
  queryFn: async () => ({ days, data: await AdminApi.getInsights(days) }),
  staleTime: 60_000,
})

/** 새 기간을 받는 동안 이전 숫자가 보이므로 어느 기간인지 함께 담는다 */
export const visitorsQuery = (days, korean) => ({
  queryKey: ['admin', 'visitors', korean, days],
  queryFn: async () => ({ days, data: await AdminApi.getVisitors(days, korean) }),
  staleTime: 60_000,
})

/** 할 일 화면과 메뉴의 숫자가 함께 쓴다 */
export const todoQuery = {
  queryKey: ['admin', 'todo'],
  queryFn: AdminApi.getTodo,
  staleTime: 30_000,
}
