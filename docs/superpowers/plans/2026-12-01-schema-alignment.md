# 스키마 정렬 (A안) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** prod DB·프론트·파이프라인을 앱 컬럼 체계(`si/sigungu/emd/road_name/lot_num`, `certs` 쉼표 문자열)로 맞추고, 008의 확장 컬럼(태그·사진·영업정보)과 취향 저장 테이블을 비파괴로 추가한다.

**Architecture:** prod에 마이그레이션 `009` 하나를 적용(트랜잭션 dry-run → 사용자 승인 → 적용). 프론트는 지역 드롭다운을 DB RPC로 채우고 `certs` 파싱을 헬퍼 하나로 통일. 파이프라인은 mapper가 앱 컬럼으로 payload를 만들고 `bulk_upsert_restaurants` RPC로 적재.

**Tech Stack:** Supabase Postgres 17 + PostGIS, Supabase MCP(`execute_sql`, `apply_migration`), React 18 + Vite 5 + TanStack Query 5, Vitest(신규), Python 3.11 + pytest(`app/python/.venv`).

**Spec:** `docs/superpowers/specs/2026-12-01-schema-alignment-design.md` (+ 취향 테이블: `docs/superpowers/specs/2026-12-01-taste-preference-design.md` §4.1)

## Global Constraints

- 대상 프로젝트: `bareun-app-prod` = `zggkajpndvzhqfyvhuwo`. dev(`nafoxcenmrednlgjxryd`)는 SQL 연결 불가 → 이번 범위 밖.
- prod 쓰기(마이그레이션 적용, 파이프라인 적재)는 **각각 사용자 승인 후**에만 실행.
- 비파괴: `DROP TABLE`, `DROP COLUMN`, 행 `DELETE` 금지. 마이그레이션 전후 `restaurants` 행 수 657 동일.
- 인증 표준 이름(앱 `CERT_OPTIONS`와 동일 문자열): `식품안심업소`, `모범음식점`, `나트륨 줄이기 실천음식점`, `안심식당`.
- 파이프라인 `cert_type` → 표준 이름: `food_safety→식품안심업소`, `model_restaurant→모범음식점`, `low_sodium→나트륨 줄이기 실천음식점`, `safe_restaurant→안심식당`. 그 외(`general_restaurant`, `tourist_info`, `hygiene_grade_*`, 위생 라벨)는 `certs`에 넣지 않음.
- `region` 형식 유지: `btrim(coalesce(sigungu,'') || ' ' || coalesce(emd,''))` (예: `제주시 삼도일동`).
- 연락처: 대표번호 평문 저장, `010`으로 시작하는 번호는 `NULL`.
- 마이그레이션 파일 위치: `bareun-app/supabase/migrations/20261201000000_009_align_app_schema.sql`.
- 커밋은 `bareun-app`·`python` 각 저장소에서 `feat/schema-align` 브랜치에, 사용자 승인 후.

## Review Focus

1. **파이프라인을 두 번 연속 실행** → 두 번째 실행 후에도 행 수 변화 없음(멱등). → Task 6 Step 3.
2. **사장님이 연동한 가게(owner_id 있음)** → 파이프라인 적재 후에도 `phone, main_menu, est_sodium_mg` 등 그대로. → Task 1 dry-run 단언 + Task 6 Step 4.
3. **사장님이 직접 `update restaurants set is_verified=true`** → 값이 되돌려짐. 단, `claim_restaurant` RPC의 `owner_id` 변경은 성공. → Task 1 dry-run 단언.
4. **`region`/`emd`가 비거나 공백 없는 행** → 백필이 오류 없이 `sigungu` NULL 또는 첫 토큰. → Task 1 dry-run 단언.
5. **`certs`가 `{a,b}`·공백·모르는 이름** → 프론트 파서가 깨지지 않고 표준 이름만 배지, 모르는 이름은 회색 배지. → Task 4 테스트.

---

### Task 1: 마이그레이션 009 작성 + 트랜잭션 dry-run

**Files:**
- Create: `bareun-app/supabase/migrations/20261201000000_009_align_app_schema.sql`
- Create: `bareun-app/supabase/tests/009_dryrun_asserts.sql` (dry-run 단언 스크립트)

