// 올릴 사진을 줄인다. 다시 그리면서 사진에 숨은 촬영 위치와 시각도 없어진다
const MAX = 1280

export async function shrinkPhoto(file) {
  const image = await createImageBitmap(file).catch(() => { throw new Error('열 수 없는 사진이에요. 다른 사진을 골라 주세요.') })
  const scale = Math.min(1, MAX / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.8))
  if (!blob || blob.size > 1024 * 1024) throw new Error('사진이 너무 커요. 다른 사진을 골라 주세요.')
  return blob
}
