// 올릴 사진을 이 기기에서 줄인다. 다시 그리면서 찍은 곳의 위치 같은 숨은 정보도 사라진다
import { tr } from '@/core/i18n'

const LONG_SIDE = 1280
const QUALITY = 0.8

export async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, LONG_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.naturalWidth * scale)
    canvas.height = Math.round(image.naturalHeight * scale)
    const pen = canvas.getContext('2d')
    pen.fillStyle = 'white' // 투명한 곳이 검게 나오지 않게 한다
    pen.fillRect(0, 0, canvas.width, canvas.height)
    pen.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((done) => { canvas.toBlob(done, 'image/jpeg', QUALITY) })
    if (!blob) throw new Error('사진을 줄이지 못함')
    return blob
  } catch (cause) {
    throw new Error(tr('이 사진은 열 수 없어요. 다른 사진을 골라 주세요.'), { cause })
  } finally {
    URL.revokeObjectURL(url)
  }
}
