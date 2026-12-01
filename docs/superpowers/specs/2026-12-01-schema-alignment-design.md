# 스키마 정렬 설계 — 앱 스키마 기준 (A안)

- 작성일: 2026-12-01
- 대상: `bareun-app-prod` (zggkajpndvzhqfyvhuwo), 프론트(`bareun-app`), 파이프라인(`app/python`)
- 상태: **초안 — 승인 대기**

## 1. 왜 하는가

앱·파이프라인·DB가 서로 다른 스키마를 보고 있어서
(1) 배포 앱의 지역 목록·지도 조회가 `sigungu` 컬럼이 없어 실패하고,
(2) 파이프라인은 prod에 아무것도 적재하지 못한다.
prod에는 실제 가게 657곳·회원 3명·사장님 연동 1건이 있으므로 **데이터를 지우지 않고**,
앱이 이미 쓰는 컬럼 체계(`si / sigungu / emd / road_name / lot_num`, `certs` 쉼표 문자열)로 셋을 맞춘다.
이후 기능(지도 간이정보·찜·좌표 로직)은 이 스키마 위에서 만든다.

## 2. 목표 / 비목표 / 반(反)목표

**배경 (사용자 확인, 2026-12-01)**
- 008은 **전국 확장**을 위해 만들던 스키마였다.
- 7차원 카테고리 태그는 **사용자 기호에 맞춘 추천**을 위해 넣던 것이다.
→ 컬럼 *이름*은 앱 기준(A)으로 하되, 008이 담으려던 **내용(전국 데이터·태그·사진·영업정보)은 모두 흡수**한다.

**목표**
1. prod에 비파괴 마이그레이션 1개를 적용해 앱 코드가 그대로 동작하게 한다.
2. 파이프라인이 같은 컬럼으로 prod에 upsert할 수 있게 한다.
3. 지역 필터가 실제 데이터 기준으로 동작한다 (시도 → 시군구 → 읍면동) — **전국 17개 시도 데이터가 들어와도 코드 수정 없이 동작**.
4. 사장님이 승인 없이 스스로 노출되는 구멍을 막는다.
5. 008의 확장 컬럼을 앱 이름 체계로 추가한다: 7차원 태그(`text[]` + GIN), `menus`, `photos`, `business_hours`, `hygiene_grade`, `operational_status`, `last_verified_at`.

**008 → 앱 컬럼 대응**

| 008 | 앱 스키마 |
|---|---|
| `province` / `municipality` | `si` / `sigungu` |
| `address_road` / `address_lotnum` | `road_name` / `lot_num` |
| `certs text[]` | `certs text` (쉼표) — 유지 |
| 태그 7종, `menus`, `photos`, `business_hours`, `hygiene_grade`, `operational_status`, `quality_score`, `dedup_key`, `last_verified_at` | 같은 이름으로 추가 |

**비목표** (이번에 안 함 — 컬럼만 준비하고 화면은 각 기능 설계에서)
- 지도 간이정보·사진 화면, 찜, AI 어시스턴트, 예약, 기호 기반 추천 화면
- `certs`를 `text[]`로 바꾸는 것
- dev 프로젝트 동기화 (현재 SQL 연결 시간 초과 — 복구 후 같은 마이그레이션 적용)

**반목표** (이렇게 되면 실패)
- prod 행·회원·심사 데이터 손실
- 파이프라인 재실행이 사장님이 수정한 메뉴·나트륨·연락처를 덮어씀
- 파이프라인 재실행이 기존 657곳을 중복 생성

## 3. 검토한 접근

| 안 | 내용 | 결과 |
|---|---|---|
| **A. 앱 스키마 기준** | prod에 컬럼·RPC 추가, 파이프라인 mapper만 수정 | **채택** — 데이터·앱 코드 보존, 변경 범위 최소 |
| B. 008 스키마로 전환 | `province/municipality`, `certs text[]`, 태그 7종 | 기각 — 앱 조회·등록 전면 수정, 008이 `DROP TABLE`로 시작해 재작성 필요 |
| C. 뷰로 양쪽 이름 노출 | 테이블은 그대로, 뷰에서 별칭 | 기각 — 쓰기(등록·수정·upsert) 경로는 해결 못 함 |

## 4. 설계

### 4.1 DB 마이그레이션 `009_align_app_schema.sql` (prod, 비파괴)

파일 위치: `bareun-app/supabase/migrations/` (프론트 CLI가 prod에 연결돼 있음 → 이 폴더를 스키마 SSOT로 삼는다).
python `infra/supabase/migrations/001~008`은 삭제하지 않고 README에 "폐기·참고용" 표시.

1. **컬럼 추가** (`ADD COLUMN IF NOT EXISTS`)
   - `sigungu text`, `dedup_key text` (+ partial unique index `WHERE dedup_key IS NOT NULL`),
     `data_source text`, `quality_score smallint default 0`,
     `created_at`, `updated_at timestamptz default now()` (+ `set_updated_at` 트리거)
   - 008 흡수: `cuisine_tags, nutrient_tags, cooking_tags, regional_tags, allergen_tags, occasion_tags text[] default '{}'`
     (`ingredient_tags`, `avoid_tags`는 이미 있음) + GIN 인덱스,
     `menus text[]`, `photos jsonb default '[]'`, `business_hours jsonb default '{}'`,
     `hygiene_grade text`, `operational_status text default 'operational'`, `last_verified_at timestamptz`
   - 인덱스: `(si, sigungu, emd)` B-tree (전국 데이터 대비)
