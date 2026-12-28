// 질환 분류의 icon은 Icon.jsx의 이름이다. 분류마다 색을 따로 두지 않고 고르면 브랜드색으로 보인다(docs/DESIGN.md)
// 단계의 tone은 나트륨 신호와 같은 주의(warn) · 위험(danger) 점으로 그린다
export const DISEASE_CATEGORIES = [
  { id: 'circulatory', name: '순환기계 질환', icon: 'heart', diseases: ['고혈압', '고지혈증', '심장질환', '뇌혈관질환'] },
  { id: 'metabolic', name: '대사성 질환', icon: 'drop', diseases: ['당뇨'] },
  { id: 'musculoskeletal', name: '근골격계 질환', icon: 'footprints', diseases: ['골관절염', '류마티스 관절염', '골다공증'] },
  { id: 'tumor', name: '종양·신장 질환', icon: 'plus', diseases: ['암', '만성콩팥병'] },
]

export const STAGE_QUESTIONS = {
  '고혈압': {
    title: '고혈압 단계를 선택해 주세요', subtitle: '혈압 수치를 기준으로 선택해 주세요',
    options: [
      { id: 'stage1', label: '1단계 고혈압', desc: '수축기 140~159', tone: 'warn' },
      { id: 'stage2', label: '2단계 고혈압', desc: '수축기 160 이상', tone: 'danger' },
    ],
  },
  '당뇨': {
    title: '당뇨 단계를 선택해 주세요', subtitle: '혈당 조절 방법을 기준으로 선택해 주세요',
    options: [
      { id: 'grade1', label: '1등급 (경증)', desc: '식이요법·운동으로 관리 가능', tone: 'warn' },
      { id: 'grade2', label: '2등급 (중증)', desc: '인슐린 또는 약물 치료 중', tone: 'danger' },
    ],
  },
}

export const DISEASES_WITH_STAGES = Object.keys(STAGE_QUESTIONS)