**Interfaces:**
- Produces (DB):
  - `restaurants` 신규 컬럼: `sigungu text, dedup_key text, data_source text, quality_score smallint default 0, created_at timestamptz default now(), updated_at timestamptz default now(), cuisine_tags/nutrient_tags/cooking_tags/regional_tags/allergen_tags/occasion_tags text[] default '{}', menus text[] default '{}', photos jsonb default '[]', business_hours jsonb default '{}', hygiene_grade text, operational_status text default 'operational', last_verified_at timestamptz`
  - `get_nearby_restaurants(user_lat float8, user_lng float8, p_radius_meters int default 3000, p_si text default null, p_sigungu text default null, p_emd text default null, p_biz text default null, p_avoid text[] default null, p_keyword text default null)` — 반환은 기존 컬럼 + `sigungu, region, avoid_tags, photos, menus, quality_score`
  - `list_region_options() returns table(si text, sigungu text, emd text, cnt bigint)` — 공개 가게(`is_verified and not is_closed`)만, `authenticated` 실행
  - `bulk_upsert_restaurants(payload jsonb) returns integer` — `service_role` 전용
  - `user_preferences(user_id uuid pk → auth.users on delete cascade, liked_tags text[] default '{}', updated_at timestamptz)`, `user_tag_signals(user_id uuid → auth.users on delete cascade, tag text, weight real default 0, updated_at timestamptz, primary key(user_id, tag))`
  - `record_taste_signal(p_restaurant_id bigint, p_kind text) returns void` — `p_kind in ('favorite','unfavorite','view')`

- [ ] **Step 1: dry-run 단언 스크립트 작성** (`009_dryrun_asserts.sql`) — 각 단언은 실패 시 `RAISE EXCEPTION`:
  - `select count(*) from restaurants` = 657
  - `count(*) where sigungu is null` = 0, `count(*) where si is null or si=''` = 0
  - `count(*) where certs like '{%'` = 0, `count(*) where certs like '%나트륨줄이기%'` = 0
  - `select count(*) from get_nearby_restaurants(33.25, 126.56, 5000)` > 0 (서귀포 중심), 같은 호출에 `p_sigungu => '서귀포시'` 결과 ≤ 앞 결과
  - `select count(*) from list_region_options()` > 0 이고 `sum(cnt)` = 657
  - 보안: `set local role authenticated; set local request.jwt.claims = '{"sub":"<owner_id 행의 owner>"}'` 상태에서 그 가게 `is_verified := false` 업데이트 시도 → 다시 읽은 값이 원래 값과 같음
  - 업서트: `bulk_upsert_restaurants` 에 (a) 기존 행과 같은 `store_name`·`road_name`, `dedup_key='t1'` (b) owner_id 있는 행과 같은 이름·도로명에 `phone='064-000-0000'`, `main_menu='X'` → 행 수 657 유지, (b) 행의 `phone/main_menu` 불변, (a) 행 `dedup_key='t1'`
  - 같은 payload 재호출 → 행 수 657 유지
- [ ] **Step 2: 마이그레이션 없이 dry-run 실행 → 실패 확인**
  `execute_sql(project_id='zggkajpndvzhqfyvhuwo', query='begin; <asserts>; rollback;')` → `sigungu` 없음 오류로 실패.
