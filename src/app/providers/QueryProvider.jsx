// src/app/providers/QueryProvider.jsx

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { isNetworkError } from '@/core/lib/api'

// [v3.2] queryClient를 export하여 외부에서 접근 가능하게 함
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,   // 5분간 캐시 유효
      // 서버 오류만 2회 재시도한다. 네트워크 오류는 Supabase 라이브러리가 이미 재시도했다.
      retry: (count, error) => count < 2 && !isNetworkError(error),
      refetchOnWindowFocus: false, // 탭 전환 시 자동 리페치 비활성 (모바일 PWA 적합)
      // 기본값('online')은 인터넷이 끊기면 요청을 멈춘 채 오류로 치지 않아
      // 화면이 "식당이 없어요"처럼 보인다. 실패로 처리해 안내하고, 다시 연결되면 새로 부른다.
      networkMode: 'always',
      refetchOnReconnect: true,
    },
  },
})

export default function QueryProvider({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  )
}