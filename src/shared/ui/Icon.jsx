// shared/ui/Icon.jsx — ✕·⌖·← 같은 글자 기호 대신 쓰는 SVG 아이콘
// 경로는 Lucide(ISC 라이선스) 24×24 아이콘을 옮겨 왔습니다. 색은 currentColor를 따릅니다.
const PATHS = {
  close: (
    <>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </>
  ),
  locate: (
    <>
      <line x1="2" x2="5" y1="12" y2="12" />
      <line x1="19" x2="22" y1="12" y2="12" />
      <line x1="12" x2="12" y1="2" y2="5" />
      <line x1="12" x2="12" y1="19" y2="22" />
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  'arrow-left': (
    <>
      <path d="m12 19-7-7 7-7" />
      <path d="M19 12H5" />
    </>
  ),
  'arrow-right': (
    <>
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </>
  ),
  'chevron-right': <path d="m9 18 6-6-6-6" />,
  check: <path d="M20 6 9 17l-5-5" />,
}

/**
 * @param {{ name: keyof typeof PATHS, size?: number|string, strokeWidth?: number, className?: string }} props
 * 장식용이므로 aria-hidden 처리합니다. 버튼에는 aria-label을 꼭 달아 주세요.
 */
export default function Icon({ name, size = 20, strokeWidth = 2.2, className = '', style }) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={style}
    >
      {PATHS[name]}
    </svg>
  )
}
