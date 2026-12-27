// src/domains/owner/pages/MenuManager.jsx

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import Button from '@/shared/ui/Button'
import SodiumBadge from '@/shared/ui/SodiumBadge'
import { useToast } from '@/shared/ui/ToastProvider'
import { AVOID_TAG_OPTIONS } from '@/shared/constants/tag'
import OwnerPage from '../components/OwnerPage'
import { OwnerApi } from '../api/owner.api'
import { menuSchema } from '../schemas/storeSchemas'
import './owner.css'

export default function MenuManager({ store, suggested = null, onBack, onSaved }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  /*
   * [React Hook Form + Zod]
   * - watch: 나트륨 미리보기 실시간 반영
   * - setValue: avoid_tags 배열 토글 (register로 안 되는 비정형 입력)
   */
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(menuSchema),
    defaultValues: {
      main_menu: suggested ?? store?.main_menu ?? '', // 메뉴 노트에서 고른 이름이 있으면 그것부터
      est_sodium_mg: store?.est_sodium_mg?.toString() ?? '',
      avoid_tags: store?.avoid_tags ?? [],
    },
    mode: 'onBlur',
  })

  const sodiumValue = watch('est_sodium_mg')
  const avoidTags = watch('avoid_tags') ?? []

  const toggleTag = (t) => {
    const next = avoidTags.includes(t)
      ? avoidTags.filter((x) => x !== t)
      : [...avoidTags, t]
    setValue('avoid_tags', next, { shouldValidate: true })
  }

  const onSubmit = async (data) => {
    setBusy(true)
    try {
      await OwnerApi.updateMenu(store.id, {
        main_menu: data.main_menu.trim(),
        est_sodium_mg: parseFloat(data.est_sodium_mg),
        avoid_tags: data.avoid_tags,
      })
      toast.success('대표 메뉴와 영양 정보가 반영되었습니다.')
      onSaved()
      onBack()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <OwnerPage title="메뉴·영양소 관리" sub="가장 자신 있는 메뉴 한 가지를 소개해 주세요. 나트륨 수치와 주의 재료는 손님이 가게를 고를 때 큰 도움이 돼요.">
        <form onSubmit={handleSubmit(onSubmit)} className="card ow-form">
          <div className="field">
            <label className="label" htmlFor="main_menu">대표 메뉴 이름 <span className="req">*</span></label>
            <input id="main_menu" className="input" placeholder="예) 전복 해물 뚝배기"
              {...register('main_menu')} />
            {errors.main_menu && <p className="field-error">{errors.main_menu.message}</p>}
          </div>

          <div className="field">
            <label className="label" htmlFor="est_sodium_mg">나트륨 함량 (mg) <span className="req">*</span></label>
            <input id="est_sodium_mg" className="input" type="number" inputMode="numeric" placeholder="예) 850"
              {...register('est_sodium_mg')} />
            {errors.est_sodium_mg && <p className="field-error">{errors.est_sodium_mg.message}</p>}
            <p className="field-hint" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
              <span style={{ flex: 'none' }}>미리보기</span> <SodiumBadge sodium={Number(sodiumValue)} isMeasurable={false} />
            </p>
            <p className="field-hint">직접 입력한 수치는 손님에게 '추정'으로 표시됩니다.</p>
          </div>

          <div className="field">
            <span className="label" id="avoid-tags-label">주의 식재료 태그</span>
            <div className="ow-tag-grid" role="group" aria-labelledby="avoid-tags-label">
              {AVOID_TAG_OPTIONS.map((t) => (
                <button key={t} type="button"
                  className={`chip ${avoidTags.includes(t) ? 'on' : ''}`}
                  aria-pressed={avoidTags.includes(t)}
                  onClick={() => toggleTag(t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          <Button type="submit" size="lg" block disabled={busy}>
            {busy ? '저장 중…' : '메뉴 정보 저장하기'}
          </Button>
        </form>
    </OwnerPage>
  )
}