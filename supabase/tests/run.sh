#!/usr/bin/env bash
# 빈 Postgres에 운영과 같은 구조를 만들고 사람마다 할 수 있는 일을 시험한다.
#   npm run test:db              시험
#   npm run test:db -- --update  열린 권한의 목록(permissions.txt)을 새로 적기
# 이름이 $PGDATABASE인 DB를 지우고 다시 만들므로 이 컴퓨터의 DB에만 쓴다. 필요한 것은 README.md에 있다.
set -euo pipefail
cd "$(dirname "$0")"
export PGHOST=${PGHOST:-/var/run/postgresql} PGUSER=${PGUSER:-postgres} PGDATABASE=${PGDATABASE:-bareun_test} PGOPTIONS='-c client_min_messages=warning'
case "$PGHOST" in /*|localhost|127.0.0.1) ;; *) echo "이 컴퓨터의 DB가 아니어서 멈춥니다: $PGHOST" >&2; exit 1 ;; esac

for file in ../sql/*.sql; do
  name=$(basename "$file" .sql)
  grep -qxE "(# )?$name" order.txt || { echo "supabase/tests/order.txt에 $name을 더해 주세요." >&2; exit 1; }
done

run() { psql -Xq -v ON_ERROR_STOP=1 -f "$1" >/dev/null || { echo "실행하지 못했습니다: $1" >&2; exit 1; }; }
psql -Xq -d postgres -c "drop database if exists \"$PGDATABASE\" with (force)" -c "create database \"$PGDATABASE\""
run stubs.sql
run schema.sql
run after_schema.sql
for name in $(grep -vE '^(#|$)' order.txt); do
  run "../sql/$name.sql"
  # 보안 자동 점검이 켜진 뒤로는 파일마다 일부러 바꾼 것을 알려 줘야 한다. 빠뜨리면 운영에서 알림이 울린다
  watched=$(psql -Xqtc "select to_regprocedure('public.security_sweep()') is not null")
  if [ "${watched// /}" = t ] && [ "$(psql -XqtA -c 'select public.security_sweep()')" != '[]' ]; then
    echo "$name.sql의 끝(commit 앞)에서 select public.accept_security();를 불러 주세요." >&2; exit 1
  fi
done

if [ "${1:-}" = --update ]; then psql -Xq -v ON_ERROR_STOP=1 -f permissions.sql >permissions.txt; echo 'permissions.txt를 새로 적었습니다.'; fi
psql -Xq -v ON_ERROR_STOP=1 -f permissions.sql | diff -u permissions.txt - || {
  echo '열린 권한이 permissions.txt와 다릅니다. 일부러 바꾼 것이면 npm run test:db -- --update로 새로 적고, 바뀐 줄을 PR에서 확인하세요.' >&2; exit 1; }
run seed.sql
psql -Xq -f roles.sql
