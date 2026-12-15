# 바른인증식당 (Bareun Certified Restaurant Guide)

만성질환이 있는 6070 시니어가 **국가 인증 데이터**로 안심하고 갈 수 있는 식당을 찾는 외식 가이드 PWA입니다. (한국관광공사 OpenAPI 활용 과제)

- **서비스**: [bareun-restaurant.shop](https://bareun-restaurant.shop) · 서비스 지역: 제주 (제주시 · 서귀포시)
- **기간 / 인원**: 2026.07 ~ 2026.08 (기획 07-20부터, 운영 배포 08-05) / 개인 프로젝트
- **데이터 수집 저장소**: [leehyobum12-dot/python](https://github.com/leehyobum12-dot/python)
- **포트폴리오**: [효범's Dashboard (Notion)](https://beaded-aunt-cf4.notion.site/s-Dashboard-286f7c49537680fc8ec9fc62a4dc2319?source=copy_link) · 대표 GitHub [hyobeom00](https://github.com/hyobeom00)

---

## 💡 왜 만들었나

외식 사업장을 운영하며 안심식당 인증을 직접 준비할 때, 인증 식당 정보를 찾기 어렵고 현장에서 알리기도 어렵다는 문제를 겪었습니다.  
저나트륨 인증 식당은 전국 2,000여 곳뿐이고 수도권·프랜차이즈에 몰려 있어, 나트륨 하나만으로는 필터링이 의미가 없었습니다. 그래서 식품안전·안심식당·모범음식점·관광정보 등 **공공데이터 6종(약 7,035건)**을 합쳐, 질환별로 갈 수 있는 식당을 찾게 했습니다.

## ✨ 주요 기능

| 사용자 | 기능 |
|---|---|
| **이용자** | 카카오 · 구글 로그인 → 약관 동의 → 건강 정보 2단계(질환 4분류 10종, 고혈압 · 당뇨는 단계 선택) |
| | 홈: 내 질환에 맞춘 오늘의 식단 가이드, 가게 · 메뉴 검색, 지역(시) · 동네(읍면동) · 업종 필터, 지도 |
| | 내 위치 기준 반경 3km 근처 식당과 거리 표시, 목록 무한 스크롤 |
| | 식당 카드: 나트륨 배지와 국가 인증 배지 4종(식품안심업소 · 모범음식점 · 나트륨 줄이기 실천음식점 · 안심식당) |
| | 가게 상세(공유할 수 있는 주소 `/r/:id`), 예약하기(네이버 링크), 길찾기(자동차 경로의 예상 시간 · 거리) |
| | 마이페이지(건강 정보 수정), 회원 탈퇴 |
| **사장님** | 공공데이터에 등록된 우리 가게 찾기 → 연동 신청 또는 새 가게 등록 |
| | 사업자등록증 · 공공 인증 마크 서류 제출(비공개 저장소), 메뉴 · 영양소 관리, 가게 정보 · 운영 시간 수정, 연동 해제 |
| **관리자** | 사장님 인증 심사: 제출 서류를 5분짜리 임시 링크로 확인하고 승인 · 반려 |

**질환별 필터**: 질환마다 피할 음식 태그를 정해 두고(고혈압 · 만성콩팥병 → 고나트륨, 당뇨 → 단순당, 고지혈증 → 고지방 등), 그 태그가 붙은 식당을 목록과 지도에서 뺍니다. 새 질환은 매핑 파일에 한 줄만 더하면 되게 나눴습니다.

## 🛠️ 기술 스택

| 영역 | 기술 |
|---|---|
| Frontend | React 18, Vite 5, vite-plugin-pwa, React Router 6, TanStack Query 5, Zustand, React Hook Form + Zod, Leaflet (react-leaflet · OpenStreetMap 타일) |
| Backend (BaaS) | Supabase — PostgreSQL (PostGIS), Auth, RPC, Storage, Edge Functions |
| 인증 | OAuth 2.0 (Kakao · Google), Supabase Auth |
| 외부 API (앱) | Naver Maps API (Geocoding · Directions) — Edge Function을 거쳐 호출 |
| 데이터 수집 (별도 저장소) | Python, 공공데이터포털, 한국관광공사 TourAPI, Naver Geocoding |
| 배포 | Vercel (GitHub에 올리면 자동 배포) |

## 🧱 구조

도메인 단위 **수직 슬라이스**로 나눴습니다. 도메인마다 화면(`pages`) · API 호출(`api`) · 훅(`hooks`)을 한 폴더에 둡니다.

```
src/
├─ app/            App, 라우터(역할별 가드), Provider(React Query · Toast)
├─ core/           설정, 공통 lib(api · supabase · geocode), 보안(validators · cleanup), utils
├─ shared/         공통 UI(배지 · 버튼 · 빈 화면), 훅, 상수(지역 · 업종 · 인증)
├─ domains/        도메인 단위 수직 슬라이스
│  ├─ auth/          로그인
│  ├─ onboarding/    약관 · 건강 정보
│  ├─ restaurant/    홈 (검색 · 필터 · 지도 · 상세 · 길찾기)
│  ├─ account/       마이페이지 · 탈퇴
│  ├─ owner/         사장님 (가게 찾기 · 등록 · 수정, 메뉴 관리)
│  └─ admin/         관리자 (인증 심사)
└─ sw.js           서비스 워커 (오프라인 캐시)
supabase/functions/  Edge Functions: geocode-proxy, directions-proxy, delete-account, send-push(준비 중)
```

## 🔐 설계에서 신경 쓴 점

- **거리 계산은 DB에서**: 근처 식당은 Supabase RPC(`get_nearby_restaurants`)가 DB에서 반경 검색(기본 3km)을 하고 거리까지 계산해 돌려줍니다. 화면은 받은 값을 보여 주기만 합니다.
- **외부 API 키는 서버에만**: 네이버 지오코딩 · 길찾기는 Edge Function(`geocode-proxy`, `directions-proxy`)이 대신 호출해, API 키가 브라우저에 내려가지 않습니다.
- **손님에게 보여 줄 컬럼만 조회**: 손님용 조회는 공개 컬럼 목록(화이트리스트)만 가져오고, `owner_id` · `is_verified` 같은 내부 컬럼은 넣지 않습니다.
- **역할별 접근**: 라우터 가드로 관리자 ⊃ 사장님 ⊃ 이용자 계층을 나눴고, 로그인 방식도 허용 목록(카카오 · 구글)으로 검사합니다.
- **인증 응답은 캐시하지 않음**: 서비스 워커는 Supabase API 응답을 캐시하지 않습니다(NetworkOnly). 인증 토큰이 담긴 응답이 기기에 남지 않게 하려고요.
- **탈퇴는 한 번에 정리**: 회원 탈퇴는 Edge Function(`delete-account`)이 제출 서류 파일, 인증 기록, 가게 연결을 정리한 뒤 계정을 지웁니다.

## 🔧 데이터 파이프라인과 트러블슈팅 (데이터 수집 저장소)

- **흐름**: 수집(Adapters) → 원본 보존(Bronze) → 정제 · 병합(Silver) → DB 매칭(Gold) → Supabase 적재
- **같은 식당 찾기**: 이름 유사도 × 0.5 + 주소 유사도 × 0.3 + 좌표 근접도 × 0.2 점수로 매칭하고, 80% 이상이면 같은 식당으로 봅니다.
- **데이터 품질**: 기존 계산식으로는 품질 점수 평균이 약 71점에 멈춘다는 걸 분석해 "필수 5필드" 기준으로 다시 설계하고, 폐업·재개업 3단계 판정 로직을 만들었습니다.
- **Rate Limit**: 지오코딩 등 외부 API를 병렬로 부르자 동시 요청 5개부터 IP 차단이 생겼습니다. 동시 요청을 3개로 제한하고(asyncio Semaphore) 요청당 타임아웃을 30초로 두었으며, 429 응답에는 지수 백오프로 다시 시도하고 연속 5번 실패하면 5분 동안 호출을 멈추는 서킷 브레이커를 더해 차단 없이 수집했습니다.

자세한 내용은 [데이터 수집 저장소](https://github.com/leehyobum12-dot/python)에 있습니다.

## 🗺️ 다음 계획 (아직 완성 전)

코드 틀은 일부 있지만, 아직 완성하거나 서비스에서 켜지 않은 기능입니다.

- **푸시 알림 (Web Push)**: 마이페이지 알림 켜기와 관리자 공지 발송(`send-push` Edge Function)
- **오류 모니터링 (Sentry)**: 초기화 코드만 있고 아직 연결하지 않았습니다.
- **앱 출시 (Capacitor 8, Android · iOS)**: 프로젝트 설정만 있습니다.

## ▶️ 실행 방법

```bash
npm install
npm run dev
```

프로젝트 루트에 `.env.local`을 만들고 아래 값을 넣습니다. 실제 값은 저장소에 올리지 않습니다.

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_OAUTH_REDIRECT_URL=

# 선택: 푸시 알림 · Sentry를 켤 때만
VITE_VAPID_PUBLIC_KEY=
VITE_SENTRY_DSN=
```

네이버 API 키는 Supabase Edge Function의 비밀 값(Secrets)에 넣습니다.

## 📝 회고

- 팀 프로젝트(Boutique Cinema)에서 일정 안에 하지 못한 배포 자동화를 이번에는 GitHub와 Vercel 연결로 직접 구축했습니다.
- 데이터 파이프라인은 처음에 Prefect로 자동 실행하도록 설계했지만, 상시 서버를 운영하기 어려운 환경이라 수동 실행으로 마무리했습니다.
