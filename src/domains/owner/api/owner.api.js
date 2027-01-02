// src/domains/owner/api/owner.api.js

import { from, isNetworkError, rpc, run, toAppError } from '@/core/lib/api'
import { supabase } from '@/core/lib/supabase'
import { CERT_NAME_TO_KEY } from '@/shared/constants/cert'
import { pickStart, regionsOf } from '../lib/startPoint'

const generateUuid = () => {
  if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
  return ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) => (
    (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> (c / 4)).toString(16)
  ));
};

/** 이 사업자등록증으로 심사가 접수됐는지. 확인하지 못하면 접수된 것으로 본다 */
const maybeSubmitted = async (bizPath) => {
  const { data, error } = await from('owner_verifications').select('id').eq('biz_reg_url', bizPath).limit(1)
  return Boolean(error) || data.length > 0
}

// 검색 결과 표시와 연동 시 등록 폼 초기값에 쓰는 컬럼만 조회한다.
const CLAIM_COLUMNS = [
  'id', 'store_name', 'biz_type', 'phone',
  'road_name', 'lot_num', 'region', 'si', 'emd', 'lat', 'lng',
  'certs', 'business_days', 'open_time', 'close_time', 'closed_days', 'is_verified',
].join(', ')

/** Supabase가 한 번에 주는 최대 행 수 */
const MAX_ROWS = 1000

/** 심사 기록에 적힌 서류 파일을 지운다. 실패해도 하던 일은 계속한다 */
async function removeDocs(verification) {
  const paths = [verification?.biz_reg_url, ...Object.values(verification?.cert_paths ?? {})].filter(Boolean)
  if (!paths.length) return
  const { error } = await supabase.storage.from('business_docs').remove(paths)
  if (error) console.warn('[OwnerApi] 서류 파일 정리 실패:', error)
}

