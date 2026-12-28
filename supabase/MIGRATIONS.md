# DB 마이그레이션

운영 DB의 구조를 저장소에서 다시 만들 수 있게 하고, 앞으로의 DB 변경은 모두 `supabase/migrations`의 파일로만 남기기 위한 안내다.

## 지금 상태 (2026-12-28 기준)

- 운영 DB(`bareun-app-prod`)의 마이그레이션 기록에는 2026-12-22부터 적용한 것이 있고(12-26에 39개, 12-27에 50개, 12-28에 61개), PR이 합쳐질 때마다 늘어난다. 기록 이름은 `supabase/sql`의 파일 이름과 같고, 한 파일을 나눠 적용하면 `store_kinds_in_steps`처럼 이름이 하나 더 생긴다. 7월부터 만든 처음 표(`restaurants`, `profiles` 등)는 기록이 없다.
- 저장소에는 `supabase/migrations`가 없고, `supabase/sql`의 파일을 운영에 적용해 왔다.
- PR마다 도는 권한 시험(`supabase/tests`)은 12월 23일 구조를 뜬 `schema.sql` 위에 `order.txt` 순서대로 `supabase/sql` 파일을 실행해 시험용 DB를 만든다. 운영 DB를 그대로 다시 만드는 것은 아니다.
- 그래서 운영 DB에 무엇이 들어 있는지는 아직 운영 DB에만 정확히 남아 있다.

## 기준선 만들기 (한 번만)

운영 DB의 지금 구조를 마이그레이션 파일 하나로 떠서 저장소에 넣고, 운영 DB의 기록도 그 파일 하나로 맞춘다. 표나 함수는 바뀌지 않고 기록만 바뀐다.

준비물: Docker가 켜진 컴퓨터, Supabase 로그인, 운영 DB 비밀번호(대시보드 > Project Settings > Database).

### 1. 기록 백업

대시보드 SQL Editor에서 아래를 실행하고 결과를 CSV로 내려받아 둔다. 2단계에서 이 기록을 지우기 때문이다. 같은 내용은 `supabase/sql`에도 있다.

```sql
select version, name, statements from supabase_migrations.schema_migrations order by version;
```

### 2. 연결하고 기존 기록 정리

```bash
npx supabase login
npx supabase link --project-ref zggkajpndvzhqfyvhuwo

# 지금 남아 있는 기록 번호를 그대로 받아, 그 기록만 지운다. 표와 함수는 그대로다.
npx supabase migration list            # REMOTE 칸의 번호가 지울 대상이다
npx supabase migration repair --status reverted <REMOTE 칸의 번호를 모두, 띄어 써서>
```

번호는 실행하는 날 다시 읽는다. 목록이 길면 SQL Editor에서 한 줄로 뽑아 붙여 넣는다.

```sql
select string_agg(version, ' ' order by version) from supabase_migrations.schema_migrations;
```

1단계 백업부터 4단계 확인까지는 운영 DB에 SQL을 적용하지 않는다. 그사이에 기록이 하나라도 생기면 3단계의 기준선에 들어가지 않거나 2단계에서 지우지 못해 기록이 어긋난다. Claude 작업은 PR이 합쳐지면 SQL을 바로 운영에 적용하므로, 실행하는 동안에는 PR을 합치지 않는다. 실행하기 전에 다른 작업 창(Claude 작업 포함)에도 그동안 SQL을 적용하지 말라고 알리고, 끝나면 다시 적용해도 된다고 알린다. 시작 직전과 4단계에서 `npx supabase migration list`를 다시 보고, 그사이 새 번호가 생겼으면 2단계부터 다시 한다. 기준선을 마친 뒤 적용한 SQL은 새 마이그레이션 파일로 저장소에 남긴다.

### 3. 지금 구조를 기준선으로 받기

```bash
npx supabase db pull
# "Update remote migration history table?" 에 y
```

`supabase/migrations/<시각>_remote_schema.sql`이 생기고, 운영 DB 기록에 이 파일 하나가 적용됨으로 남는다.

`db pull`은 우리가 만든 스키마(`public`, `api_guard`)를 받고, 기본으로 `auth`와 `storage`는 빼고 받는다. 우리가 그 스키마에 만든 트리거나 정책(`auth.users`의 `on_auth_user_created` 트리거, `storage.objects`의 정책 11개)도 받으려면 이어서 실행한다.

```bash
npx supabase db pull --schema auth,storage
```

### 4. 확인

```bash
npx supabase migration list   # LOCAL과 REMOTE 칸이 같아야 한다
grep -nE "eyJ[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{20,}|hooks\.slack\.com/services" supabase/migrations/*.sql
```

두 번째 명령은 아무것도 나오지 않아야 한다. 나오면 그 줄을 지우고 비밀 값은 Vault에 둔다. 확인한 파일을 PR로 올린다.

### 기준선에 들어가지 않는 것

- **예약 작업(pg_cron, 2026-12-28에 25개이고 계속 늘어남)**: 구조가 아니라 `cron.job`의 데이터라 들어가지 않는다. 기준선을 넣은 다음 PR에서 `cron.schedule` 호출을 모은 마이그레이션을 따로 만든다(같은 이름으로 다시 부르면 그 작업을 고친다).
- **Storage 버킷 5개**(`business_docs`, `market_photos`, `news_photos`, `pipeline-raw`, `visit_photos`, 모두 비공개): 버킷은 `storage.buckets`의 데이터라 들어가지 않는다. 정책만 있고 버킷이 없으면 새 DB에서 업로드가 실패하므로, 예약 작업과 같은 PR에서 버킷을 만드는 마이그레이션도 만든다.
- **Vault 비밀 값, Edge Function 비밀 값**: 저장소에 넣지 않는다. 이름만 이 문서나 README에 적는다.
- **데이터**: 식당 자료는 데이터 수집 저장소(`python`)가 채운다.

## 앞으로 DB를 바꿀 때

1. `npx supabase migration new <바꾸는-내용>`으로 빈 파일을 만들고 SQL을 쓴다.
2. 테스트 DB(`bareun-app-dev`, 지금은 멈춰 있어 대시보드에서 다시 켜야 한다)에 먼저 적용한다.
   `npx supabase db push --db-url "<테스트 DB 연결 주소>"`
3. PR을 올린다. 파일 이름의 시각 순서대로 적용되므로, 다른 PR과 순서가 엉키면 시각을 새로 만든다.
4. 병합한 뒤 운영 DB에 적용한다. `npx supabase db push` (연결된 운영 프로젝트)

권한 시험(`supabase/tests/run.sh`)은 지금 `schema.sql`과 `order.txt`로 시험용 DB를 만든다. 기준선 파일이 들어오면 시험도 `supabase/migrations`를 차례로 실행해 DB를 만들도록 바꾸고, 그때부터 `supabase/sql`은 지난 기록으로만 두고 새 파일을 만들지 않는다. 그 전까지는 README의 "권한 자동 시험" 규칙대로 `supabase/sql`과 `order.txt`를 계속 쓴다. 대시보드 SQL Editor에서 구조를 바로 바꾸지 않는다. 바꿨다면 `npx supabase db pull`로 파일을 만들어 기록을 맞춘다.
