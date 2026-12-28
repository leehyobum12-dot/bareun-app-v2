import { useState } from 'react'
import { tr } from '@/core/i18n'
import './storePhoto.css'

const SOURCE = 'https://www.data.go.kr/data/15101578/openapi.do'

/**
 * 한국관광공사가 공개한 식당 사진 (supabase/sql/store_photos.sql)
 * - 공공누리 3유형은 변경 금지라 자르거나 글자를 덮지 않고 비율 그대로 통째로 보여 준다
 * - 출처와 유형은 사진 바로 아래에 적는다. 사진이 사라졌으면 자리째 없앤다
 */
export default function StorePhoto({ name, facts }) {
  const [failed, setFailed] = useState(false)
  if (!facts?.photo || failed) return null
  return (
    <figure className="rd-photo">
      <img src={facts.photo} alt={tr('{store_name} 사진', { store_name: name })} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      <figcaption>
        <a href={SOURCE} target="_blank" rel="noopener noreferrer">{tr('사진: 한국관광공사')}</a>
        {' · '}{tr('공공누리 제{type}유형', { type: facts.photo_license === 'Type1' ? 1 : 3 })}
      </figcaption>
    </figure>
  )
}
