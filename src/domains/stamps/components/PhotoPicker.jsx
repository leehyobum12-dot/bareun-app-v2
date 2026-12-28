// 일기의 사진. 함께한 사람과 음식을 다른 칸에 넣는다. 고르면 이 기기에서 줄여 두고, '일기에 남기기'를 눌러야 올린다
import { useEffect, useRef, useState } from 'react'
import Icon from '@/shared/ui/Icon'
import { useToast } from '@/shared/ui/ToastProvider'
import { tr } from '@/core/i18n'
import { usePhotoUrls } from '../hooks/useDiary'
import { PHOTO_MAX, photoKinds } from '../lib/diary'
import { shrinkPhoto } from '../lib/photo'

/** 한 종류의 칸. urls: 이미 올린 사진의 주소 */
function PhotoRow({ kind, name, tip, photos, urls, onChange }) {
  const toast = useToast()
  const inputRef = useRef(null)
  const [reading, setReading] = useState(false)
  const previews = useRef([])
  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), [])

  const pick = async (e) => {
    const files = [...e.target.files]
    e.target.value = '' // 같은 사진을 다시 골라도 알아차리게 비운다
    const room = PHOTO_MAX - photos.length
    if (files.length > room) toast.info(tr('사진은 {n}장까지 올릴 수 있어요.', { n: PHOTO_MAX }))
    setReading(true)
    const added = []
    for (const file of files.slice(0, room)) {
      try {
        const blob = await shrinkPhoto(file)
        const preview = URL.createObjectURL(blob)
        previews.current.push(preview)
        added.push({ kind, blob, preview })
      } catch (error) {
        toast.error(error.message)
      }
    }
    setReading(false)
    if (added.length) onChange((now) => [...now, ...added])
  }

  return (
    <section className="df-part" aria-labelledby={`df-${kind}`}>
      <h3 id={`df-${kind}`}>{name} <small>{photos.length}/{PHOTO_MAX}</small></h3>
      <p className="df-tip">{tip}</p>
      <ul className="df-photos">
        {photos.map((photo, i) => (
          <li key={photo.preview ?? photo.path}>
            <img src={photo.preview ?? urls?.[photo.path]} alt={tr('{name} 사진 {n}', { name, n: i + 1 })} />
            <button type="button" aria-label={tr('{name} 사진 {n} 빼기', { name, n: i + 1 })} onClick={() => onChange((now) => now.filter((p) => p !== photo))}><Icon name="close" size={16} /></button>
          </li>
        ))}
        {photos.length < PHOTO_MAX && (
          <li>
            <button type="button" className="df-shoot" disabled={reading} aria-label={tr('{name} 사진 넣기', { name })} onClick={() => inputRef.current.click()}><Icon name="plus" size={22} />{reading ? tr('여는 중') : tr('사진 넣기')}</button>
          </li>
        )}
      </ul>
      <input ref={inputRef} type="file" accept="image/*" multiple hidden aria-label={tr('{name} 사진 넣기', { name })} onChange={pick} />
    </section>
  )
}

/** photos: 올린 사진은 { kind, path }, 아직 올리지 않은 사진은 { kind, blob, preview }. saved: 창을 열 때 있던 사진의 이름 */
export default function PhotoPicker({ photos, saved, onChange }) {
  const { data: urls } = usePhotoUrls(saved)
  return photoKinds().map(({ key, name, tip }) => <PhotoRow key={key} kind={key} name={name} tip={tip} photos={photos.filter((photo) => photo.kind === key)} urls={urls} onChange={onChange} />)
}
