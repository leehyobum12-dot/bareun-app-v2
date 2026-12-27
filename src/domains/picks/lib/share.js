import { isNativePlatform } from '@/core/utils/platform'

const SITE = 'https://bareun-restaurant.shop'

/** 보낼 수 있는 전체 주소. 설치한 앱의 주소(localhost)는 다른 사람이 열 수 없어 사이트 주소로 바꾼다 */
export const publicUrl = (path) => (isNativePlatform ? SITE : window.location.origin) + path

/**
 * 휴대폰에서는 카카오톡 같은 앱을 고르는 창을 띄우고, 없으면 링크를 복사한다.
 * @returns {Promise<'shared' | 'cancelled' | 'copied' | 'failed'>}
 */
export async function shareLink({ title, text, url }) {
  if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title, text, url })
      return 'shared'
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    return 'copied'
  } catch {
    return 'failed'
  }
}
