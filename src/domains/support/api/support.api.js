import { rpc } from '@/core/lib/api'
import { tr } from '@/core/i18n'

export const SupportApi = {
  /** kind: report 식당 정보, rights 권리 침해, inquiry 문의(회원) */
  async send({ kind, reason, body, storeId = null, contact = null }) {
    return rpc('send_feedback', { p_kind: kind, p_reason: reason, p_body: body, p_store: storeId, p_contact: contact }, tr('보내지 못했습니다. 잠시 후 다시 시도해 주세요.'))
  },
  async mine() {
    return rpc('my_feedback', {}, tr('보낸 내용을 불러오지 못했습니다.'))
  },
}
