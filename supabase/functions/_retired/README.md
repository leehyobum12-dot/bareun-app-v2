# 운영에서 내린 Edge 함수

운영에는 있었지만 저장소에 코드가 없던 함수를, 운영에서 지우기 전에 받아 둔 곳이다. 밑줄(`_`)로 시작하는 폴더라 `supabase functions deploy`로 올라가지 않는다.

| 함수 | 운영에서 받은 날 | 받은 버전 | 내린 까닭 |
| --- | --- | --- | --- |
| `geocode-proxy` | 2026-12-28 | 31 | 가게 주소로 지도의 시작 위치를 찾던 함수. PR #43에서 앱이 더는 부르지 않게 되었고, 예약 작업과 DB 함수에서도 부르지 않는다. |

`support-programs-check`도 함께 내린다. 운영의 코드가 아무 일도 하지 않고 410을 돌려주는 시험용 함수여서 받아 두지 않았다.

다시 쓰려면 `geocode-proxy`와 `_shared/member.ts`를 `supabase/functions` 아래로 옮기고, `geocode-proxy/index.ts`의 import 경로가 맞는지 본 뒤 올린다. 회원 확인과 하루 횟수 제한은 DB의 `public.use_api_quota`가 맡는다.