export const OwnerApi = {
  async getMyStore(ownerId) {
    const { data } = await run(
      from('restaurants').select('*')
        .eq('owner_id', ownerId)
        .eq('is_closed', false)
        .order('id', { ascending: false }).limit(1),
      '내 매장 정보를 불러오지 못했습니다.'
    )
    return data?.[0] ?? null
  },

  async getVerification(restaurantId, ownerId) {
    const { data } = await run(
      from('owner_verifications').select('status, reject_reason').eq('restaurant_id', restaurantId).eq('owner_id', ownerId).order('created_at', { ascending: false }).limit(1),
      '인증 상태를 불러오지 못했습니다.'
    )
    return data?.[0] ?? { status: 'approved', reject_reason: null }
  },

  /**
   * 반려되어 연동이 풀린 공공데이터 가게를 찾는다.
   * 반려하면 가게의 owner_id가 비워져 getMyStore로는 찾을 수 없지만,
   * 심사 기록은 남아 있어 사유를 보여주고 다시 제출하게 할 수 있다.
   */
  async getRejectedClaim(ownerId) {
    const { data } = await run(
      from('owner_verifications').select(`reject_reason, restaurants ( ${CLAIM_COLUMNS}, owner_id, is_closed )`)
        .eq('owner_id', ownerId).eq('status', 'rejected')
        .order('updated_at', { ascending: false }).limit(1),
      '심사 결과를 불러오지 못했습니다.'
    )
    const row = data?.[0]
    if (!row?.restaurants || row.restaurants.owner_id || row.restaurants.is_closed) return null
    return { store: row.restaurants, reject_reason: row.reject_reason }
  },

  /**
   * 연동할 수 있는 가게 전체 (주인이 없고 공개된 가게).
   * 띄어쓰기를 무시하고 비슷한 이름도 찾으려고 모두 받아 화면에서 찾는다 (lib/storeSearch.js).
   */
  async listClaimable() {
    const all = []
    for (let page = 0; ; page += 1) {
      const { data } = await run(
        from('restaurants').select(CLAIM_COLUMNS)
          .is('owner_id', null).eq('is_closed', false).eq('is_verified', true)
          .order('id').range(page * MAX_ROWS, (page + 1) * MAX_ROWS - 1),
        '가게 목록을 불러오지 못했습니다.'
      )
      all.push(...(data ?? []))
      if ((data?.length ?? 0) < MAX_ROWS) return all
    }
  },

  /** 주소 근처에서 시작할 지도 위치. city는 '제주시'처럼 주소에 든 시·군·구 이름이다 */
  async findStartPoint({ address, city, emd }) {
    if (!city) return null
    // 지역으로 찾으면 그 시·군·구의 식당만 읽는다. 주소에 city가 든 식당을 찾으면 전국의 식당을 모두 읽는다
    const regions = regionsOf(await rpc('store_regions', undefined, '지도 위치를 찾지 못했습니다.'), address, city)
    if (!regions.length) return null
    const { data } = await run(
      from('restaurants').select('road_name, emd, lat, lng')
        .eq('is_closed', false).eq('is_verified', true).not('lat', 'is', null)
        .or(regions.map((r) => `and(province.eq.${r.province},sigungu.eq."${r.sigungu}")`).join(',')).limit(MAX_ROWS),
      '지도 위치를 찾지 못했습니다.'
    )
    return pickStart(data ?? [], address, emd)
  },

  async claimStore(restaurantId) {
    return rpc('claim_restaurant', { p_restaurant_id: restaurantId }, '가게 연동에 실패했습니다.')
  },

  /**
   * [v3.2 수정] 가게 등록 신청
   * 
   * 변경 사항:
   * 1. cert_urls → cert_paths 컬럼명 변경
   * 2. 한글 배지 이름 → 영문 DB 키 자동 변환
   */
  async submitRegistration({ userId, storePayload, bizRegFile, certFiles, initialStoreId, onStoreCreated }) {
    const uploaded = []
    try {
      const { biz_reg_number, owner_name, opened_on, ...restaurantPayload } = storePayload

      if (initialStoreId) {
        await rpc('claim_restaurant', { p_restaurant_id: initialStoreId }, '가게 연동에 실패했습니다.')
      }

      // 1) 사업자등록증 업로드
      const bizExt = bizRegFile.name.split('.').pop()
      const bizPath = `${userId}/biz/${generateUuid()}.${bizExt}`
      const { error: bizErr } = await supabase.storage.from('business_docs').upload(bizPath, bizRegFile)
      if (bizErr) throw toAppError(bizErr, '사업자등록증을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.')
      uploaded.push(bizPath)

      // 2) 배지 인증서 업로드 (한글 이름 → 영문 키 변환)
      const certPaths = {
        food_safety: null,
        model_restaurant: null,
        low_sodium: null,
        safe_restaurant: null,
      }

      if (certFiles && typeof certFiles === 'object') {
        for (const [certName, file] of Object.entries(certFiles)) {
          // 한글 이름을 영문 DB 키로 변환
          const dbKey = CERT_NAME_TO_KEY[certName]
          
          if (!dbKey) {
            console.warn(`[OwnerApi] 알 수 없는 인증 이름 무시: ${certName}`)
            continue
          }

          if (!file) continue

          const ext = file.name.split('.').pop()
          const path = `${userId}/certs/${generateUuid()}.${ext}`
          const { error: certErr } = await supabase.storage.from('business_docs').upload(path, file)
          if (certErr) throw toAppError(certErr, `${certName} 증명서를 올리지 못했습니다. 잠시 후 다시 시도해 주세요.`)
          
          certPaths[dbKey] = path
          uploaded.push(path)
        }
      }

      // 3) 새 가게는 먼저 만든다 (공개되지 않은 상태)
      let storeId = initialStoreId
      if (!storeId) {
        const { data, error } = await from('restaurants').insert([restaurantPayload]).select('id').single()
        if (error) throw toAppError(error, '가게 정보를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        storeId = data.id
        onStoreCreated?.(storeId) // 이후 단계가 실패해 다시 제출해도 가게가 또 만들어지지 않게 한다
      }

      // 4) 심사 접수. 이미 공개된 가게의 새 전화번호·영업시간은 승인된 뒤에 손님 화면에 나온다
      const { data: previous } = await from('owner_verifications')
        .select('biz_reg_url, cert_paths').eq('restaurant_id', storeId).eq('owner_id', userId).maybeSingle()
      await rpc('submit_owner_review', {
        p_restaurant_id: storeId,
        p_biz_reg_number: biz_reg_number,
        p_biz_reg_url: bizPath,
        p_cert_paths: certPaths,
        p_info: restaurantPayload,
        p_owner_name: owner_name,
        p_opened_on: opened_on,
      }, '심사 접수에 실패했습니다. 잠시 후 다시 시도해 주세요.')
      await removeDocs(previous) // 다시 제출하면 예전 서류는 남기지 않는다

      return storeId
    } catch (e) {
      // 답만 못 받았고 심사는 접수됐을 수 있다. 그때 지우면 접수된 서류가 사라진다
      if (uploaded.length && !(isNetworkError(e) && await maybeSubmitted(uploaded[0]))) {
        const { error: removeErr } = await supabase.storage.from('business_docs').remove(uploaded)
        if (removeErr) console.error('[OwnerApi] Storage 파일 정리 실패:', removeErr)
      }
      throw e
    }
  },

  async updateMenu(storeId, payload) {
    return run(from('restaurants').update(payload).eq('id', storeId), '메뉴 저장에 실패했습니다.')
  },

  async updateStoreInfo(storeId, payload) {
    return run(from('restaurants').update(payload).eq('id', storeId), '가게 정보 수정에 실패했습니다.')
  },

  async disconnectStore(storeId, action) {
    return rpc('disconnect_store', { p_store_id: storeId, p_action: action }, '처리 중 오류가 발생했습니다.')
  },

  async cancelClaim(restaurantId) {
  // 1) 삭제 대상 파일 경로 수집 (RPC가 행을 지우기 전에)
  const { data: ver } = await supabase
    .from('owner_verifications')
    .select('biz_reg_url, cert_paths')
    .eq('restaurant_id', restaurantId)
    .maybeSingle()

  const result = await rpc('cancel_claim', { p_restaurant_id: restaurantId }, '연동 취소에 실패했습니다.')

  // 2) Storage 정리 (best-effort)
  await removeDocs(ver)
  return result
},
}