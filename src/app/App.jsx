// src/app/App.jsx
import { AuthProvider } from '@/domains/auth'
import { ToastProvider } from '@/shared/ui/ToastProvider'
import { ConfirmProvider } from '@/shared/ui/ConfirmProvider'
import QueryProvider from '@/app/providers/QueryProvider'
import ErrorBoundary from '@/shared/ui/ErrorBoundary'
import AppRouter from './router'
import '@/shared/ui/tokens.css'
import '@/shared/ui/titleFont.css'
import '@/shared/ui/components.css'
import {ReactQueryDevtools} from '@tanstack/react-query-devtools'

export default function App() {
  return (
    <ErrorBoundary>
      <QueryProvider>
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>
              <AppRouter />
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
        {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
      </QueryProvider>
    </ErrorBoundary>
  )
}