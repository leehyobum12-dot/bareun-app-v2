// src/domains/admin/api/admin.api.js

import { from, rpc, run } from '@/core/lib/api'
import { supabase } from '@/core/lib/supabase'
import { CERT_KEY_TO_NAME } from '@/shared/constants/cert'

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

  /** 내 기기로 시험 알림을 보낸다. 받은 기기 수를 돌려준다 */
  async sendTestPush(userId) {
    const { data } = await run(
      supabase.functions.invoke('send-push', {
        body: { userIds: [userId], title: '시험 알림', body: '문제가 생기면 이렇게 알려드려요.', deeplink: '/admin/status' },
      }),
      '시험 알림을 보내지 못했습니다.'
    )
    return (typeof data === 'string' ? JSON.parse(data) : data)?.sent ?? 0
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

/** 여러 통계 화면이 같은 결과를 나눠 쓴다. 새 기간을 받는 동안 이전 숫자가 보이므로 어느 기간인지 함께 담는다 */
export const insightsQuery = (days) => ({
  queryKey: ['admin', 'insights', days],
  queryFn: async () => ({ days, data: await AdminApi.getInsights(days) }),
  staleTime: 60_000,
})
