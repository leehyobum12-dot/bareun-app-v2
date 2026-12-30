
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.bareun.restaurant',
  appName: '바른인증식당',
  webDir: 'dist',
  // 시작 화면에서 웹 화면으로 넘어갈 때 깜빡이지 않게 같은 바탕색을 쓴다 (tokens.css의 --gray-100)
  backgroundColor: '#F3F1EE',

  server: {
    // Android에서 https 스킴 사용 (Supabase Auth PKCE 호환)
    androidScheme: 'https',
  },

  plugins: {
    // 상태바
    StatusBar: {
      style: 'dark',
      backgroundColor: '#FFF3D9',
    },

    // 키보드 (입력 필드 포커스 시 화면 리사이즈)
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },

    // 푸시 알림 (Phase 7-c에서 설정)
    // PushNotifications: {
    //   presentationOptions: ['badge', 'sound', 'alert'],
    // },
  },
}

export default config