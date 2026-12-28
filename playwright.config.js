// 주요 화면 자동 시험. npm run test:ui (README.md의 "화면 자동 시험")
import { existsSync } from 'node:fs'
import process from 'node:process'
import { defineConfig, devices } from '@playwright/test'

const OUT = 'node_modules/.cache/ui-test' // 운영에 올리는 dist와 섞이지 않게 따로 둔다
const PORT = 4174
const installed = '/opt/pw-browsers/chromium' // Claude의 작업 환경에 미리 깔린 브라우저

export default defineConfig({
  testDir: 'tests/ui',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: process.env.CI ? 4 : undefined,
  retries: 0, // 가끔 실패하는 시험을 숨기지 않는다
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  outputDir: 'node_modules/.cache/ui-results',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    serviceWorkers: 'block', // 저장해 둔 옛 화면이 아니라 방금 만든 화면을 본다
    screenshot: 'only-on-failure',
    trace: 'off',
    launchOptions: existsSync(installed) ? { executablePath: installed } : {},
  },
  projects: [
    // 원래는 4.5배로 그리지만, 그래픽 카드가 없는 GitHub에서 지도를 그리는 데만 20초 넘게 걸려 1배로 한다
    { name: '휴대폰', use: { ...devices['Galaxy S9+'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 } },
    { name: 'PC', use: { viewport: { width: 1366, height: 850 } } },
  ],
  webServer: {
    command: `npx vite build --logLevel error --outDir ${OUT} --emptyOutDir && npx vite preview --outDir ${OUT} --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
    env: { VITE_SUPABASE_URL: 'https://mock.supabase.co', VITE_SUPABASE_ANON_KEY: 'test', VITE_OWNER_MARKET: 'true', VITE_OWNER_TALK: 'true', VITE_OWNER_FEED: 'true', VITE_FRIENDS: 'true' },
  },
})
