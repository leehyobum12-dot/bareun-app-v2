# DB 마이그레이션

운영 DB의 구조를 저장소에서 다시 만들 수 있게 하고, 앞으로의 DB 변경은 모두 `supabase/migrations`의 파일로만 남기기 위한 안내다.

## 지금 상태 (2026-12-26 기준)

- 운영 DB(`bareun-app-prod`)의 마이그레이션 기록에는 2026-12-22부터 12-25까지 적용한 31개만 있다. 7월부터 만든 처음 표(`restaurants`, `profiles` 등)는 기록이 없다.
- 저장소에는 `supabase/migrations`가 없고, `supabase/sql`의 파일을 배포 전에 손으로 실행해 왔다.
- 그래서 저장소만으로는 새 DB(테스트 DB)를 만들 수 없고, 운영 DB에 어떤 파일까지 적용됐는지 저장소에서 알 수 없다.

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

# 기록 31줄만 지운다. 표와 함수는 그대로다.
npx supabase migration repair --status reverted \
  20261222025719 20261222102047 20261222111120 20261222112012 20261222113326 \
  20261222114547 20261222114555 20261222115056 20261222121320 20261223012659 \
  20261223023142 20261223054651 20261223055203 20261223063828 20261223073241 \
  20261223074225 20261223081344 20261223144912 20261223152958 20261224012703 \
  20261224012730 20261224091809 20261224092948 20261224093246 20261224093922 \
  20261224095012 20261224101010 20261224201151 20261224203206 20261225134333 \
  20261225134604
```

이 목록은 2026-12-26에 읽은 운영 기록이다. 그 뒤에 DB를 바꿨다면 `npx supabase migration list`로 남은 기록을 다시 보고 함께 넣는다.

### 3. 지금 구조를 기준선으로 받기

```bash
npx supabase db pull
# "Update remote migration history table?" 에 y
```

`supabase/migrations/<시각>_remote_schema.sql`이 생기고, 운영 DB 기록에 이 파일 하나가 적용됨으로 남는다.

`db pull`은 기본으로 `auth`와 `storage` 스키마를 빼고 받는다. 우리가 그 스키마에 만든 트리거나 정책(`auth.users`의 `on_auth_user_created` 트리거, `storage.objects`의 서류 정책 `business_docs_*` 4개)도 받으려면 이어서 실행한다.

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

- **예약 작업(pg_cron) 12개**: 구조가 아니라 `cron.job`의 데이터라 들어가지 않는다. 기준선을 넣은 다음 PR에서 `cron.schedule` 호출을 모은 마이그레이션을 따로 만든다(같은 이름으로 다시 부르면 그 작업을 고친다).
- **Vault 비밀 값, Edge Function 비밀 값**: 저장소에 넣지 않는다. 이름만 이 문서나 README에 적는다.
- **데이터**: 식당 자료는 데이터 수집 저장소(`python`)가 채운다.

## 앞으로 DB를 바꿀 때

1. `npx supabase migration new <바꾸는-내용>`으로 빈 파일을 만들고 SQL을 쓴다.
2. 테스트 DB(`bareun-app-dev`, 지금은 멈춰 있어 대시보드에서 다시 켜야 한다)에 먼저 적용한다.
   `npx supabase db push --db-url "<테스트 DB 연결 주소>"`
3. PR을 올린다. 파일 이름의 시각 순서대로 적용되므로, 다른 PR과 순서가 엉키면 시각을 새로 만든다.
4. 병합한 뒤 운영 DB에 적용한다. `npx supabase db push` (연결된 운영 프로젝트)

`supabase/sql`은 기준선이 들어오면 지난 기록으로만 두고, 새 파일을 만들지 않는다. 대시보드 SQL Editor에서 구조를 바로 바꾸지 않는다. 바꿨다면 `npx supabase db pull`로 파일을 만들어 기록을 맞춘다.
