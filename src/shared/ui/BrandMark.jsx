// shared/ui/BrandMark.jsx — 김이 나는 그릇과 확인 표시 (앱 아이콘과 같은 모양)
export default function BrandMark({ size = 36 }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path d="M4 21h40c0 10-6 17-13 20v3H17v-3C10 38 4 31 4 21z" fill="var(--brand-600)" />
      <path d="m16 29 6 6 11-11" fill="none" stroke="var(--on-color)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17 14c-3-4 3-5 0-10M25 14c-3-4 3-5 0-10M33 14c-3-4 3-5 0-10" fill="none" stroke="var(--brand-600)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
