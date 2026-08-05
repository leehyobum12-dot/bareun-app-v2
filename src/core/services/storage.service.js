// src/core/services/storage.service.js
//
// [v3.3] Storage 인프라 서비스 (Anti-Corruption Layer)
//
// 역할:
//   - Supabase Storage 세부사항 캡슐화 (경로 규칙, UUID 생성)
//   - OwnerApi가 비즈니스 로직에만 집중하도록 분리
//   - 향후 S3/GCS 이전 시 이 파일만 수정
//
// 출처: Clean Architecture (Robert C. Martin) - 의존성 역전 원칙

import { supabase } from '@/core/lib/supabase'

const generateUuid = () => {
  if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID()
  return ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) => (
    (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> (c / 4)).toString(16)
  ))
}

export const StorageService = {
  /** 사업자등록증 업로드 */
  async uploadBizFile(userId, file) {
    const ext = file.name.split('.').pop()
    const path = `${userId}/biz/${generateUuid()}.${ext}`
    const { error } = await supabase.storage.from('business_docs').upload(path, file)
    if (error) throw new Error(`사업자등록증 업로드 실패: ${error.message}`)
    return path
  },

  /** 인증서 업로드 (한글 이름 → 영문 DB 키 변환은 OwnerApi에서 처리) */
  async uploadCertFile(userId, file) {
    const ext = file.name.split('.').pop()
    const path = `${userId}/certs/${generateUuid()}.${ext}`
    const { error } = await supabase.storage.from('business_docs').upload(path, file)
    if (error) throw new Error(`인증서 업로드 실패: ${error.message}`)
    return path
  },

  /** 파일 일괄 삭제 (best-effort, 실패해도 throw 안 함) */
  async removeFiles(paths) {
    if (!paths?.length) return
    const { error } = await supabase.storage.from('business_docs').remove(paths)
    if (error) console.warn('[StorageService] 파일 삭제 실패:', error)
  },

  /** Signed URL 생성 */
  async getSignedUrl(path, expiresIn = 300) {
    if (!path) throw new Error('경로가 없습니다.')
    const { data, error } = await supabase.storage
      .from('business_docs')
      .createSignedUrl(path, expiresIn)
    if (error) throw new Error('Signed URL 생성 실패')
    return data.signedUrl
  },
}