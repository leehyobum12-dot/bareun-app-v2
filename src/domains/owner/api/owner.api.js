// src/domains/owner/api/owner.api.js
import { from, rpc, run } from '@/core/lib/api'
import { StorageService } from '@/core/services/storage.service'  // ✅ 추가
import { CERT_NAME_TO_KEY } from '@/shared/constants/cert'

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

  async getVerificationStatus(restaurantId) {
    const { data } = await run(
      from('owner_verifications').select('status')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false }).limit(1),
      '인증 상태를 불러오지 못했습니다.'
    )
    return data?.[0]?.status ?? 'approved'
  },

  async searchPublicStores(keyword) {
    const { data } = await run(
      from('restaurants').select('*')
        .ilike('store_name', `%${keyword}%`)
        .is('owner_id', null)
        .eq('is_closed', false)
        .eq('is_verified', true)
        .limit(20),
      '가게 검색에 실패했습니다.'
    )
    return data ?? []
  },

  async claimStore(restaurantId) {
    return rpc('claim_restaurant', { p_restaurant_id: restaurantId }, '가게 연동에 실패했습니다.')
  },

  /**
   * [v3.3 리팩토링] 가게 등록 신청
   * 
   * 변경: Storage 로직을 StorageService로 위임
   */
  async submitRegistration({ userId, storePayload, bizRegFile, certFiles, initialStoreId, alreadyOwned = false }) {
    const uploaded = []
    let claimedNow = false          // 이번 호출에서 새로 연동했는지 (실패 시 롤백 대상)
    let previousFiles = []          // 재제출 시 대체될 이전 서류 (성공 후 정리)
    try {
      const { biz_reg_number, ...restaurantPayload } = storePayload

      if (initialStoreId && !alreadyOwned) {
        await rpc('claim_restaurant', { p_restaurant_id: initialStoreId }, '가게 연동에 실패했습니다.')
        claimedNow = true
      }

      if (initialStoreId && alreadyOwned) {
        const { data: prev } = await from('owner_verifications')
          .select('biz_reg_url, cert_paths')
          .eq('restaurant_id', initialStoreId)
          .eq('owner_id', userId)
          .maybeSingle()
        if (prev) {
          previousFiles = [prev.biz_reg_url, ...Object.values(prev.cert_paths || {})]
            .filter((p) => typeof p === 'string' && p)
        }
      }

      // ✅ StorageService로 위임
      const bizPath = await StorageService.uploadBizFile(userId, bizRegFile)
      uploaded.push(bizPath)

      const certPaths = {
        food_safety: null,
        model_restaurant: null,
        low_sodium: null,
        safe_restaurant: null,
      }

      if (certFiles && typeof certFiles === 'object') {
        for (const [certName, file] of Object.entries(certFiles)) {
          const dbKey = CERT_NAME_TO_KEY[certName]
          if (!dbKey || !file) continue

          const path = await StorageService.uploadCertFile(userId, file)
          certPaths[dbKey] = path
          uploaded.push(path)
        }
      }

      let storeId = initialStoreId
      if (initialStoreId) {
        await run(
          from('restaurants').update(restaurantPayload).eq('id', initialStoreId),
          '가게 정보 수정에 실패했습니다.'
        )
      } else {
        const { data, error } = await from('restaurants').insert([restaurantPayload]).select().single()
        if (error) throw new Error(`가게 정보 저장 실패: ${error.message}`)
        storeId = data.id
      }

      const { error: verErr } = await from('owner_verifications').upsert(
        {
          restaurant_id: storeId,
          owner_id: userId,
          biz_reg_number,
          biz_reg_url: bizPath,
          cert_paths: certPaths,
          status: 'pending',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'restaurant_id,owner_id', ignoreDuplicates: false }
      )

      if (verErr) {
        console.error('[OwnerApi] 심사 레코드 저장 실패:', verErr)
        throw new Error(`심사 접수에 실패했습니다: ${verErr.message}`)
      }

      // 재제출 성공 → 새 서류로 대체된 이전 파일 정리 (best-effort, 고아 파일 방지)
      const replaced = previousFiles.filter((p) => !uploaded.includes(p))
      if (replaced.length) await StorageService.removeFiles(replaced)

      return storeId
    } catch (e) {
      // ✅ StorageService로 위임 (best-effort)
      await StorageService.removeFiles(uploaded)

      // 이번에 새로 연동했는데 이후 단계가 실패 → 소유권만 남지 않도록 연동 해제
      if (claimedNow) {
        try {
          await rpc('cancel_claim', { p_restaurant_id: initialStoreId }, '연동 롤백 실패')
        } catch (rollbackErr) {
          console.error('[OwnerApi] 연동 롤백 실패:', rollbackErr)
        }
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

  /**
   * [v3.3 리팩토링] 연동 취소 + Storage 정리
   */
  async cancelClaim(restaurantId) {
    // 1) 삭제 대상 파일 경로 수집
    const { data: ver } = await from('owner_verifications')
      .select('biz_reg_url, cert_paths')
      .eq('restaurant_id', restaurantId)
      .maybeSingle()

    const result = await rpc('cancel_claim', { p_restaurant_id: restaurantId }, '연동 취소에 실패했습니다.')

    // 2) Storage 정리 (best-effort)
    if (ver) {
      const paths = [ver.biz_reg_url, ...Object.values(ver.cert_paths || {})]
        .filter((p) => typeof p === 'string' && p)
      await StorageService.removeFiles(paths)
    }

    return result
  },
}