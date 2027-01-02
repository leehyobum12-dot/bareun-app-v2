# 바른인증식당 (Bareun Certified Restaurant Guide)

만성질환이 있는 사용자가 **질환에 맞지 않는 음식을 내는 식당은 걸러 내고**, **국가 인증을 받은 식당**을 찾을 수 있게 돕는 외식 가이드 PWA입니다. 제주에서 시작했고, **전국 서비스가 목표**입니다. 지도와 지역 고르기는 전국 시·도와 시·군·구를 다룹니다.

- **서비스**: [bareun-restaurant.shop](https://bareun-restaurant.shop)
- **기간**: 기획 2026-07-20 (한국관광공사 OpenAPI 활용 공모전 과제로 시작, 07-23 개인 프로젝트로 전환) · 07-26 첫 PWA 배포 · 2026-07-31 ~ 08-05 새 구조로 다시 만든 이 저장소(v2) 개발 (이 저장소의 첫 운영 배포 08-03) · 데이터 수집 저장소 2026-08-07 ~ 2026-08-25 · 2026-12-15 ~ 12-25 전국 지도 · 사장님 라운지 · 관리자 도구 · AI 채팅 등 기능 확장
- **인원**: 개인 프로젝트
- **데이터 수집 저장소**: [leehyobum12-dot/python](https://github.com/leehyobum12-dot/python)
- **포트폴리오**: [효범's Dashboard (Notion)](https://beaded-aunt-cf4.notion.site/s-Dashboard-286f7c49537680fc8ec9fc62a4dc2319?source=copy_link) · 대표 GitHub [hyobeom00](https://github.com/hyobeom00)

---

## 💡 왜 만들었나

한국관광공사 공모주제(OpenAPI 활용 과제)를 리서치하던 중 만성질환자 등 외식 취약계층이 안심
하고 갈 식당을 찾기 어렵다는 문제를 발견해 국가 인증 식당 지도 앱을 시작했습니다. 여기에 제주
도에서 우연히 만난 외국인 가족에게 식당과 관광지를 직접 가이드해 주었을 때, 외국인 가족이 식사
를 대접하려던 자리에서 식당 사장님이 저와 외국인 가족 모두에게 무료로 밥을 내어 주신 경험을 계
기로 ‘자영업 사장님의 문제를 직접 풀어야겠다’고 확실히 다짐했습니다. 이후 식당 무보수 운영 당
시 겪은 “발주 때마다 품목과 수량을 기억하기 어렵다”는 불편에서 출발해 사장님 라운지를 구상하
며 조금씩 개발하고 있습니다. (현재 손님용 지도는 운영 중이며, 사장님 라운지는 실사용 전 초기 프
로토타입·계획 단계로 완성도가 낮습니다.)

처음에는 나트륨으로 식당을 거르려고 했습니다. 하지만 식품안전나라 자료를 보니(2026-07 조사) 저염 인증 식당은 전국 2,000여 곳이고, 대부분 프랜차이즈이며 수도권 · 도심에 몰려 있어 나트륨만으로는 거를 수 있는 식당이 거의 없었습니다. 그래서 질환마다 피할 음식 태그를 정해 맞지 않는 식당을 걸러 내고, 국가 인증 배지 4종(식품안심업소 · 모범음식점 · 나트륨 줄이기 실천음식점 · 안심식당)을 함께 보여 주는 방식으로 바꿨습니다.

## ✨ 주요 기능

| 사용자 | 기능 |
|---|---|
| **이용자** | 카카오 · 구글 로그인 → 만 14세 확인과 약관 4가지 동의(서비스 이용약관 · 위치기반서비스 · 개인정보 수집 · 건강 필터링 면책) → 건강 정보 2단계(질환 4분류 10종, 고혈압 · 당뇨는 단계 선택). 건강 정보 동의는 건강 정보를 넣는 화면에서 따로 받음 |
| | 홈: 내 질환과 건강 필터를 보여 주는 오늘의 식단 가이드, 가게 이름 · 대표 메뉴 · 지역 이름 검색(여러 낱말), 한 단추로 내 주변 · 지역 · 전국 고르기, 시·도 → 시·군·구 → 동네(읍면동) · 업종 필터. 보고 있는 지역의 식당만 받음 |
| | 지도: 필터에 맞는 식당을 지도에 핀으로 표시. 전국 시·도 그림과 지역별 상세 지도(MapLibre, 자체 지도 자료) |
| | 내 위치: 반경 3km 안의 식당과 거리 표시. 위치를 쓰지 않을 때 목록은 20곳씩 무한 스크롤 |
| | 식당 카드: 나트륨 배지(한 끼 700mg 이하 낮음 · 1,500mg 이하 보통 · 그 이상 높음, `src/shared/utils/sodium.js`)와 국가 인증 배지 4종(식품안심업소 · 모범음식점 · 나트륨 줄이기 실천음식점 · 안심식당) |
| | 가게 상세(주소 `/r/:storeId`로 바로 열림), 예약하기(가게의 네이버 링크), 길찾기(앱 안에서 전국의 자동차와 도보 경로, 걸리는 시간, 꺾는 곳, 가게 근처 건물, 가까운 정류장에 올 버스와 버스가 있는 자리를 보여 줌. 음성 안내는 카카오맵을 열어 가게 위치만 넘김) |
| | 오늘 여기 어때요(`/today`): 식당 3곳 뽑기. 같이 고르기(`/pick/:id`): 링크를 보내 친구와 투표해 고름. 메뉴 고르기(`/menu`): 먹을 음식을 돌려서 정하거나 친구와 투표(`/menu/:id`) |
| | 식당 저장 · 다녀온 기록 · 밥도장(`/stamps`): 등급, 동네 길잡이 배지, 이번 달 목표 |
| | 밥 일기(`/diary`): 다녀온 날의 달력과 목록, 느낌과 한 줄 메모(본인만 봄) |
| | 동네 손맛(`/local`): 손님이 추천한 식당과 백년가게. 회원 3명의 추천과 관리자 확인을 거쳐 소개 |
| | AI 채팅: 보고 있는 지역에 맞춘 식당 추천 카드. 병 · 약 · 증상 질문에는 답하지 않는 경계선을 코드로 지킴 |
| | 마이페이지: 건강 정보 수정, 알림(따로 화면 `/alerts`), 언어(한국어 · 영어 · 중국어 간체 · 번체 · 일본어 · 베트남어), 회원 탈퇴 |
| **사장님** | 공공데이터에 있는 우리 가게 찾기(주인이 없고 영업 중인 가게) → 내 가게로 연동, 또는 새 가게 등록(주소는 Daum 우편번호 검색) |
| | 사업자등록증 · 인증 마크 서류 제출, 대표 메뉴 · 나트륨 함량 입력(배지 미리보기), 가게 정보 · 운영 시간 · 휴무일 수정, 연동 해제 · 폐업 처리 |
| | 라운지: 오늘 영업(쉼 · 재료 소진 · 시간 변경)과 소식을 손님에게 알리기, 발주 기록과 평소 수량, 산 곳끼리 가격 비교, 메뉴 노트(발주 가격으로 재료비 계산), 챙길 날짜(위생교육 · 건강진단 · 인증) 알림 |
| **관리자** | 사장님 인증 심사: 제출 서류를 5분 동안만 열리는 서명 URL로 확인하고 승인 · 반려(반려 사유 필수) |
| | 전체 성과(`/admin`): 방문 → 가게 상세 → 길찾기 · 전화로 이어지는 흐름, 유입 경로, 방문 참여도, 문의 · Meta 광고비 자리(연결 전) |
| | 이용 분석(`/admin/usage`): 방문자 · 방문 · 화면 조회 · 실제 사용 시간, 유입 경로, 많이 본 화면 · 가게, 기기, 시간대를 오늘 · 7일 · 30일 · 90일로 보고 이전 기간과 비교, 관심 있는 지역 |
| | 가입 · 재방문(`/admin/growth`), AI 채팅 이용량과 실패율(`/admin/chat`), 심사 처리 시간(`/admin/reviews`), 식당 정보 채움률(`/admin/stores`) |
| | 문제 예측(`/admin/risks`): 저장 공간이 며칠 뒤 차는지, 느려지는 요청, 손님이 늘면 먼저 막히는 것, 상황별 할 일 |
| | 모니터링(`/admin/status`): 서비스 상태, 앱 오류, 화면 속도, 사용량, 문제가 생기면 알림 |
| | 할 일(`/admin/todo`): 기다리는 신고 · 문의 · 심사와 서비스 문제, 정기 점검 |
| | 식당 관리(`/admin/places`): 찾기, 고치기, 숨기기와 다시 보이기. 모두 작업 기록(`/admin/log`)에 남고 되돌릴 수 있음 |
| | 신고 · 문의(`/admin/feedback`) 답변과 처리, 공지 · 기능(`/admin/notices`): 홈 공지, AI 채팅 · 가게 등록 · 신고 받기 켜고 끄기 |
| | 보안(`/admin/security`): 인증 번호를 보는 기기와 다른 곳의 로그인 관리, 접속한 곳과 개인정보 조회 기록 |
| **신고 · 문의** | 식당 상세의 '정보가 달라요'와 권리 침해 신고(`/help`)는 누구나, 이용 문의는 회원만. 도움말 챗봇(`/help/bot`)은 정해 둔 답(`support/lib/helpBot.js`)만 하고 AI를 쓰지 않음 |

**질환별 필터**: 질환마다 피할 음식 태그를 `src/domains/restaurant/lib/avoidTags.js` 한 곳에 정해 두었습니다(고혈압 · 만성콩팥병 → 고나트륨, 당뇨 → 단순당, 고지혈증 → 고지방). 이 태그가 붙은 식당은 목록 · 지도 마커 · 내 위치 검색에서 빠집니다.

## 🛠️ 기술 스택

| 영역 | 기술 |
|---|---|
| Frontend | React 18, Vite 6, vite-plugin-pwa, React Router 7, TanStack Query 5, Zustand 5, React Hook Form 7 + Zod 4, MapLibre GL 6 (홈 지도 · Overture Maps 자료), Leaflet 1.9 (사장님 위치 정하기 · OpenStreetMap 타일) |
| Backend (BaaS) | Supabase — PostgreSQL (PostGIS), Auth, RPC, Storage, Edge Functions (Deno) |
| 인증 | Supabase Auth OAuth (Kakao · Google) |
| 외부 API (앱) | Kakao 우편번호 서비스, 카카오맵 링크(앱 밖 길찾기) |
| 데이터 수집 (별도 저장소) | Python 3.11+, Pydantic 2, httpx · asyncio, pandas, Prefect 3, spaCy, 공공데이터포털 API, 한국관광공사 TourAPI, Naver Geocoding |
| 배포 | 운영 및 SEO 검증 기준은 Cloudflare Workers (`wrangler.jsonc`, `cloudflare/`). `WORKERS_CI=1 npm run build`로 정적 공개 페이지와 사이트맵도 생성 |
| 모니터링 | Sentry(운영 DSN 연결 전), 자체 모니터링(`monitor` Edge Function), 슬랙 알림 |
| 앱 | Capacitor 8 (Android · iOS) |

## 🧱 구조

도메인 단위 **수직 슬라이스**로 나눴습니다. 도메인마다 화면(`pages`) · API 호출(`api`) · 훅(`hooks`)을 한 폴더에 둡니다.

```
src/
├─ app/            App, 라우터(단계별 가드), providers
├─ core/           config(env), lib(api · supabase · push · sentry), security(validators · cleanup), utils
├─ shared/         ui(배지 · 버튼 · 빈 화면 등), hooks, constants(지역 · 인증 · 태그)
├─ domains/        도메인 단위 수직 슬라이스
│  ├─ auth/          로그인
│  ├─ onboarding/    가입 약관 동의 · 건강 정보
│  ├─ legal/         공개 개인정보처리방침 · 이용약관
│  ├─ guide/         공개 SEO 가이드
│  ├─ restaurant/    홈 (검색 · 필터 · 지도 · 상세)
│  ├─ route/         앱 안 길찾기 (경로 계산 · 꺾는 곳 안내 · 정류장과 버스)
│  ├─ picks/         오늘 여기 어때요 · 같이 고르기 · 메뉴 고르기
│  ├─ stamps/        식당 저장 · 밥도장
│  ├─ local/         동네 손맛 (손님 추천 식당)
│  ├─ chat/          AI 채팅
│  ├─ support/       신고 · 문의
│  ├─ account/       마이페이지 · 알림 · 탈퇴
│  ├─ owner/         사장님 (가게 찾기 · 등록 · 수정, 메뉴 관리, 라운지 · 발주)
│  └─ admin/         관리자 (통계, 인증 심사, 식당 관리, 신고 · 문의, 모니터링)
└─ sw.js           서비스 워커
supabase/functions/  Edge Functions: delete-account, send-push, ai-chat, monitor, market-prices, retail-prices, check-business, chain-brands, bus
cloudflare/          Cloudflare Workers (보안 헤더 · 봇 차단 · 광고 정책)
tools/seo/           빌드 후 공개 페이지 프리렌더링 · sitemap.xml 생성
tools/map/           지도 자료 만들기
docs/DESIGN.md       디자인 규칙 (색 · 글씨 · 모양 · 움직임, 충돌 없이 고치는 방법)
android/ · ios/      Capacitor 프로젝트
```

## 🔐 설계에서 신경 쓴 점

- **현재 위치는 기기 안에서만**: 근처 식당(기본 3,000m)과 거리, 앱 안 길찾기의 경로는 기기에서 계산하고, 좌표를 우리 서버나 길찾기 서비스로 보내지 않습니다. 길찾기는 출발지와 가게 주변의 길 파일(가로세로 약 5~20km)을 받아 계산하므로, 요청에는 그 칸의 이름만 들어갑니다. 식당은 시·군·구 단위로만 요청합니다. 지금 있는 시·군·구를 기기에서 알아내 그곳과 이웃을 통째로 받고, 가까운 식당의 번호처럼 시·군·구보다 자세한 것은 요청에 넣지 않습니다(`src/domains/restaurant/lib/regions.js`). 위치를 받던 서버 함수(`get_nearby_restaurants`, `directions-proxy`)는 지웠습니다(`supabase/sql/remove_location_api.sql`). 좌표를 서버로 보내는 기능을 다시 넣으려면 위치기반서비스 신고와 약관부터 확인해야 합니다.
- **가게 좌표는 사장님이 직접**: 주소를 고르면 앱에 있는 같은 길이나 같은 동네의 식당 근처에서 지도를 열고(`src/domains/owner/lib/startPoint.js`), 사장님이 지도에서 핀을 맞춘 위치만 저장합니다. 카카오·네이버·구글의 좌표는 약관상 저장할 수 없어 쓰지 않습니다.
- **손님에게 보여 줄 컬럼만 조회**: 손님용 조회는 공개 컬럼 목록(`RESTAURANT_PUBLIC_COLUMNS`)만 가져오고, `owner_id` · `is_verified` · `is_closed` 같은 내부 컬럼은 넣지 않습니다.
- **보는 것은 누구나, 쓰는 것은 회원만**: 지도 · 목록 · 가게 상세 · 길찾기는 로그인 없이 볼 수 있습니다. AI 채팅 · 건강 정보 · 알림 · 가게 등록은 로그인 → 약관 → 건강 정보(건너뛰기 가능)를 마친 회원만 씁니다. 화면의 라우터 가드와 별개로 DB 규칙(RLS)도 비회원에게는 공개 식당의 공개 컬럼만 돌려줍니다(`supabase/sql/public_browse.sql`). 관리자 화면은 역할 계층(관리자 ⊃ 사장님 ⊃ 이용자)으로 검사하고, 로그인 방식도 허용 목록(카카오 · 구글)으로 검사합니다.
- **이용 기록에 누구인지 남기지 않음**: 방문 기록(`src/core/lib/usage.js`)은 로그인 정보 없이 보내고 회원 번호 · 건강 정보 · 위치 · 검색어를 넣지 않습니다. 가게 조회는 방문과 이어지지 않게 하루 합계만 셉니다. 표는 아무도 직접 읽지 못하고 관리자만 집계 함수(`usage_report`)를 부를 수 있으며, 6개월 뒤 지웁니다. 개인정보처리방침 창에서 누구나 끌 수 있습니다.
- **검색에는 나오고, 수집은 막기**: `public/robots.txt`는 검색 · 광고 심사 · 링크 미리보기 봇만 허용하고, 규칙을 무시하는 AI · 수집 봇은 `vercel.json`의 `routes`가 403으로 막습니다. `supabase/sql/anon_origin_guard.sql`을 적용하면 비회원 열쇠로 DB 주소를 직접 부르는 요청도 우리 앱 주소에서 온 것만 받습니다. 브라우저인 척 꾸민 프로그램까지 막지는 못합니다.
- **인증 응답은 캐시하지 않음**: 서비스 워커는 Supabase API 응답을 캐시하지 않고(NetworkOnly), 지도 자료는 브라우저 기본 캐시에 맡깁니다. 홈 지도 자료를 새 판으로 바꾸는 방법은 `tools/map/README.md`에 있습니다. 인증 토큰이 담긴 응답이 기기에 남지 않게 하려고요.
- **허용한 곳의 코드만 실행**: `vercel.json`의 Content-Security-Policy가 앱과 우편번호 서비스 밖의 스크립트를 막습니다. 광고나 결제처럼 바깥 스크립트를 쓰는 기능을 켤 때는 여기에 주소를 먼저 추가해야 합니다.
- **사장님 심사는 DB가 지킴**: 심사 전에는 공개된 가게를 바꾸거나 폐업 처리할 수 없고, 승인된 뒤에도 가게 이름과 인증 마크는 직접 바꿀 수 없습니다. 관리자가 본 뒤로 신청 내용이 바뀌면 승인이 막힙니다(`supabase/sql/owner_review.sql`).
- **사장님 신청은 세 가지로 진위 확인**: 국세청 조회(Edge Function `check-business`), 공공데이터에 있던 번호로 전화, 정부 인증 명단 대조를 모두 마쳐야 `approve_restaurant`가 승인합니다. 신청서에 적힌 전화번호는 믿지 않습니다. 다시 신청하면 확인한 것이 지워지고, 대표자 이름과 개업일은 심사가 끝나면 지웁니다(`supabase/sql/owner_identity_checks.sql`). 비밀 값 `DATA_GO_KR_KEY`의 계정으로 공공데이터포털 15081808의 활용신청이 필요합니다.
- **서류 업로드 되돌리기**: 가게 등록 중 심사 접수가 실패하면, 그때까지 올린 서류 파일을 지워 Storage에 남지 않게 합니다.
- **탈퇴는 한 번에 정리**: 회원 탈퇴는 Edge Function(`delete-account`)이 서류 폴더 전체, 인증 심사 기록, 가게 연결을 정리한 뒤 계정을 지웁니다.

## 🔧 데이터 파이프라인 (데이터 수집 저장소)

- **흐름**: 수집(Adapters) → 원본 보존(Bronze) → 정제 · 병합(Silver) → 변환(Gold) → Supabase 적재
- **수집 원천 6종** (제주 기준 건수, 저장소의 2026-08-23 인계 문서 기준, 합계 약 2,575건)

  | 원천 | 제주 건수 |
  |---|---|
  | 안심식당 | 약 1,123건 |
  | 관광정보 (한국관광공사 TourAPI) | 약 716건 |
  | 모범음식점 (CSV 파일) | 약 415건 |
  | 일반음식점 인허가 | 1회 약 205건 (전체 229만 건 중 일부) |
  | 나트륨 줄이기 실천음식점 | 약 71건 |
  | 위생등급 | 약 45건 |

- **같은 식당 합치기**: 관광정보와 인증 데이터를 맞출 때 500m 안의 후보만 비교하고, `이름 유사도 × 0.5 + 주소 유사도 × 0.3 + 좌표 근접도 × 0.2` 점수가 0.6 이상이면 같은 식당으로 합칩니다(0.8 이상은 높은 신뢰로 따로 셉니다). 거리 계산은 numpy로 한 번에 하고, 관광정보가 50건을 넘으면 스레드 8개로 나눠 매칭합니다.
- **데이터 품질 점수 (0~100)**: 이름 · 주소 · 전화 · 대표 메뉴 각 10점, 주소 5단계(시도 · 시군구 · 읍면동 · 도로명 · 지번) 각 5점, 좌표 15점, 메뉴 출처 최대 10점, 인증 개수 × 3점(최대 10점)으로 계산합니다.
- **영업 상태**: 인허가 데이터의 폐업일자와 영업 상태로 폐업을 판정합니다. DB는 영업 · 일시 휴업 · 폐업 3가지 상태를 두고, 데이터로 알 수 없는 일시 휴업은 사장님이나 관리자가 정합니다.
- **외부 API 보호**: 동시 요청을 3개로 제한하고(asyncio Semaphore), 요청 타임아웃은 30초로 두었습니다. 429 응답에는 지수 백오프로 다시 시도하고, 네이버 지오코딩 · 지역 검색은 연속 5번 실패하면 5분 동안 호출을 멈추는 서킷 브레이커를 두었습니다. 관광공사 API는 하루 1,000건 한도를 미리 검사하고, `content_id` 체크포인트로 이어서 수집합니다.
- **자동 실행**: Prefect 플로우 2개를 cron으로 정의했습니다(전국 파이프라인 매일 KST 04:00, 메뉴 보강 매일 KST 01:00). CLI로 직접 실행할 수도 있습니다.

자세한 내용은 [데이터 수집 저장소](https://github.com/leehyobum12-dot/python)에 있습니다.

## 🧭 개발 과정

| 날짜 (2026) | 한 일 |
|---|---|
| 07-20 | 한국관광공사 OpenAPI 활용 공모전 과제로 기획 시작 (대상: 만성질환이 있는 6070 시니어) |
| 07-23 | 개인 프로젝트로 전환, 첫 서비스 지역을 제주로 정함 |
| 07-25 | 구글 로그인, 지도 · 길찾기 연결 |
| 07-26 | Vercel로 첫 PWA 배포 |
| 07-27 | 약관에 동의하지 않고 나간 계정 문제 처리: 약관 동의와 건강 정보 입력을 마치지 않은 계정은 다시 들어오면 약관 화면부터 이어서 하게 함 |
| 07-31 | 역할별 폴더 구조를 도메인 단위 수직 슬라이스로 다시 짜 이 저장소(v2)에서 시작. 사장님 · 관리자 기능이 붙으면서 이용자 화면 코드가 얽혔기 때문 |
| 08-01 | TanStack Query, React Hook Form + Zod 도입 |
| 08-02 | Zustand · vite-plugin-pwa 도입, 손님용 공개 컬럼 정의, 길찾기 API를 Edge Function 프록시로 옮겨 키를 서버에 둠, Capacitor 설정 시작 |
| 08-03 | 푸시 알림 작업 시작, 이 저장소의 첫 운영 배포 |
| 08-04 | 회원 탈퇴 Edge Function 추가 |
| 08-05 | 지오코딩도 Edge Function 프록시로 옮기고 네이버 API 키를 서비스별로 나눔, 운영 중 발견한 문제 4건 수정 (v3.2.2) |
| 08-06 | 데이터 수집을 제주에서 전국 구조로 넓힘 (서비스 지역은 제주 유지) |
| 08-07 ~ 08-25 | 데이터 수집 저장소 개발 |
| 12월 초 | 마이페이지 건강 정보 수정 버그 2건 수정 |
| 12-15 | 약관 · 면책 조항을 앱 안에 넣음, 나트륨 경계를 700 / 1,500mg으로 확정, 기여 규칙(CONTRIBUTING) 정리 |
| 12-22 | 따뜻한 밥상 디자인과 기기별 화면, 지도 중심 홈, AI 채팅, 로그인 없이 둘러보기, 이용 분석 · 관리자 통계, 보안 헤더 · 봇 차단 |
| 12-23 | 홈 지도를 MapLibre와 자체 지도 자료로 바꿈, 사장님이 가게 위치를 직접 정함, 모니터링, 식당 관리 · 신고 · 공지, 저장 · 밥도장, 발주 기록, 사장님 라운지, 동네 손맛, Cloudflare 준비 |
| 12-24 | 영어 지원, 관리자 2단계 인증, 전화번호 신고 자동 처리, 내 주변 · 지역 · 전국 고르기, 3곳 뽑기 · 같이 고르기, 부산 · 대구 · 울산 · 수도권 상세 지도 |
| 12-25 | 전국 지도와 전국 도시 이름 알아듣기, 사장님 신청을 국세청 · 전화 · 인증 명단으로 확인, 도매 시세 · 마트 가격 비교, Cloudflare 이전 준비 마무리, 자료 이상 알림 |

## 🗺️ 완성 전인 기능

코드는 있지만 아직 완성하지 않았거나 운영 서비스에서 켜지 않은 기능입니다.

- **푸시 알림 (Web Push)**: 마이페이지 > 알림 화면의 알림 켜기 · 끄기와 받은 알림 목록, 관리자가 승인 · 반려하면 사장님에게 보내는 알림(`send-push` Edge Function) 코드가 있지만 아직 완성 전입니다.
- **외부 오류 모니터링 (Sentry)**: 앱 시작 때 초기화하는 코드는 있지만, 운영 배포판에는 DSN이 없어 꺼져 있습니다(2026-12-15 운영 사이트에서 확인).
- **앱 출시 (Capacitor 8)**: Android · iOS 프로젝트(`com.bareun.restaurant`)를 만들어 둔 단계입니다.

## ▶️ 실행 방법

```bash
npm install
npm run dev
npm run check   # 코드 검사, 테스트, 빌드 (PR에서 자동으로 도는 것과 같음)
```

프로젝트 루트에 `.env.local`을 만들고 아래 값을 넣습니다. 실제 값은 저장소에 올리지 않습니다(`.gitignore`에 있음).

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_OAUTH_REDIRECT_URL=

# 선택: 푸시 알림 · Sentry를 켤 때만
VITE_VAPID_PUBLIC_KEY=
VITE_SENTRY_DSN=

# AI 채팅. 운영 빌드는 .env.production에서 true. 급히 끌 때는 Vercel에 false로 넣고 다시 배포
VITE_AI_CHAT_ENABLED=

# 이용 분석을 기록할 주소. 운영 빌드는 .env.production에 있음. 끌 때는 Vercel에 off로 넣고 다시 배포
VITE_USAGE_HOST=
# 이용 기록을 시작하는 날이자 처리방침 시행일(한국 시간). 그 전에는 미리 알리기만 함
VITE_USAGE_START=
```

Edge Function이 쓰는 키는 Supabase Edge Function의 비밀 값(Secrets)에 넣습니다.

- `send-push`, `monitor`: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`. 선택: `SLACK_WEBHOOK_URL`(슬랙 웹훅 주소. 넣으면 모니터링 알림이 그 채널로도 감), `SLACK_DAILY_WEBHOOK_URL`(아침 요약을 받을 채널의 웹훅 주소. 없으면 요약도 같은 채널로 감)
- `market-prices`: `DATA_GO_KR_KEY` (공공데이터포털)
- `bus`: `DATA_GO_KR_KEY`. 공공데이터포털에서 15098534, 15098530, 15098533(국토교통부)과 15000303, 15000332(서울)의 활용신청이 필요합니다. 서울 자료는 해외에서 부르면 답하지 않아 앱이 서울 리전을 골라 부릅니다. 강릉, 동해, 삼척처럼 자료가 없는 도시도 있습니다
- `ai-chat`: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` (Cloudflare Workers AI 무료 요금제). 선택: `AI_CHAT_USER_DAILY_LIMIT`(기본 20), `AI_CHAT_TOTAL_DAILY_LIMIT`(기본 150)

AI 채팅을 켜는 순서: `supabase/sql/ai_chat.sql` 실행, 비밀 값 등록, `ai-chat` 배포, 주소 뒤에 `?ai-test=1`을 붙여 그 탭에서만 시험, `VITE_AI_CHAT_ENABLED=true`로 다시 배포(`.env.production`). 규칙 시험은 `npm test`로 돌립니다. 병, 약, 증상 질문에 답하는 경계선은 `guard.js`에 있고, 놓친 질문은 `guard.questions.js`에 더합니다.

광고(구글 애드센스)를 켜는 순서:

1. 주소 뒤에 `?sponsor-test=1`을 붙이면 그 탭에서만 광고 자리가 빈 칸으로 보입니다.
2. 애드센스에 가입해 `.env.production`의 `VITE_SPONSOR_CLIENT`에 게시자 번호를 넣고 배포한 뒤, 사이트 확인과 검토를 요청합니다.
3. 애드센스의 차단 관리에서 민감한 카테고리(체중 감량, 의약품 · 보조제, 미용 시술, 데이팅, 성적인 내용, 선정적인 광고, 일확천금, 대출, 소셜 카지노)를 차단하고, 주류와 도박은 꺼진 상태로 둡니다. **자동 광고는 끕니다.** 켜면 지도와 채팅에도 광고가 나옵니다.
4. 승인되면 반응형 디스플레이 광고 단위를 2개 만들어 **Cloudflare의 빌드 변수**(Settings > Build)에 `VITE_SPONSOR_SLOT_LIST`, `VITE_SPONSOR_SLOT_DETAIL`로 넣고, `VITE_SPONSOR_START`에 7일 뒤 이후의 시작일(`2027-01-15` 형식)을 넣어 다시 빌드합니다. Vercel에서 빌드하면 이 값들이 저절로 꺼집니다(`vite.config.js`). 개인정보 처리방침에는 바로 나오고 광고는 시작일부터 나옵니다.
5. 시작일이 되면 비회원 화면이 구글 광고를 허용하는 보안 정책으로 열립니다(`cloudflare/worker.js`가 알아서 합니다). 구글은 주소 허용 목록을 지원하지 않고 [nonce와 strict-dynamic 방식](https://support.google.com/adsense/answer/16283098)만 지원합니다. 회원 화면은 `vercel.json`의 엄격한 정책을 그대로 씁니다. 켜기 전에는 `/sponsor-check` 주소로 정책이 제대로 나가는지 볼 수 있습니다.

Cloudflare Workers 배포 및 SEO 확인 (운영·검증 기준 환경: Cloudflare Workers).

1. Cloudflare Workers에 저장소를 연결하고 빌드에서 `WORKERS_CI=1`을 설정합니다. 로컬 검사는 `WORKERS_CI=1 npm run check`, 배포 명령은 `npx wrangler deploy`입니다. 배포 설정은 `wrangler.jsonc`에 있고, 보안 헤더와 봇 차단 규칙은 `vercel.json`을 공유합니다(`cloudflare/rules.js`). `VITE_SUPABASE_URL`과 `VITE_SUPABASE_ANON_KEY`도 빌드 변수로 설정합니다.
2. Cloudflare 빌드는 처리방침의 호스팅 수탁자를 Cloudflare로 표시합니다. 빌드 후 `/`, `/intro`, `/help`, `/privacy`, `/terms`, `/abroad`, `/guide`와 `src/domains/guide/guideData.js`의 각 글이 `dist/`에 정적 프리렌더링되고 `dist/sitemap.xml`이 생성됩니다. 식당 상세(`/r/:storeId`)와 회원·투표 등 기능 경로는 1단계 사이트맵에서 제외합니다.
3. 배포 후 `/robots.txt`, `/sitemap.xml`, `/ads.txt`와 공개 페이지를 확인합니다. Cloudflare 설정은 Bot Fight Mode, Rocket Loader, 자동 `robots.txt` 관리가 저장소의 봇·콘텐츠 정책을 덮어쓰지 않도록 점검합니다. 정적 파일과 프리렌더 페이지는 Worker가 우선 서빙하고, 없는 `.txt`·`.xml` 파일은 앱 셸 대신 404를 반환합니다. 규칙 테스트: `node --test cloudflare/worker.test.js`.

### SEO·애드센스 공개 페이지 개편 기록

**반영 이유:** 애드센스 심사와 검색엔진 검토에서 공개 페이지를 안정적으로 읽을 수 있도록, Cloudflare Workers 기준으로 크롤러 허용 규칙, 공개 법률 문서, 가이드 문서, 정적 프리렌더링과 사이트맵을 서버 단위까지 맞췄습니다. `/r/:storeId`와 회원 전용 경로는 1단계 공개 대상과 분리하고, 약관 동의처럼 가입 시 필요한 화면은 공개 약관과 혼동되지 않도록 별도 경로로 관리합니다.

**반영된 기능:**
- `public/robots.txt`에 Googlebot 계열과 애드센스 크롤러 허용 규칙을 추가하고, `https://bareun-restaurant.shop/sitemap.xml`을 등록했습니다.
- `src/sw.js`와 `src/core/security/navigationDenylist.js`에서 `robots.txt`, `sitemap.xml`, `ads.txt`, 공개 프리렌더 라우트를 내비게이션 앱 셸 폴백에서 제외했습니다.
- `src/app/router.jsx`에 공개 `/intro`, `/help`, `/privacy`, `/terms`, `/guide`, `/guide/:slug`를 구성하고 온보딩 약관은 `/onboarding/terms`로 이동했습니다.
- `src/domains/legal/PublicLegal.jsx`, `src/shared/legal/termsContent.data.js`, `src/shared/legal/termsContent.js`, `src/shared/legal/dataSources.js`로 공개 이용약관·개인정보처리방침과 기존 온보딩 문서를 분리해 재사용하도록 구성했습니다.
- `src/domains/guide/guideData.js`에 가이드 총 12편을 수록했습니다. 각 가이드의 `paragraphs`, `bullets`, `table`, `relatedLinks`는 React 페이지와 프리렌더 모두에서 의미 있는 HTML로 출력합니다.
- `src/domains/guide/pages/`, `src/domains/guide/guide.css`, `src/domains/restaurant/pages/Home.jsx`에 가이드 목록·상세 화면과 크롤러 탐색용 푸터를 추가했습니다.
- `tools/seo/prerender.js`가 `/`, `/intro`, `/help`, `/privacy`, `/terms`, `/abroad`, `/guide`, 가이드 상세 12개를 프리렌더링하고 `dist/sitemap.xml`에 총 19개 공개 URL을 생성합니다. 식당 상세와 인증·투표 경로는 제외합니다.
- `cloudflare/worker.js`와 `src/core/security/guestPage.js`는 프리렌더 HTML을 정적 자산에서 먼저 찾고, 누락된 `.txt`·`.xml` 요청은 앱 셸로 대체하지 않고 `404`로 반환하도록 처리했습니다.

**주요 수정 위치:**
- 크롤링·라우팅: `public/robots.txt`, `src/sw.js`, `src/core/security/navigationDenylist.js`, `src/app/router.jsx`
- 공개 법률·가이드: `src/domains/legal/`, `src/domains/guide/`, `src/shared/legal/termsContent.js`, `src/shared/legal/termsContent.data.js`
- Worker·프리렌더: `cloudflare/worker.js`, `src/core/security/guestPage.js`, `tools/seo/prerender.js`
- 검증: `cloudflare/worker.test.js`, `src/core/security/navigationDenylist.test.js`, `tools/seo/prerender.test.js`, `tests/ui/member.spec.js`

**검증 기록:** `WORKERS_CI=1 npm run check`로 lint와 전체 테스트를 실행해 326개 테스트가 모두 통과하고 19개 공개 페이지를 프리렌더링했습니다. 생성된 sitemap은 가이드 상세 12개를 포함하며 `/r/:storeId`, `/today`, `/pick/:id`, `/menu`, `/local`, `/order`, `/onboarding`을 포함하지 않습니다.

회원에게 쿠팡 상품을 보여 주는 순서: 쿠팡 파트너스에 가입하고 앱에 링크를 넣어도 되는지 약관을 확인한 뒤, `src/core/config/shop.js`에 상품과 파트너스 링크를, Cloudflare의 빌드 변수 `VITE_SHOP_START`에 7일 뒤 이후의 시작일을 넣어 배포합니다. 상품은 모든 회원에게 똑같이 나옵니다. 건강 정보로 상품을 고르거나 효능을 적지 않습니다.

구글 광고는 로그인하지 않은 사람에게만 나오고, 맞춤이 아닌 광고만 요청합니다. 회원 화면, 설치한 앱, 유럽과 영국 시간대의 기기에는 광고 코드를 싣지 않습니다.

사장님 발주 기록을 켜는 순서: `supabase/sql/admin_tools.sql` 다음에 `supabase/sql/owner_orders.sql`, `supabase/sql/concurrent_actions.sql`, `supabase/sql/supply_places.sql`을 차례로 실행한 뒤 앱을 배포합니다. 산 곳은 1kg, 1L, 1개 가격으로 바꿔 곳마다 가장 최근에 산 가격끼리만 견주고, 오래된 가격은 뺍니다(`src/domains/owner/lib/places.js`). 도매 시세는 따로 켭니다. [공공데이터포털](https://www.data.go.kr/data/15141809/openapi.do)에서 활용신청을 하고, 일반 인증키를 Edge Function 비밀 값 `DATA_GO_KR_KEY`에 넣고, `market-prices` 함수를 배포한 다음, SQL 파일 끝의 예약 작업을 실행합니다. 시세가 없으면 화면에 '준비하고 있어요'라고 나옵니다. 사장님에게 보이는 상품은 `src/core/config/shop.js`의 `OWNER_PRODUCTS`에 넣고, 회원 상품과 같은 시작일부터 나옵니다. 규칙 시험: `node --test src/domains/owner/lib/supply.test.js src/domains/owner/lib/places.test.js supabase/functions/market-prices/logic.test.js`

사장님 라운지의 오늘 영업 · 소식 · 챙길 날짜 · 메뉴 노트를 켜는 순서: `supabase/sql/owner_orders.sql` 다음에 `supabase/sql/owner_desk.sql`을 실행한 뒤 앱을 배포합니다. 챙길 날짜는 DB의 예약 작업이 매일 오전 9시 10분에 확인해 앱 안 알림으로 보냅니다. 규칙 시험: `node --test src/domains/owner/lib/desk.test.js`

지역별 보기를 켜는 순서: `supabase/sql/concurrent_actions.sql` 다음에 `supabase/sql/store_regions.sql`을 실행한 뒤 앱을 배포합니다. 새 식당을 넣을 때는 `province`와 `sigungu`를 정식 이름으로 채웁니다(비우면 주소에서 구하고, 구하지 못하면 앱에 나오지 않습니다). 규칙 시험: `node --test src/domains/restaurant/lib/regions.test.js`. 홈 지도의 길과 건물은 제주, 수도권, 서남권, 영남권, 강원권 자료로 전국을 덮습니다(`src/domains/restaurant/map/areas.js`). 지도 자료를 새 판으로 바꾸거나 범위를 고칠 때는 `tools/map/README.md`를 따릅니다.

이용 분석을 켜는 순서: `supabase/sql/usage_stats.sql`을 실행하고, `VITE_USAGE_START`를 배포일에서 7일 이상 뒤로 맞춘 뒤 배포합니다. 먼저 배포하면 방문은 기록되지 않고 관리자 화면에 오류 안내가 나옵니다. 나머지 관리자 통계는 `supabase/sql/admin_stats.sql`을 이어서 실행하고 `ai-chat` 함수를 다시 배포해야 나옵니다. 앱 밖의 숫자(문의, Meta 광고비)는 `external_daily` 표에 하루 한 줄씩 넣으면 '연결 전' 대신 나옵니다. 문의 완료 건수는 앱에서 문의를 보내면 저절로 쌓입니다.

모니터링(`/admin/status`)을 켜는 순서: `supabase/sql/monitoring.sql`을 실행하고 `monitor` 함수를 배포한 뒤 앱을 배포합니다. DB의 예약 작업이 5분마다 `monitor` 함수를 불러 사이트, 식당 정보, 로그인, AI 채팅을 점검하고, 문제가 생기거나 풀리면 알림을 켠 관리자 기기와 슬랙(`SLACK_WEBHOOK_URL`이 있을 때)으로 알립니다. 알림 글은 `supabase/functions/_shared/alerts.js`에 있고, 지금 움직여야 하는 문제(사이트, 식당 정보, 로그인, 앱 오류)만 휴대폰을 울리고 나머지는 글만 남깁니다. 아침 요약(`_shared/daily.js`)은 `monitor` 함수를 배포한 뒤 `supabase/sql/slack_summary.sql`을 실행하면 매일 오전 9시에 옵니다. `supabase/sql/data_watch.sql`은 식당 자료가 제때 들어오는지, 예약 작업이 도는지, 손님이 갑자기 줄지 않았는지를 매일 살펴보고 모니터링 화면과 아침 요약에 넣습니다 (`monitor`와 `send-push` 함수를 배포한 뒤, 앱을 배포하기 전에 실행). 시험은 `node --test supabase/functions/_shared/*.test.js`로 돌립니다. DB가 통째로 멈춘 경우는 `.github/workflows/uptime.yml`이 30분마다 바깥에서 확인하고, 실패하면 GitHub가 이메일을 보냅니다. 앱 오류와 속도는 이용 기록과 같은 날(`VITE_USAGE_START`)부터 모읍니다.

문제 예측(`/admin/risks`)은 `supabase/sql/risk_forecast.sql`을 실행한 뒤 앱을 배포합니다. DB는 숫자만 세고, 무료 요금제의 한도와 어림에 쓴 값(방문 한 번에 받는 자료 등)은 `src/domains/admin/lib/risks.js`에 있습니다. 요금제나 호스팅을 바꾸거나 첫 화면이 받는 양이 달라지면 그 값도 고칩니다.

식당 저장과 밥도장(`/stamps`)을 켜는 순서: `supabase/sql/admin_tools.sql` 다음에 `supabase/sql/member_stamps.sql`, `supabase/sql/stamp_goals.sql`을 차례로 실행한 뒤 앱을 배포합니다. 등급과 이번 달 목표는 다녀온 기록에서 세며, 규칙 시험은 `node --test src/domains/stamps/lib/stamps.test.js`로 돌립니다. 먼저 배포하면 가게 상세와 내 밥도장에 '불러오지 못했어요'가 나옵니다. 저장한 식당의 인증, 영업시간, 공개 여부가 바뀌면 DB의 예약 작업이 매일 오전 9시에 앱 안 알림을 만듭니다(휴대폰 푸시는 아직 보내지 않습니다).

밥 일기(`/diary`)를 켜는 순서: `supabase/sql/stamp_goals.sql` 다음에 `supabase/sql/visit_diary.sql`을 실행한 뒤 앱을 배포합니다. 먼저 배포하면 밥 일기 화면이 오류 안내를 내고 한 줄이 저장되지 않습니다. 느낌과 메모는 다녀온 기록과 같은 줄에 있어 기록을 지우거나 탈퇴하면 함께 지워집니다.

동네 손맛(`/local`, 손님 추천 식당과 백년가게)을 켜는 순서: `supabase/sql/stamp_goals.sql` 다음에 `supabase/sql/local_picks.sql`을 실행하고 앱을 배포한 뒤, 관리자 화면의 '손님 추천'에서 영업 중인 식당 자료(JSON)를 올립니다. 먼저 배포하면 홈은 그대로이고 동네 손맛 화면만 오류 안내를 냅니다. 인증 식당과 표를 따로 써서 지도, 목록, AI 채팅에는 나오지 않습니다. 가입한 지 7일이 지난 회원 3명의 추천(백년가게는 지정)과 행정처분 조회를 거쳐야 소개되고, 추천 수는 순서에 영향을 주지 않습니다. 규칙 시험은 `node --test src/domains/local/lib/local.test.js`로 돌립니다.

동네 손맛의 행정처분 조회와 소개를 저절로 하는 순서: 식품안전나라에서 [I2500](https://www.foodsafetykorea.go.kr/api/openApiInfo.do?menu_grp=MENU_GRP31&menu_no=661&show_cnt=10&start_idx=1&svc_no=I2500)과 [I2630](https://www.foodsafetykorea.go.kr/api/openApiInfo.do?menu_grp=MENU_GRP31&menu_no=661&show_cnt=10&start_idx=1&svc_no=I2630)을 이용신청하고, 인증키를 Edge Function 비밀 값 `FOODSAFETY_KEY`에 넣고, `check-penalties`를 배포한 뒤 `supabase/sql/store_facts.sql` 다음에 `supabase/sql/local_auto_check.sql`을 실행합니다. 처분이 없고 광고로 의심되지 않으면 바로 소개하고, 소개한 뒤에도 일주일마다 다시 조회해 처분이 나오면 내립니다. 처분이 있거나, 의심되거나, 식약처 자료에서 같은 가게를 찾지 못한 곳만 관리자 화면에 남습니다. 저절로 소개한 식당의 대표 메뉴는 `supabase/sql/local_menu.sql`을 실행한 뒤 관리자 화면 '손님 추천'의 '소개 중'에서 적습니다. 규칙 시험: `node --test supabase/functions/check-penalties/logic.test.js`

밥 일기에 먹은 메뉴와 사진을 남기게 하려면 `supabase/sql/store_photos.sql` 다음에 `supabase/sql/diary_form.sql`을 실행하고, `delete-account` 함수와 앱을 차례로 배포합니다. 사진은 공개하지 않는 보관함(`visit_photos`)에 두고 올린 회원만 볼 수 있습니다.

사장님이 저장하는 값과 서류를 DB에서도 검사하려면 `supabase/sql/local_picks.sql` 다음에 `supabase/sql/owner_input_checks.sql`을 실행하고, 앱과 `delete-account` 함수를 배포합니다. 서류 없이 7일이 지난 가게 연동은 매일 오전 4시 20분에 풀립니다. 전화번호 규칙은 `src/core/security/validators.js`와 DB의 `is_store_phone`이 같아야 합니다. 규칙 시험: `node --test src/core/utils/formatters.test.js`

같은 순간에 누른 승인, 반려, 신청 취소가 어긋나지 않게 하려면 `supabase/sql/owner_input_checks.sql` 다음에 `supabase/sql/concurrent_actions.sql`을 실행합니다. 앱 배포와 순서는 상관없습니다. 가게 신청을 다루는 함수를 새로 만들 때는 `restaurants` 행을 먼저 잠그고 `owner_verifications`를 봅니다.

앱을 거치지 않고 서버를 괴롭히는 요청을 막으려면 이어서 `supabase/sql/abuse_limits.sql`을 실행합니다. 앱 배포와 순서는 상관없습니다. DB 주소로는 `public`에 우리가 만든 함수만 부를 수 있고, 건강 정보는 화면에서 고를 수 있는 질환과 단계만 저장됩니다. 질환을 더하면 DB의 `user_health_diseases_check`도 함께 바꿉니다. 시험: `node --test src/domains/onboarding/lib/healthProfile.test.js`

관리자 2단계 인증과 오래된 로그인 정리를 켜려면 이어서 `supabase/sql/admin_two_step.sql`을 실행하고, 앱과 `send-push` 함수를 배포합니다. 그 뒤 관리자가 `/admin`을 열면 인증 앱을 등록합니다. 관리자는 30분을 쉬거나 8시간이 지나면 번호를 다시 넣고, 사장님은 30일, 회원은 90일 동안 앱을 열지 않으면 로그아웃됩니다(매일 오전 4시 40분). 인증 앱을 모두 잃어버렸을 때 푸는 방법은 SQL 파일 맨 위에 있습니다.

전화번호 신고를 저절로 처리하려면 `supabase/sql/concurrent_actions.sql` 다음에 `supabase/sql/phone_reports.sql`을 실행한 뒤 앱을 배포합니다. '전화번호가 달라요'나 '전화번호를 지워 주세요' 신고가 오면 번호를 바로 가리고, 관리자가 신고 · 문의에서 한 번 눌러 고치거나 되돌립니다. 사장님이 연결된 가게와 관리자가 확인한 번호는 가리지 않으며, 저절로 가리는 것은 하루 10곳까지입니다. 규칙 시험: `node --test src/domains/support/lib/feedback.test.js`

오늘 여기 어때요(`/today`)와 같이 고르기(`/pick/:id`)를 켜는 순서: `supabase/sql/concurrent_actions.sql` 다음에 `supabase/sql/group_picks.sql`을 실행한 뒤 앱을 배포합니다. 먼저 배포하면 식당 뽑기는 되고 투표 만들기만 오류 안내를 냅니다. 어느 식당인지는 링크의 `#` 뒤에만 있고 서버로 보내지 않습니다. '내 주변'에서 고른 식당 번호로 위치가 드러나지 않게 하는 규칙이니, 번호를 DB나 요청에 넣지 마세요. 메뉴 투표도 같은 DB 함수를 쓰고 음식은 `#` 뒤에만 둡니다. 규칙 시험: `node --test src/domains/picks/lib/picks.test.js`

관리자가 개인정보를 열어 본 기록(접속기록)을 남기려면 `supabase/sql/data_watch.sql` 다음에 `supabase/sql/access_log.sql`을 실행하고, 바로 이어서 앱과 `monitor` 함수를 배포합니다. 관리자도 `profiles`와 `owner_verifications`를 바로 읽지 못하고 기록을 남기는 함수로만 읽으므로, 개인정보를 보여 주는 관리자 화면을 새로 만들 때는 함수 안에서 `record_access`를 부릅니다. 기록은 2년 동안 고치거나 지울 수 없고 `/admin/security?view=access`에서 점검합니다. Supabase 대시보드나 SQL로 직접 본 것은 남지 않습니다.

보안 자동 점검을 켜려면 `supabase/sql/access_log.sql` 다음에 `supabase/sql/security_watch.sql`을 실행하고, `monitor` 함수와 앱을 배포합니다. `monitor`가 5분마다 `security_sweep`을 불러 처음 보는 곳의 관리자 접속, 관리자 계정과 인증 기기의 변화, 새로 열린 표 · 기능 · 파일 보관함, 꺼진 보호 장치를 찾아 슬랙과 휴대폰으로 알리고, `/admin/security`에서 확인합니다. **DB를 바꾸는 SQL 파일은 `commit` 앞에서 `select public.accept_security();`를 불러** 일부러 바꾼 것을 알려 줍니다. 빠뜨리면 알림이 한 번 옵니다.

관리자 도구를 켜는 순서: `supabase/sql/monitoring.sql` 다음에 `supabase/sql/admin_tools.sql`을 실행한 뒤 앱을 배포합니다. 먼저 배포하면 홈은 그대로 나오지만 신고와 관리자 도구가 오류 안내를 냅니다. 기능을 끄는 스위치는 화면뿐 아니라 DB 함수도 막습니다.

사장님 서류의 국세청 조회를 저절로 하려면 `check-business` 함수를 다시 배포한 뒤(`verify_jwt = false`) `supabase/sql/security_watch.sql` 다음에 `supabase/sql/admin_auto_checks.sql`을 실행하고 앱을 배포합니다. 10분마다 새로 들어온 서류만 묻고, 승인과 반려는 관리자가 정합니다.

홈의 음식 종류와 개인 식당 · 체인점 구분을 켜려면 `supabase/sql/admin_sessions.sql` 다음에 `supabase/sql/store_kinds.sql`을 실행합니다. **앱보다 DB가 먼저입니다**(앱이 새 칸 `food_kind`, `store_kind`를 읽습니다). 그 뒤로는 매일 밤 11시 50분에 새 식당까지 다시 나눕니다. 공정거래위원회 가맹정보(data.go.kr 15125467)를 쓰려면 `chain-brands`를 배포해 한 번 부르고, SQL 파일 끝의 월 1회 예약을 켭니다. 잘못 나뉜 가게는 `store_brands`에 그 이름을 적어 고칩니다(개인 식당이면 `chain = false`). 규칙 시험: `node --test supabase/functions/chain-brands/logic.test.js`

공공 자료의 대표 메뉴 · 가격 · 영업시간을 식당에 붙이려면 `supabase/sql/admin_auto_checks.sql` 다음에 `supabase/sql/store_facts.sql`을 실행하고, `select public.fill_store_facts();`로 한 번 채웁니다. 그 뒤로는 매일 밤 11시 30분에 새로 모인 것만 채웁니다. 자료는 수집 저장소가 `pipeline_candidates`에 모아 둔 것이고, 사장님이나 관리자가 적은 값이 늘 먼저입니다. 사장님이 내려 달라고 하면 `store_facts`의 `off`를 켭니다. 앱과 어느 쪽을 먼저 해도 됩니다.

손님이 메뉴와 가격을 알려 주게 하려면 앱을 배포하기 전에 `supabase/sql/admin_sessions.sql` 다음에 `supabase/sql/menu_tips.sql`을 실행합니다. 한 사람만 알려 준 가격에는 '확인 전'이 붙고, 두 사람이 같은 가격을 알려 주면 사라집니다. 틀렸거나 장난인 것은 관리자 화면 '신고 · 문의'의 맨 아래나 식당 관리에서 숨깁니다. 장난이 몰리면 '메뉴와 가격 받기'를 끕니다.

홈의 지역 목록을 빠르게 하려면 `supabase/sql/region_cache.sql`을 `supabase/sql/store_facts.sql` 다음에 실행합니다. 지역별 식당 수를 10분마다 세어 두고 앱은 그 값을 읽으므로, 식당을 넣거나 숨기면 지역 목록의 숫자는 늦어도 10분 뒤에 바뀝니다. 바로 바꾸려면 `select public.refresh_regions();`를 실행합니다.

전국 검색을 빠르게 하려면 `supabase/sql/friend_log.sql` 다음에 `supabase/sql/search_speed.sql`을 실행한 뒤 앱을 배포합니다. **앱보다 DB가 먼저입니다**(앱이 새 함수 `search_stores`를 부릅니다). 전국에서 찾을 때만 이 함수를 쓰고, 지역 안에서 찾을 때는 그 지역의 식당만 읽습니다. 함수가 찾는 칸은 `src/domains/restaurant/lib/search.js`의 `searchColumns`와, 주는 칸은 `RESTAURANT_PUBLIC_COLUMNS`와 같아야 합니다. 이때부터 지역별 식당 수는 식당이 달라졌을 때만 다시 셉니다.

관리자 보안 화면의 "로그인한 곳"은 `supabase/sql/admin_sessions.sql`을 먼저 실행하고 앱을 배포합니다. 순서가 바뀌면 목록만 비고, 모두 로그아웃은 그대로 쓸 수 있습니다.

관리자 "회원" 화면(글쓰기 멈추기)과 신고 · 문의 찾기는 `supabase/sql/menu_tips.sql` 다음에 `supabase/sql/member_control.sql`을 실행하고 앱을 배포합니다. 앱이 먼저면 회원 화면과 신고 · 문의 목록이 열리지 않습니다.

### 가게 물건 거래 켜기

사장님끼리 가게 물건을 거래하는 게시판은 꺼 두었습니다. 이용 규칙(`src/shared/legal/marketRules.js`)과 처리방침을 확정하고, 통신판매업 신고가 필요한지 확인한 뒤에 켭니다.

1. `supabase/sql/owner_market.sql`을 실행합니다. 실행해도 닫힌 채로 있습니다.
2. `market-photos` 함수를 배포하고, SQL 파일 아래쪽에 적힌 예약을 실행합니다. 보관 기간이 지난 사진 파일을 지웁니다.
3. `.env.production`에 `VITE_OWNER_MARKET=true`를 넣고 배포합니다. 메뉴와 처리방침 항목이 함께 나옵니다.
4. 관리자 > 가게 물건 거래에서 게시판을 엽니다. 급히 닫을 때도 여기서 닫습니다.

### 사장님 이야기 켜기

사장님끼리 별명으로 글을 나누는 게시판은 꺼 두었습니다. 이용 규칙(`src/shared/legal/talkRules.js`)과 처리방침을 확정하고, 신고를 볼 사람을 정한 뒤에 켭니다.

1. `supabase/sql/owner_talk.sql`을 `supabase/sql/owner_market.sql` 다음에 실행합니다. 실행해도 닫힌 채로 있습니다. 이어서 `supabase/sql/talk_check.sql`을 실행합니다.
2. `.env.production`에 `VITE_OWNER_TALK=true`를 넣고 배포합니다. 메뉴와 처리방침 항목이 함께 나옵니다.
3. 관리자 > 사장님 이야기에서 읽을거리를 올리고 게시판을 엽니다. 처음에는 모든 글과 댓글을 운영자가 확인한 뒤에 보이며, 사람이 늘면 같은 화면에서 끕니다. 급히 닫을 때도 여기서 닫습니다.

자동 확인에 쓰는 말은 `src/domains/owner/lib/talk.js`와 `talk_check.sql`에 똑같이 적습니다. 다르면 `npm test`가 알려 줍니다.

### 사장님 소식과 팔로우 켜기

손님이 사장님을 팔로우하고 새 소식을 모아 보는 기능은 꺼 두었습니다. 켜기 전에는 지금의 가게 소식이 그대로 보입니다. 처리방침 항목을 확정한 뒤에 켭니다.

1. `supabase/sql/owner_feed.sql`을 실행합니다. 스위치가 꺼진 채로 들어갑니다.
2. `market-photos` 함수를 다시 배포합니다. 소식을 지우면 남는 사진 파일도 함께 지웁니다. 예약은 가게 물건 거래의 것을 같이 씁니다.
3. `.env.production`에 `VITE_OWNER_FEED=true`를 넣고 배포합니다. 처리방침 항목이 함께 나옵니다.
4. 관리자 > 공지 · 기능에서 "사장님 소식과 팔로우"를 켭니다. 급히 끌 때도 여기서 끕니다.

- 누가 팔로우했는지는 본인만 봅니다. 사장님에게는 수만 보입니다.
- 회원이 "사람이 허락 없이 찍힌 사진"으로 신고하면 소식을 바로 가립니다. 관리자가 식당 관리에서 보고 다시 보이게 하면, 그 소식은 신고만으로는 다시 가려지지 않습니다.
- 휴대폰 알림은 보내지 않습니다. 보내려면 광고 수신 동의를 따로 받아야 합니다.

### 친구와 채팅 켜기

링크로 초대한 친구끼리 식당과 글을 주고받는 기능입니다. 지금은 2번까지 했고, 손님에게는 보이지 않습니다. 이용 규칙과 처리방침(`src/shared/legal/termsContent.js`의 `FRIENDS`)을 확정하고, 신고를 볼 사람을 정한 뒤에 켭니다.

1. `supabase/sql/friends.sql`과 `supabase/sql/friend_log.sql`을 차례로 실행합니다. 실행해도 닫힌 채로 있습니다.
2. `.env.production`에 `VITE_FRIENDS=true`를 넣고 배포합니다. 처리방침 항목이 나옵니다. 메뉴는 3번까지 해야 보입니다.
3. 관리자 > 친구와 채팅에서 친구를 엽니다. 이때는 식당만 주고받습니다.
4. 같은 화면에서 채팅을 엽니다. 급히 닫을 때도 여기서 닫습니다. 채팅만 닫으면 친구와 식당 보내기는 남습니다.

관리자는 대화를 읽을 수 없습니다. 회원이 신고하면서 고른 메시지만 보이고, 본 기록이 남습니다.

초대하거나 보낸 때와 IP는 통신비밀보호법 시행령 제41조에 따라 `friend_log`에 3개월 남습니다. 앱에서 읽는 화면은 없으며, 법원의 허가서 등 법에서 정한 요청이 왔을 때만 꺼냅니다.

### 화면 자동 시험

`npm run test:ui`는 앱을 빌드해 비회원, 회원, 사장님, 관리자의 주요 화면을 휴대폰과 PC 크기로 눌러 봅니다. PR마다 저절로 돌고, 실패하면 합칠 수 없습니다. 운영 서버에는 연결하지 않고 `tests/ui/app.js`의 시험용 답을 씁니다. 처음 한 번은 `npx playwright install chromium`이 필요합니다.

- 앱이 새 서버 기능을 부르면 `tests/ui/app.js`에 답을 더합니다. 빠뜨리면 시험이 그 이름을 알려 줍니다.
- 화면 오류가 나거나 내용이 옆으로 넘쳐도 실패합니다.
- 카카오와 구글 로그인, 인증 번호 확인, 푸시 알림은 이 시험으로 확인할 수 없습니다.

### 권한 자동 시험

PR마다 빈 Postgres에 운영과 같은 구조를 만들고, 비회원 · 회원 · 사장님 · 관리자로 직접 요청해 봅니다. 남의 건강 정보나 서류가 보이거나, 확인 없이 부를 수 있는 관리자 기능이 생기면 PR을 합칠 수 없습니다. 이름이 `admin_`으로 시작하는 함수는 저절로 시험합니다.

- **SQL 파일을 새로 만들면** `supabase/tests/order.txt` 맨 아래(`# schema.sql에 이미` 줄 위)에 이름을 더합니다.
- **열린 권한이 바뀌면** `npm run test:db -- --update`로 `supabase/tests/permissions.txt`를 새로 적습니다. PR에서 이 파일의 바뀐 줄이 곧 새로 열리거나 닫힌 것입니다.
- **새 규칙을 만들면** `supabase/tests/roles.sql`에 막혀야 하는 일을 한 줄씩 더합니다.
- `schema.sql`은 2026년 12월 23일 운영 DB의 구조이고 데이터는 없습니다. 그때 이미 들어 있던 SQL 파일을 고친 것은 시험하지 못하므로, 고칠 때는 새 파일을 만듭니다.
- 직접 돌리려면 Postgres 16과 PostGIS, pgvector, pg_cron이 필요합니다. 준비하는 명령은 `.github/workflows/ci.yml`에 있습니다.

## 🎨 디자인

색 · 글씨 · 모양 · 움직임의 규칙과, 디자인을 바꾸는 PR끼리 충돌하지 않게 일하는 방법은 [`docs/DESIGN.md`](docs/DESIGN.md)에 있습니다. 값은 `src/shared/ui/tokens.css` 한 곳에만 두고, 화면 CSS에는 토큰 이름만 씁니다.

## 🌐 언어

기본은 한국어이고, 한국어, 영어, 중국어 간체, 중국어 번체, 일본어, 베트남어가 있습니다. 처음 열면 휴대폰이나 브라우저에 맞춰 둔 언어로 시작하고(없는 언어면 영어, 검색 로봇에게는 한국어), 앱 소개 · 홈 머리말 · 로그인 화면의 언어 단추와 마이페이지에서 바꿀 수 있습니다. 한국어로 연 앱 소개에는 '외국인이신가요?' 칸이 있어 바로 언어를 고를 수 있습니다. 직접 고른 언어는 그 기기에만 기억합니다. 언어 자료는 고른 사람만 받습니다. 사장님과 관리자 화면은 한국어만 있습니다.

- 화면 글자는 한국어로 쓰고 `tr('…')`이나 `rich('…')`로 감싼 뒤 `src/core/i18n/`의 언어 폴더(`en`, `zh-CN`, `zh-TW`, `ja`, `vi`)마다 `messages.js`에 번역을 적습니다. 약관은 `legal.js`입니다. 빠진 번역은 한국어로 보이고, `node --test src/core/i18n/i18n.test.js`가 찾아 줍니다.
- 식당, 메뉴, 동네, 지도 이름은 DB와 지도 자료를 그대로 두고 화면에 그릴 때 `en/names.js`가 바꿉니다. 체인점의 영어 이름과 음식 이름도 여기에 더합니다. 식당 이름은 고유한 말은 소리 나는 대로, 음식과 가게 종류는 뜻으로 옮기고(순희네흑돼지 → Sunhuine Black Pork), 붙여 쓴 이름이 길게 나오면 `SPACED`에 띄어 쓸 자리를 적습니다.
- 중국어, 일본어, 베트남어의 이름은 `src/core/i18n/names.js`가 같은 방법으로 만듭니다. 낱말은 언어마다 `words.js`에, 한자 지명은 `places.js`에 더합니다. 체인점과 띄어 쓸 자리는 `en/names.js`를 함께 씁니다.
- AI 답변은 `supabase/functions/ai-chat/`에서 정합니다. 정해 둔 문구는 `languages.js`, 질문에서 음식과 동네를 알아듣는 말은 `keywords.js`, 건강·응급 질문을 알아듣는 말은 `guard.words.js`(한국어와 영어는 `guard.js`)입니다. 고치면 함수를 다시 배포해야 합니다.
- 언어를 더하려면 `src/core/i18n/index.js`의 `LANGUAGES`에 한 줄, 그 언어 폴더, `ai-chat`의 파일 세 개를 더합니다. 빠진 것은 `i18n.test.js`와 `logic.test.js`가 알려 줍니다.
- 외국인 화면에서 먼저 보이는 음식, 식당 예절, 주문 문장은 언어마다 다릅니다. 내용과 근거는 `src/domains/foreign/lib/culture.js` 한 곳에 있습니다.
- 관리자 공지와 알림 내용은 적은 언어 그대로 나옵니다.

## 📌 알려진 한계

- **일시 휴업은 자동으로 알 수 없습니다**: 공공데이터로는 폐업만 판정할 수 있어, 일시 휴업은 사장님이나 관리자가 직접 바꿔야 합니다.
- **일반음식점은 일부만 수집합니다**: 전국 229만 건 전체가 아니라, 실행 한 번에 일부(제주 약 205건)만 가져옵니다.
- **관광정보는 하루 1,000건 한도가 있습니다**: 그래서 체크포인트로 나눠 이어서 수집합니다.

---

이 README는 이 저장소와 데이터 수집 저장소의 코드 · 커밋 · GitHub 배포 기록, 2026-12-15 운영 사이트에서 확인한 내용으로 썼고, 2026-12-25까지의 코드와 커밋으로 다시 맞췄습니다. '왜 만들었나'와 개발 과정 중 커밋에 남지 않은 날짜(07-20 ~ 07-27, 08-06)는 개발 일지(Notion) 기록이고, 푸시 알림이 완성 전이라는 것은 개발자 확인입니다.
