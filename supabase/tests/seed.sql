-- 시험용 식당과 사람. 모두 지어낸 것이다
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select id::uuid, who || '@example.test', '{"provider": "google"}', jsonb_build_object('name', who) from (values
  ('a0000000-0000-4000-8000-000000000001', 'admin'), ('b0000000-0000-4000-8000-000000000002', 'member'),
  ('c0000000-0000-4000-8000-000000000003', 'owner'), ('d0000000-0000-4000-8000-000000000004', 'other')) v (id, who);
update public.profiles set onboarding_completed = true, terms_agreed = true, privacy_agreed = true, location_agreed = true, disclaimer_agreed = true, agreed_at = now();
update public.profiles set user_type = 'admin' where email = 'admin@example.test';
insert into auth.sessions (id, user_id) select ('5' || substr(id::text, 2))::uuid, id from auth.users;
-- 관리자가 휴대폰에도 로그인해 둔 것
insert into auth.sessions (id, user_id, user_agent, ip) values ('6a000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Mozilla/5.0 (Linux; Android 10; K) Chrome/159.0.0.0 Mobile Safari/537.36', '203.0.113.9');

insert into public.restaurants (id, store_name, si, emd, region, road_name, lat, lng, certs, is_verified, is_closed, owner_id)
overriding system value values
  (1, '열린 식당', '제주시', '애월읍', '제주시 애월읍', '제주시 애월읍 1', 33.46, 126.33, '안심식당', true, false, null),
  (2, '사장님 식당', '제주시', '한림읍', '제주시 한림읍', '제주시 한림읍 2', 33.41, 126.26, '안심식당', true, false, 'c0000000-0000-4000-8000-000000000003'),
  (3, '숨긴 식당', '제주시', '한림읍', '제주시 한림읍', '제주시 한림읍 3', 33.41, 126.26, '안심식당', false, false, null),
  (4, '심사 중인 식당', '제주시', '한림읍', '제주시 한림읍', '제주시 한림읍 4', 33.41, 126.26, '안심식당', true, false, 'c0000000-0000-4000-8000-000000000003');
select setval(pg_get_serial_sequence('public.restaurants', 'id'), 100);
insert into storage.objects (bucket_id, name, owner) values ('business_docs', 'c0000000-0000-4000-8000-000000000003/biz/a.png', 'c0000000-0000-4000-8000-000000000003');
insert into public.owner_verifications (restaurant_id, owner_id, biz_reg_number, biz_reg_url, status) values
  (2, 'c0000000-0000-4000-8000-000000000003', '1234567890', null, 'approved'),
  (4, 'c0000000-0000-4000-8000-000000000003', '1234567890', 'c0000000-0000-4000-8000-000000000003/biz/a.png', 'pending')
on conflict (restaurant_id, owner_id) do update set biz_reg_number = excluded.biz_reg_number, biz_reg_url = excluded.biz_reg_url, status = excluded.status;
insert into public.user_health (id, diseases, health_data_agreed) values ('b0000000-0000-4000-8000-000000000002', '{당뇨}', true);
insert into public.notifications (user_id, title, body) values ('b0000000-0000-4000-8000-000000000002', '알림', '내용');
