-- 비회원과 회원에게 열린 것의 목록. permissions.txt와 견준다
\pset format unaligned
\pset tuples_only on
set search_path = '';
select line from (
select case s.kind when 'anon_table' then '비회원 표     ' when 'member_table' then '회원 표       ' when 'anon_function' then '비회원 기능   ' else '회원 기능     ' end
       || case when s.kind like '%table' then s.name else split_part(s.key, ':', 2) end as line
  from public.security_snapshot() s where s.kind in ('anon_table', 'member_table', 'anon_function', 'member_function')
union all
select format('규칙          %s.%s %s (%s)%s%s', p.schemaname, p.tablename, p.policyname, p.cmd,
       ' using ' || regexp_replace(p.qual, '\s+', ' ', 'g'), ' check ' || regexp_replace(p.with_check, '\s+', ' ', 'g'))
  from pg_catalog.pg_policies p where p.schemaname in ('public', 'storage')
) l order by line collate "C";
