// src/domains/owner/pages/StoreSearch.jsx — 우리 가게 찾기.
// 찾는 방법은 같고 화면은 따로다: PC는 components/desktop, 핸드폰과 세로 태블릿은 components/mobile
import Button from '@/shared/ui/Button'
import Icon from '@/shared/ui/Icon'
import { useMediaQuery, WIDE_SCREEN } from '@/shared/hooks/useMediaQuery'
import { useStoreSearch } from '../hooks/useStoreSearch'
import StoreSearchDesktop from '../components/desktop/StoreSearchDesktop'
import StoreSearchMobile from '../components/mobile/StoreSearchMobile'
import './owner.css'

export default function StoreSearch({ rejected, found, onFound, onBack, onClaim, onRegister }) {
  const wide = useMediaQuery(WIDE_SCREEN)
  const search = useStoreSearch(found, onFound)
  const Screen = wide ? StoreSearchDesktop : StoreSearchMobile

  return (
    <Screen
      search={search}
      onBack={onBack}
      onRegister={onRegister}
      onClaim={() => onClaim(search.picked)}
      banner={rejected && (
        <div className="ow-banner ow-banner-danger">
          <Icon name="alert" size={22} />
          <div style={{ flex: 1 }}>
            <strong>[{rejected.store.store_name}] 서류가 반려되었습니다</strong>
            {rejected.reject_reason && <p className="ow-reject-reason">사유: {rejected.reject_reason}</p>}
            <p>사유를 확인하고 서류를 다시 제출해 주세요.</p>
            <Button size="sm" block style={{ marginTop: 4 }} onClick={() => onClaim(rejected.store)}>서류 다시 제출하기</Button>
          </div>
        </div>
      )}
    />
  )
}
