-- 심사가 끝난 서류 사진을 지운다. 화면을 배포하기 직전에 한 번 실행한다.
-- 처리방침은 서류를 심사에만 쓴다고 약속한다. 승인하거나 반려하면 관리자 화면이 사진을 지우고, 기록에서 파일 이름도 뺀다.
begin;

-- 1. 관리자는 심사가 끝난 신청의 파일만 지울 수 있다. 심사 중이거나 올리는 중인 파일은 지울 수 없다
create policy business_docs_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'business_docs' and (select public.is_admin())
         and exists (
           select 1 from public.owner_verifications v
            where v.status <> 'pending'
              and (v.biz_reg_url = objects.name
                   or exists (select 1 from jsonb_each_text(coalesce(v.cert_paths, '{}')) c where c.value = objects.name)))
         and not exists (
           select 1 from public.owner_verifications v
            where v.status = 'pending'
              and (v.biz_reg_url = objects.name
                   or exists (select 1 from jsonb_each_text(coalesce(v.cert_paths, '{}')) c where c.value = objects.name))));

-- 2. 파일이 정말 지워졌을 때만 기록에서 파일 이름을 뺀다. 남아 있으면 이름을 두어 다음에 다시 지울 수 있게 한다
create function public.clear_review_docs(p_verification_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare v public.owner_verifications;
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있습니다.'; end if;
  select * into v from public.owner_verifications where id = p_verification_id and status <> 'pending' for update;
  if not found then return; end if; -- 그사이 다시 제출했으면 새 서류를 건드리지 않는다
  if exists (select 1 from storage.objects o
              where o.bucket_id = 'business_docs'
                and (o.name = v.biz_reg_url
                     or o.name in (select c.value from jsonb_each_text(coalesce(v.cert_paths, '{}')) c))) then
    raise exception '서류 사진이 아직 남아 있습니다.';
  end if;
  update public.owner_verifications set biz_reg_url = null, cert_paths = null where id = v.id;
end; $$;

revoke all on function public.clear_review_docs(uuid) from public, anon, authenticated;
grant execute on function public.clear_review_docs(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
