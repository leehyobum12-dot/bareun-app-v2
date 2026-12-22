import { PASS_ENABLED, TOSS_CLIENT_KEY } from '@/core/config/env'
import { isWeb } from '@/core/utils/platform'
import { BUSINESS_READY } from '@/shared/legal/businessInfo'

export { PASS_ENABLED }

/**
 * 지금 이용권을 팔 수 있는지
 * - 앱스토어용 앱에서는 팔지 않는다. 앱 안에서 디지털 기능을 팔거나 웹 결제로 안내하려면
 *   애플·구글의 앱 내 결제 규칙을 따라야 한다. 웹에서 산 이용 기간은 확인해 광고를 뺀다
 * - 실제 결제 키는 판매자 정보를 모두 적어야 열린다. 시험 키는 돈이 나가지 않아 그냥 열린다
 */
export const CAN_SELL = PASS_ENABLED && isWeb && (TOSS_CLIENT_KEY.startsWith('test_') || (Boolean(TOSS_CLIENT_KEY) && BUSINESS_READY))
