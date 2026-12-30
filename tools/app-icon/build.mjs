// 앱스토어용 앱(android/, ios/)의 PNG 아이콘과 시작 화면 그림을 만든다.
//   node tools/app-icon/build.mjs
// 아이콘은 public/favicon.svg, 시작 화면은 index.html의 boot-bowl에서 가져온다.
// 안드로이드 8부터 쓰는 벡터 그림(res/drawable/*.xml)은 손으로 옮긴 것이라, 로고를 바꾸면 함께 고친다.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const root = new URL('../../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')
const RES = 'android/app/src/main/res'
const ASSETS = 'ios/App/App/Assets.xcassets'

const icon = read('public/favicon.svg')
const corner = 'rx="112"'
if (!icon.includes(corner)) throw new Error(`favicon.svg에 ${corner}가 없습니다`)
const square = icon.replace(corner, '')
const round = icon.replace(corner, 'rx="256"')
const bowl = read('index.html')
  .match(/<svg class="boot-bowl".*?<\/svg>/s)[0]
  .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
  .replaceAll('var(--brand-600,#C8430C)', '#C8430C')

const files = [
  // 아이폰 아이콘은 투명한 곳이 없는 네모여야 한다. 모서리는 아이폰이 깎는다
  { path: `${ASSETS}/AppIcon.appiconset/AppIcon-512@2x.png`, svg: square, size: 1024, opaque: true },
  { path: `${ASSETS}/Splash.imageset/splash.png`, svg: bowl, size: 72 },
  { path: `${ASSETS}/Splash.imageset/splash@2x.png`, svg: bowl, size: 144 },
  { path: `${ASSETS}/Splash.imageset/splash@3x.png`, svg: bowl, size: 216 },
  // 안드로이드 7 이하에서만 쓰는 아이콘
  ...Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 }).flatMap(([dpi, size]) => [
    { path: `${RES}/mipmap-${dpi}/ic_launcher.png`, svg: icon, size },
    { path: `${RES}/mipmap-${dpi}/ic_launcher_round.png`, svg: round, size },
  ]),
]

const browser = await chromium.launch()
const page = await browser.newPage()
for (const { path, svg, size, opaque } of files) {
  await page.setViewportSize({ width: size, height: size })
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
  await page.setContent(`<style>*{margin:0}img{display:block;width:${size}px;height:${size}px}</style><img src="${src}">`)
  await page.locator('img').evaluate((img) => img.decode())
  writeFileSync(new URL(path, root), await page.screenshot({ omitBackground: !opaque }))
}
await browser.close()
