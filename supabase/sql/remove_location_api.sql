-- 회원 위치를 서버로 받던 함수를 지운다. 앱은 기기에서 거리를 계산하므로 더 부르지 않는다(PR 37).
-- directions-proxy는 DB가 아니라 Edge Function이라 Supabase에서 따로 지운다.
drop function if exists public.get_nearby_restaurants(
  double precision, double precision, integer, text, text, text, text[], text);

notify pgrst, 'reload schema';