- [ ] **Step 3: 마이그레이션 SQL 작성** — 순서와 규칙:
  1. 컬럼 `ADD COLUMN IF NOT EXISTS` + 인덱스: `(si, sigungu, emd)` btree, 태그 6종 GIN, `dedup_key` unique `where dedup_key is not null`
  2. 백필: `sigungu = nullif(split_part(region,' ',1),'')`; `si` = `road_name` 첫 토큰, `{서울:서울특별시, …, 제주:제주특별자치도}` 약칭이면 정식명으로(프론트 `SIDO_OFFICIAL` 값 그대로); `certs` = `btrim(certs,'{}')` 후 `replace(…,'나트륨줄이기','나트륨 줄이기 실천음식점')`; `created_at/updated_at` = `now()` where null
  3. 트리거: `set_updated_at` (BEFORE UPDATE), `set_region` (BEFORE INSERT OR UPDATE OF sigungu, emd → 위 region 형식)
  4. `restrict_restaurant_update` BEFORE UPDATE: `if not is_admin() and current_user not in ('postgres','service_role','supabase_admin')` 이면 `is_verified, owner_id, dedup_key, data_source, quality_score`를 OLD 값으로. (SECURITY DEFINER RPC 안에서는 `current_user`가 함수 소유자라 통과)
  5. `drop function get_nearby_restaurants(double precision,double precision,integer,text,text,text,text[],text)` 후 위 시그니처로 재생성(필터에 `p_sigungu` 추가, 정렬 `dist asc`), `revoke … from public, anon; grant … to authenticated`
  6. `list_region_options` (STABLE, `security invoker`) + grant authenticated
  7. `bulk_upsert_restaurants`: SECURITY DEFINER, `search_path=public`. 행마다: ① `dedup_key` 일치 행 → ② 없으면 `dedup_key is null and lower(regexp_replace(store_name,'\s|\(.*?\)','','g')) = (같은 정규화된 payload 이름) and road_name = payload.road_name` 인 행에 `dedup_key` 부여 → ③ 둘 다 없으면 INSERT(`is_verified=true, is_closed = (operational_status='permanently_closed')`). UPDATE 시 공공 필드만(스펙 §4.1-7 목록), `certs` = 기존∪신규 쉼표 문자열(중복 제거, 표준 순서), `owner_id is not null`이면 사장님 필드 미변경. 반환 = 처리 행 수. `revoke all … from public, anon, authenticated; grant execute … to service_role`
  8. 취향: 두 테이블 + RLS(`user_preferences`: 본인 ALL, `user_tag_signals`: 본인 SELECT) + `record_taste_signal` (SECURITY DEFINER, `auth.uid()` 없으면 예외, 가중치 favorite +3 / unfavorite −3 / view +1, view는 같은 사용자·식당 하루 1회 — 판단용으로 `user_tag_signals`와 별개의 `taste_view_log(user_id, restaurant_id, viewed_on date, pk 3개)` 테이블 사용, 대상 태그 = 해당 식당 `cuisine/cooking/ingredient/regional/occasion_tags`)
  9. `revoke execute on function handle_new_user(), protect_privilege_change(), auto_create_verification_request() from public, anon, authenticated`
- [ ] **Step 4: dry-run 재실행 → 통과 확인**
  `execute_sql(query='begin; <migration>; <asserts>; rollback;')` → 오류 없이 완료. 이후 `select count(*) from information_schema.columns where table_name='restaurants' and column_name='sigungu'` = 0 (롤백 확인).
- [ ] **Step 5: 커밋 (승인 후)** `git add supabase/migrations supabase/tests && git commit -m "feat(db): 009 align app schema (non-destructive)"`

### Task 2: prod 적용 + 검증 (사용자 승인 게이트)

**Files:** 없음 (DB 작업)

**Interfaces:**
- Consumes: Task 1 마이그레이션 파일
- Produces: prod 스키마 = Task 1 Interfaces

- [ ] **Step 1: 사용자에게 SQL 전문 보여 주고 적용 승인 받기**
- [ ] **Step 2: 적용** `apply_migration(project_id='zggkajpndvzhqfyvhuwo', name='009_align_app_schema', query=<file>)`
- [ ] **Step 3: 검증** — Task 1 단언 중 읽기 전용 항목(행 수 657, sigungu/si 채움, certs 정리, RPC 2종 결과) 실행 → 전부 통과. `get_advisors(type='security')`에서 트리거 함수 3종 경고 사라짐.

### Task 3: 프론트 — 지역 드롭다운을 DB 기준으로

**Files:**
- Modify: `bareun-app/package.json` (devDependency `vitest`, script `"test": "vitest run"`)
- Create: `bareun-app/src/domains/restaurant/lib/regionTree.js`
- Create: `bareun-app/src/domains/restaurant/lib/regionTree.test.js`
- Modify: `bareun-app/src/domains/restaurant/api/restaurant.api.js` (메서드 추가)
- Create: `bareun-app/src/domains/restaurant/hooks/useRegionOptions.js`
- Modify: `bareun-app/src/domains/restaurant/pages/Home.jsx` (드롭다운 3개)
- Modify: `bareun-app/src/shared/constants/region.js` (하드코딩 시군구·읍면동 제거, `DISTRICTS`·`SIDO_SHORT`만 남김)

**Interfaces:**
- Consumes: RPC `list_region_options()`
- Produces:
  - `RestaurantApi.listRegionOptions(): Promise<Array<{si, sigungu, emd, cnt}>>`
  - `buildRegionTree(rows): { sidos: string[], sigunguBySi: Record<string,string[]>, emdBySigungu: Record<string /* `${si}|${sigungu}` */, string[]> }` — 이름 오름차순(`localeCompare('ko')`), null/빈 값 제외
  - `useRegionOptions(): ReturnType<typeof buildRegionTree>` (staleTime 1시간, 실패 시 빈 트리)

