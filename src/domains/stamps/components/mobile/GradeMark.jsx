// 등급 단계의 작은 밥상 (장식용). 위에서 내려다본 밥상에 등급만큼 반찬이 놓인다
import './seal.css'

const DISHES = ['#D9432F', '#4F9A3C', '#F2B33D', '#8C3B66', '#2B97A3', '#E8743B', '#7DBB4B', '#36568F', '#B5743F']

export default function GradeMark({ sides }) {
  return (
    <svg className="grade-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <circle cx="24" cy="24" r="23" fill="#643A1E" />
      <circle cx="24" cy="23.4" r="21.4" fill="#A9683A" />
      <circle cx="24" cy="24" r="19.2" fill="#C98750" />
      {DISHES.slice(0, sides).map((color, i) => {
        const a = (i / sides) * 2 * Math.PI - Math.PI / 2
        const size = sides > 7 ? 4.2 : 4.8
        const [x, y] = [24 + 13.6 * Math.cos(a), 24 + 13.6 * Math.sin(a)]
        return (
          <g key={color}>
            <circle cx={x} cy={y + 0.7} r={size} fill="#643A1E" opacity=".35" />
            <circle cx={x} cy={y} r={size} fill="#FFFDF6" />
            <circle cx={x} cy={y} r={size - 1.6} fill={color} />
          </g>
        )
      })}
      <circle cx="24" cy="24.8" r="7.4" fill="#643A1E" opacity=".35" />
      <circle cx="24" cy="24" r="7.4" fill="#2F5D8C" />
      <circle cx="24" cy="24" r="6.2" fill="#FFFDF6" />
      <circle cx="22.6" cy="22.6" r="2.4" fill="#FFFFFF" />
      <circle cx="24.8" cy="24.6" r="1.5" fill="#B8322A" />
    </svg>
  )
}
