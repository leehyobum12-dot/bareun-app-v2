import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/domains/auth'
import { useToast } from '@/shared/ui/ToastProvider'
import { tr } from '@/core/i18n'
import { PHOTO_URL_SECONDS, StampsApi } from '../api/stamps.api'

/** 한 달 일기. month가 없으면 이번 달. 달을 넘기는 동안에는 보던 달을 그대로 둔다 */
export function useDiary(month) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['diary', user?.id, month ?? 'now'],
    queryFn: () => StampsApi.diary(month),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  })
}

/** 사진이 있는 일기 전부 */
export function usePhotoDiary() {
  const { user } = useAuth()
  return useQuery({ queryKey: ['photo-diary', user?.id], queryFn: StampsApi.photoDiary, enabled: Boolean(user) })
}

/** 사진마다 잠시 쓰는 주소. 주소가 끊기기 전에 새로 받는다 */
export function usePhotoUrls(paths) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['photo-urls', user?.id, paths],
    queryFn: () => StampsApi.photoUrls(paths),
    enabled: Boolean(user) && paths.length > 0,
    staleTime: PHOTO_URL_SECONDS * 800,
    refetchInterval: PHOTO_URL_SECONDS * 800,
    placeholderData: keepPreviousData,
  })
}

/**
 * 일기 적기. 새 사진을 올리고, 글을 적고, 뺀 사진을 지운다.
 * 도중에 실패하면 창이 그대로 있어 다시 누르는데, 이미 올린 사진은 path가 생겨 두 번 올리지 않는다
 */
export function useWriteDiary(onDone) {
  const { user } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ id, feeling, memo, menus, photos, removed }) => {
      for (const photo of photos) photo.path ??= await StampsApi.addPhoto(user.id, id, photo.kind, photo.blob)
      await StampsApi.writeDiary({ id, feeling, memo, menus })
      if (removed.length) await StampsApi.removePhotos(removed)
    },
    onSuccess: () => {
      toast.success(tr('일기에 남겼어요.'))
      onDone()
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['diary'] })
      queryClient.invalidateQueries({ queryKey: ['photo-diary'] })
    },
  })
}