- [ ] **Step 1: 실패 테스트** `regionTree.test.js`
  - `buildRegionTree([{si:'제주특별자치도',sigungu:'제주시',emd:'연동',cnt:3},{si:'제주특별자치도',sigungu:'서귀포시',emd:'중문동',cnt:1},{si:'제주특별자치도',sigungu:'제주시',emd:null,cnt:1}])`
    → `sidos` = `['제주특별자치도']`, `sigunguBySi['제주특별자치도']` = `['서귀포시','제주시']`, `emdBySigungu['제주특별자치도|제주시']` = `['연동']`
  - `buildRegionTree([])` → `{sidos:[], sigunguBySi:{}, emdBySigungu:{}}`
- [ ] **Step 2:** `npx vitest run src/domains/restaurant/lib/regionTree.test.js` → FAIL(모듈 없음)
- [ ] **Step 3:** `buildRegionTree` 구현, `listRegionOptions`(=`rpc('list_region_options', {}, '지역 목록을 불러오지 못했습니다.')`), `useRegionOptions` 구현
- [ ] **Step 4:** 테스트 PASS
- [ ] **Step 5:** `Home.jsx` 드롭다운: 시도 목록 = `DISTRICTS` 중 `sidos`에 있는 것(데이터 없는 시도는 숨김), 시군구 = `sigunguBySi[district]`, 읍면동 = `emdBySigungu[`${district}|${sigungu}`]`. `region.js`에서 `SIGUNGU_BY_DISTRICT`, `EMD_BY_SIGUNGU`, `hasSigunguList`, `LEGACY_SIGUNGU_EMD` 삭제(다른 사용처 없음 — `grep -rn` 으로 확인)
- [ ] **Step 6:** `npm run build` 성공
- [ ] **Step 7: 커밋 (승인 후)**

### Task 4: 프론트 — certs 파싱 통일

**Files:**
- Create: `bareun-app/src/shared/lib/certs.js`, `bareun-app/src/shared/lib/certs.test.js`
- Modify: `Home.jsx`, `RestaurantDetailModal.jsx`, `OwnerDashboard.jsx`, `StoreRegistration.jsx` (기존 `.split(',')` 호출 4곳), `src/shared/constants/cert.js` (별칭 추가)

**Interfaces:**
- Produces: `parseCerts(value: string | string[] | null | undefined): string[]` (표준 이름으로 변환, 중복 제거, 입력 순서 유지), `CERT_ALIASES: Record<string,string>` (`{'나트륨줄이기':'나트륨 줄이기 실천음식점'}`)

- [ ] **Step 1: 실패 테스트**
  - `parseCerts('안심식당')` → `['안심식당']`
  - `parseCerts('{나트륨줄이기,안심식당}')` → `['나트륨 줄이기 실천음식점','안심식당']`
  - `parseCerts(' 모범음식점 , ,모범음식점')` → `['모범음식점']`
  - `parseCerts(['식품안심업소'])` → `['식품안심업소']`
  - `parseCerts(null)` → `[]`; `parseCerts('새인증')` → `['새인증']` (모르는 이름은 그대로 — CertBadge가 회색 처리)
- [ ] **Step 2:** FAIL 확인 → **Step 3:** 구현 → **Step 4:** PASS
- [ ] **Step 5:** 4개 호출 지점을 `parseCerts(...)`로 교체, `npm run build` 성공
- [ ] **Step 6: 커밋 (승인 후)**

### Task 5: 파이프라인 — mapper를 앱 컬럼으로

**Files:**
- Create: `app/python/src/bareun_pipeline/domain/cert_names.py`
- Modify: `app/python/src/bareun_pipeline/gold/repository/mapper.py` (`to_db_row`)
- Test: `app/python/tests/unit/test_mapper_app_schema.py`