2. **백필** (한 트랜잭션)
   - `sigungu = split_part(region,' ',1)` (현재 region 형식 = `시군구 읍면동`)
   - `si` = `road_name` 첫 토큰을 정식 시도명으로 정규화 (현재 전부 `제주특별자치도`)
   - `certs`: `{a,b}` 배열 표기 → `a,b`, 별칭 `나트륨줄이기` → `나트륨 줄이기 실천음식점`
3. **region 자동 계산 트리거**: `region = btrim(sigungu || ' ' || emd)` (현재 형식 유지)
4. **`get_nearby_restaurants` 재정의**: 기존 시그니처 DROP 후 `p_sigungu` 추가,
   반환에 `sigungu, region, avoid_tags` 추가. 실행 권한은 `authenticated`만.
5. **`list_region_options()` RPC 신설**: 공개 가게 기준 `si, sigungu, emd, count` —
   앱 지역 드롭다운을 실제 데이터(법정동 표기)로 채운다.
6. **보안: `restrict_restaurant_update` 트리거**
   관리자·`SECURITY DEFINER` RPC(`current_user`가 함수 소유자)·service_role이 아니면
   `is_verified, owner_id, dedup_key, data_source, quality_score` 변경을 이전 값으로 되돌린다.
   `restaurants_insert` 정책은 이미 `is_verified = false`를 강제하므로 유지.
7. **`bulk_upsert_restaurants(payload jsonb)`** — `service_role` 전용, `SECURITY DEFINER`
   - 매칭 순서: ① `dedup_key` 일치 → ② `dedup_key IS NULL`이고 정규화한 `store_name` + `road_name` 일치하는 기존 행에 키를 부여 → ③ 없으면 INSERT (`is_verified = true`)
   - UPDATE 시 공공데이터 필드(`store_name, si, sigungu, emd, road_name, lot_num, lat, lng, biz_type, certs, data_source, quality_score`, 태그 7종, `menus, photos, business_hours, hygiene_grade, operational_status, last_verified_at`)만 갱신.
     **`owner_id`가 있는 행은** `phone, main_menu, est_sodium_mg, is_measurable, avoid_tags, business_days, open_time, close_time, closed_days, naver_url`을 건드리지 않음.
   - `certs`는 기존 값과 합집합.
   - 반환: 처리 건수.
8. **취향 저장 테이블** (상세: [기호 맞춤 설계](2026-12-01-taste-preference-design.md))
   `user_preferences`, `user_tag_signals` + RLS + `record_taste_signal` RPC.
   점수 정렬(`p_sort='taste'`)은 기호 맞춤 구현 단계에서 RPC에 추가.
9. **advisor 정리**: 트리거 전용 함수(`handle_new_user`, `protect_privilege_change`, `auto_create_verification_request`)의 EXECUTE를 `anon, authenticated`에서 회수.

### 4.2 파이프라인 (`app/python`)

- `gold/repository/mapper.py`: 출력 컬럼을 앱 스키마로 변경
  `province→si`, `municipality→sigungu`, `road_name/lot_num` 그대로, `certs` → 표준 이름 쉼표 문자열,
  태그 7종·`menus`·`photos`·`business_hours`·`hygiene_grade`·`operational_status`는 그대로 전달 (008 매퍼 로직 재사용).
- **연락처**: 가게 대표번호는 평문 저장(손님에게 표시). `010`으로 시작하는 휴대전화는 개인정보로 보고 저장하지 않음. *(내 결정 — 변경 가능)*
- 인증 이름 표준화 표를 domain에 둔다 (앱 `CERT_OPTIONS` 4종과 동일 문자열).
- `cli.gold_export` / `process_gold`가 `GoldRestaurant`을 `CertRecord` 전용 loader에 넘기는 버그 수정 (loader에는 Silver 결과 `CertRecord`를 넘긴다).

### 4.3 프론트

- 지역 드롭다운: `region.js` 하드코딩 읍면동 목록 대신 `list_region_options()` 결과 사용 (React Query 캐시). 시도 약칭 라벨은 유지.
- `certs` 파싱 헬퍼 하나로 통일 (`{}` 표기·공백 방어), `CertBadge`에 구 별칭 매핑.
- `.env`의 무효 키 교체는 사용자가 선택한 프로젝트 키로 (dev publishable `sb_publishable_ku5D…` 또는 prod).

### 4.4 적용 순서

1. 마이그레이션 SQL 작성 → **사용자 검토**
2. prod 적용 (사용자 승인 후 MCP `apply_migration`) → 검증 쿼리(행 수 657 유지, si/sigungu 채움, RPC 호출)
3. 프론트 수정 → 빌드
4. 파이프라인 수정 → 제주 1개 시도로 export만 → 결과 확인 → 적재 → 중복·덮어쓰기 검증
5. dev 복구되면 같은 마이그레이션 적용

## 5. 빌더에게 맡기는 것

- 시도명 정규화 표는 프론트 `SIDO_OFFICIAL`과 동일 값 사용
- 정규화 매칭 규칙(공백·괄호 제거 수준), RPC 내부 구현 세부
- 검증 쿼리 구성
