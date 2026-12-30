// vite.config.js

import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'
import { assetHeadersFile } from './cloudflare/rules.js'

/*
 * 애드센스 사이트 확인: 게시자 번호(VITE_SPONSOR_CLIENT)가 있을 때만 head의 표시와 /ads.txt를 만든다
 * https://support.google.com/adsense/answer/12169212
 */
function sponsorSite({ VITE_SPONSOR_CLIENT: client, VITE_SPONSOR_SLOT_LIST, VITE_SPONSOR_SLOT_DETAIL, VITE_SPONSOR_START: start }) {
  if (!client) return null
  if (!/^ca-pub-\d{16}$/.test(client)) throw new Error('VITE_SPONSOR_CLIENT는 ca-pub-로 시작하고 숫자 16자리여야 합니다.')
  const on = VITE_SPONSOR_SLOT_LIST && VITE_SPONSOR_SLOT_DETAIL && start
  return {
    name: 'sponsor-site',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { name: 'google-adsense-account', content: client }, injectTo: 'head' },
      // middleware.js가 광고용 보안 정책을 언제부터 쓸지 읽는다
      ...(on ? [{ tag: 'meta', attrs: { name: 'sponsor-start', content: start }, injectTo: 'head' }] : []),
    ],
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'ads.txt',
        source: `google.com, ${client.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`,
      })
    },
  }
}

/* 식당 자료를 받을 서버와 미리 연결한다. index.html에 %VITE_SUPABASE_URL%로 쓰면 값이 없는 빌드가 실패한다 */
const preconnectData = ({ VITE_SUPABASE_URL: href }) =>
  href && {
    name: 'preconnect-data',
    transformIndexHtml: () => [{ tag: 'link', attrs: { rel: 'preconnect', href, crossorigin: true }, injectTo: 'head' }],
  }

/*
 * Vercel 무료 요금제는 상업적으로 쓸 수 없다. 같은 저장소를 Vercel과 Cloudflare가 함께 배포하므로,
 * Vercel이 빌드할 때는 광고와 쿠팡 상품을 어디에 설정했든 끈다 (환경 변수가 .env.production보다 먼저다)
 */
if (process.env.VERCEL) {
  for (const name of ['VITE_SPONSOR_SLOT_LIST', 'VITE_SPONSOR_SLOT_DETAIL', 'VITE_SPONSOR_START', 'VITE_SHOP_START']) {
    process.env[name] = ''
  }
}

/* 식당 링크 미리보기(core/share/storePreview.js)가 서버에서 읽는다. 앱 파일에 이미 실려 나가는 공개 값이다 */
const shareConfig = ({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key }) =>
  url && key && {
    name: 'share-config',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'share-config.json', source: JSON.stringify({ url: url.trim(), key: key.trim() }) })
    },
  }

/* Cloudflare가 빌드할 때만 assets에 붙일 헤더 파일을 만든다 */
const cloudflareHeaders = () =>
  process.env.WORKERS_CI && {
    name: 'cloudflare-headers',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: assetHeadersFile() })
    },
  }

/** 관리자 화면에서만 쓰는 파일인지 */
const ADMIN = /\/src\/domains\/admin\//
const isAdminOnly = ({ facadeModuleId, moduleIds }) =>
  ADMIN.test(facadeModuleId) || (moduleIds.some((id) => ADMIN.test(id)) && moduleIds.every((id) => ADMIN.test(id) || !id.includes('/src/')))

/** 고른 사람만 받는 언어 자료인지 */
const isLanguage = ({ moduleIds }) => moduleIds.length > 0 && moduleIds.every((id) => /\/src\/core\/i18n\/(?!index\.js)/.test(id))

export default defineConfig(({ mode }) => ({
  // 오류가 어느 배포에서 났는지 알 수 있게 커밋 번호를 넣는다 (Vercel과 Cloudflare가 빌드할 때 주는 값)
  define: {
    'import.meta.env.VITE_RELEASE': JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.WORKERS_CI_COMMIT_SHA ?? 'dev').slice(0, 7)),
    // 처리방침에 적는 호스팅 회사가 실제로 화면을 보내는 곳과 늘 같게, 빌드한 곳에서 정한다
    'import.meta.env.VITE_HOST': JSON.stringify(process.env.WORKERS_CI ? 'cloudflare' : 'vercel'),
  },
  plugins: [
    react(),
    sponsorSite(loadEnv(mode, process.cwd(), 'VITE_')),
    preconnectData(loadEnv(mode, process.cwd(), 'VITE_')),
    cloudflareHeaders(),
    shareConfig(loadEnv(mode, process.cwd(), 'VITE_')),

    /*
     * [Phase 4] vite-plugin-pwa
     * - registerType: 'autoUpdate' → 새 SW 자동 활성화
     * - manifest: 기존 public/manifest.json 대체
     * - workbox: 오프라인 캐시 전략
     */
    VitePWA({
      registerType: 'autoUpdate',

      /* [추가 ①] injectManifest 전환 */
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',

      manifest: {
        name: '바른인증식당',
        short_name: '바른식당',
        description: '인증을 받은 전국 식당을 지도에서 찾는 앱',
        theme_color: '#F3F1EE',
        background_color: '#F3F1EE',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
         globPatterns: ['**/*.{js,css,html,svg,woff2}'],
         // 관리자 화면은 그 화면을 열 때 받는다. 모든 손님이 미리 받으면 첫 방문의 요청 수가 크게 는다
         // 언어 자료도 고른 언어만 받는다. 받은 것은 sw.js가 저장한다
         // 글꼴은 글자 묶음 92개로 나뉘어 있어 화면에 나온 글자의 것만 받는다. 이것도 sw.js가 저장한다
         globIgnores: [
           'assets/admin/**',
           'assets/Admin*.css',
           'assets/lang/**',
           'assets/fonts/**',
           'assets/web-*.js', // Capacitor Browser is imported only when a native app opens an external link.
         ],
      },
      // 홈 화면 아이콘은 설치할 때 휴대폰이 직접 받는다
      includeManifestIcons: false,
      devOptions: {
        enabled: true,
        type: 'module',
      }
    }),
  ],

  build: {
    rollupOptions: {
      output: {
        chunkFileNames: (chunk) => `assets/${isAdminOnly(chunk) ? 'admin/' : isLanguage(chunk) ? 'lang/' : ''}[name]-[hash].js`,
        experimentalMinChunkSize: 10_000, // 몇 줄짜리 파일이 수십 개로 나뉘지 않게 합친다
      },
    },
  },

  server: {
    proxy: {
      '/naver-api': {
        target: 'https://naveropenapi.apigw.ntruss.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/naver-api/, ''),
      },
    },
  },

  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
}))