**Interfaces:**
- Produces:
  - `canonical_certs(cert_types: list[str] | None) -> str | None` — Global Constraints 표대로 변환, 중복 제거, 표준 순서(`식품안심업소, 모범음식점, 나트륨 줄이기 실천음식점, 안심식당`), 결과 없으면 `None`
  - `public_phone(phone: str | None) -> str | None` — 숫자만 남겨 `010`/`01x` 시작이면 `None`, 아니면 원문 trim
  - `to_db_row(record: CertRecord) -> dict` 키 = `store_name, si, sigungu, emd, road_name, lot_num, lat, lng, phone, biz_type, certs, main_menu, menus, data_source, dedup_key, quality_score, cuisine_tags, nutrient_tags, cooking_tags, ingredient_tags, regional_tags, allergen_tags, occasion_tags, avoid_tags, hygiene_grade, operational_status, business_hours, photos` (그 외 키 없음)

- [ ] **Step 1: 실패 테스트**
  - `canonical_certs(['low_sodium','safe_restaurant','tourist_info','hygiene_grade_A'])` == `'나트륨 줄이기 실천음식점,안심식당'`
  - `canonical_certs([])` is None
  - `public_phone('010-1234-5678')` is None; `public_phone('064-123-4567')` == `'064-123-4567'`
  - `to_db_row(<province='제주특별자치도', municipality='제주시', road_name='제주특별자치도 제주시 서사로 1', certs=['model_restaurant'], phone='064-1', menus=['국밥',''] 인 CertRecord>)` → `row['si']=='제주특별자치도'`, `row['sigungu']=='제주시'`, `row['certs']=='모범음식점'`, `row['menus']==['국밥']`, `'province' not in row`, `'address_road' not in row`, `'main_menu_source' not in row`
- [ ] **Step 2:** `.venv/Scripts/python.exe -m pytest tests/unit/test_mapper_app_schema.py -v` → FAIL
- [ ] **Step 3:** 구현 (`hash_phone` 사용 제거)
- [ ] **Step 4:** PASS + 기존 `tests/unit` 전체 PASS
- [ ] **Step 5: 커밋 (승인 후)**

### Task 6: 파이프라인 — 적재 경로 버그 수정 + prod 적재 (사용자 승인 게이트)

**Files:**
- Modify: `app/python/src/bareun_pipeline/cli.py` (`gold_export`), `app/python/src/bareun_pipeline/gold/pipeline.py` (`process_gold`)
- Test: `app/python/tests/unit/test_gold_load_input.py`

**Interfaces:**
- Consumes: Task 5 `to_db_row`, Task 2 RPC `bulk_upsert_restaurants`
- Produces: `process_gold(records: list[CertRecord], ...)` 가 export에는 `GoldRestaurant` 목록, load에는 **원본 `CertRecord` 목록**(transform에서 살아남은 것만, `dedup_key` 채워진 상태)을 넘김. `cli gold_export`는 `process_gold`를 호출하도록 단순화.

- [ ] **Step 1: 실패 테스트** — 가짜 `SupabaseLoader.load_batch`를 주입해 `process_gold([record], skip_export=True)` 호출 시 loader가 받은 인자가 `CertRecord` 인스턴스 목록이고 `dedup_key`가 비어 있지 않음
- [ ] **Step 2:** FAIL → **Step 3:** 구현 → **Step 4:** PASS
- [ ] **Step 5 (승인 후): 제주 적재** — `bareun-pipeline gold-export --province 제주특별자치도` 실행 전 export만(`load_to_db=False`) 결과 건수 보고 → 승인 → 적재
- [ ] **Step 6: 검증 쿼리** — (1) 적재 직후 행 수 기록, 같은 명령 재실행 후 행 수 동일 (2) `owner_id is not null` 행의 `phone, main_menu, est_sodium_mg` 적재 전후 동일 (3) `count(*) where dedup_key is null` 감소 (4) 태그 컬럼 채워진 행 수 > 0
- [ ] **Step 7: 커밋 (승인 후)**

### Task 7: 문서·설정 정리

**Files:**
- Modify: `app/python/infra/README.md` (001~008 폐기·참고용, SSOT = `bareun-app/supabase/migrations`)
- Modify: `app/python/.github/workflows/deploy.yml` → 워크플로 비활성화(`on: workflow_dispatch`만 남김) — 008 Clean Slate 자동 배포 방지
- Modify: `bareun-app/document/ARCHITECTURE.md` §3 데이터 아키텍처(실제 컬럼·RPC 반영)

- [ ] **Step 1:** 위 3개 수정
- [ ] **Step 2:** `.env` 키 안내 — 사용자에게 dev/prod 어느 키를 쓸지 확인 후 사용자가 교체(우리는 값만 안내)
- [ ] **Step 3: 커밋 (승인 후)**
