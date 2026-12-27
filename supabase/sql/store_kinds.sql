-- 식당을 음식 종류(food_kind)와 개인 식당·체인점(store_kind)으로 나눈다. admin_sessions.sql 다음에 한 번 실행한다. 앱보다 먼저 실행한다.
--
-- 둘 다 확실할 때만 적고, 모르면 비워 둔다. 비어 있는 식당도 전체 목록과 검색에는 그대로 나온다.
-- 매일 밤 다시 나누므로 새 식당과 바뀐 메뉴는 다음 날 반영된다. 식당 표에 직접 적은 값은 밤에 덮어쓰니 고칠 것은 store_brands에 적는다.
begin;

alter table public.restaurants
  add column food_kind text,   -- '고기', '카페·빵'처럼 홈의 음식 단추 이름 (src/domains/restaurant/constants.js의 FOODS)
  add column store_kind text check (store_kind in ('solo', 'chain')); -- 개인 식당 | 체인점. 확실하지 않으면 null

-- 1. 체인점 이름. 가게 이름에 이 이름이 들어 있으면 체인점이다. 스타벅스처럼 본사가 직접 하는 곳도 있어 '프랜차이즈'라고 하지 않는다.
--    잘못 나뉜 가게는 그 가게의 이름 전체를 chain = false로 넣는다. 여러 이름이 맞으면 가장 긴 것을 쓴다.
create table public.store_brands (
  name text primary key check (name = lower(regexp_replace(name, '\s', '', 'g')) and length(name) >= 2),
  food text,
  chain boolean not null default true
);
alter table public.store_brands enable row level security;
revoke all on public.store_brands from public, anon, authenticated;

insert into public.store_brands (name, food)
select name, food from (values
  ('카페·빵', '메가엠지씨커피 메가mgc커피 메가커피 스타벅스 투썸 컴포즈 파리바게뜨 파리바게트 파리바케트 파리바게 배스킨라빈스 베스킨라빈스 이디야 이디아 ediya 뚜레쥬르 뚜레주르 빽다방 더벤티 파스쿠찌 파스쿠치 던킨 할리스 설빙 하이오커피 공차 우지커피 하삼동 폴바셋 백억커피
    던킨도너츠 던킨도넛 droptop 앤티앤스 카페봄봄 요아정 텐퍼센트 매머드익스프레스 매머드커피 커피볶는시골커피 카페051 팀홀튼 카페인중독 블루샥 몽블랑제 요거트아이스크림의정석 엔제리너스 엔젤리너스 크리스피크림 크리스피프레시 읍천리382 몬스터커피 커스텀커피 감성커피 백미당 디저트39 바나프레소
    핫브레드 오설록 그래인스 요거트월드 커피빈 댄싱컵 스트릿츄러스 커피베이 안스베이커리 탐앤탐스 사과당 테라커피 드롭탑 보나비아티제 파리크라상 커피앳웍스 달리는커피 나이스카페인클럽 카멜커피 빅바이트컴퍼니잠바주스 잠바주스 차백도 오크베리 벤티프레소 카페게이트 카페베즐리
    핸즈커피 마실커피 봉명동내커피 포트캔커피 해쉬커피 하프커피 만랩커피 고디바 비엔씨제과 삼송빵집 옵스 테라로사 복호두 잣품은그집호두과자 에그드랍 명랑핫도그 명랑시대 이삭토스트 와플대학 와플칸 달콤커피 쥬씨 토프레소 커피에반하다 셀렉토커피 빙수당 못난이꽈배기
    롯데웰푸드파스퇴르 나폴레옹과자점 베러먼데이 로티번 로띠번 카페스토리웨이 매트블랙커피 에브리커피 엔커피 더카페 봄담아 픽베이크 베이커리팩토리 우리동네호두과자 보난자커피'),
  ('치킨·피자·버거', '교촌치킨 맘스터치 호식이두마리 버거킹 도미노피자 롯데리아 비비큐 bbq 비에이치씨 비에이치시 비에치씨 b.h.c bhc 60계 육십(60)계 노랑통닭 노브랜드버거 써브웨이 서브웨이 푸라닭 자담치킨 맥도날드 노모어피자 노모어 프랭크버거 기영이숯불두마리 굽네치킨 청년피자
    bhc치킨 푸라닭치킨 오븐에꾸운닭 코리안숯불바베큐 코리안숯불닭바베큐 네네치킨 움버거앤윙스 처갓집양념치킨 피자헛 버거리 빽보이피자 파파존스 슈퍼크리스피 케이에프씨 kfc 누구나홀딱반한닭 멕시카나 가마치통닭 티엠티피자 피자알볼로 후라이드참잘하는집 꾸브라꼬 가마로강정 가마로닭강정 고피자 반올림피자 또봉이통닭 왓더버거 피자스쿨 지미존스
    멜로피자 피자마루 피자몰 맘스피자 지코바 프레드피자 예술피자 뉴욕버거 돈치킨 바른치킨 치킨신드롬 보드람치킨 치킨매니아 파파이스 피자에땅 잭슨피자 페리카나 땅땅치킨 또래오래 맥시칸치킨 미스터피자 깐부치킨 치킨플러스 호치킨 7번가피자 피자나라치킨공주 모스버거 쉐이크쉑
    지티지오고피자 서오릉피자 훌랄라 버거운버거 동근이숯불두마리치킨 피자스톰'),
  ('밥·백반', '본죽&비빔밥 본죽앤비빔밥 본죽 본도시락 한솥 죽이야기 맛깔참죽 덮밥장사장 솔솥 핵밥 온기정 할머니의부뚜막 프레퍼스다이어트푸드 동양솥밥 사월에보리밥 토마토도시락 오봉도시락 솥내음 담솥 한옥마을전주비빔밥'),
  ('분식', '엽기떡볶이 두끼 스텔라떡볶이 신전떡볶이 선비꼬마김밥 김밥천국 얌샘김밥 청담동마녀김밥 떡볶이참잘하는집 고봉민김밥 33떡볶이 이가네떡볶이 마성떡볶이 봉구스밥버거 북촌손만두 애플꼬마김밥 우리할매떡볶이 청년다방 청춘꼬마김밥 병아리김밥 리틀꼬마김밥 오공김밥 바르다김선생
    김가네김밥 스쿨푸드 응급실국물떡볶이 배떡 죠스떡볶이 국대떡볶이 삼첩분식 명인만두 정성순대 스테프핫도그 1989역전꼬마김밥 여우애김밥 용우동'),
  ('국밥·탕·면', '열정국밥 국수나무 등촌샤브칼국수 백채김치찌개 일품양평해장국 맛나감자탕 지호한방삼계탕 샤브향 국밥백서 현대옥 현풍닭칼국수 무봉리토종순대국 한촌설렁탕 바다양푼이동태탕 송담추어탕 샤브올데이 소담촌 옥된장 채선당 신선설농탕 육전국밥 한솔냉면 이화수전통육개장 샤브20
    놀부부대찌개 니뽕내뽕 달인대보칼국수 샤브마니아 육대장 큰맘할매순대국 킹콩부대찌개 수백당 이바돔감자탕 조마루감자탕 조마루뼈다귀 남다른감자탕 본래순대 박가부대 유가네한우곰탕 모이세해장국 제주은희네해장국 더진국 꽃마름 망향비빔국수 미사리밀빛초계국수 교동면옥
    고향엄마손생바지락칼국수 언양닭칼국수 팔당원조칼제비 속초코다리냉면 샤브보트 샤브진 뚝배기양평해장국 참이맛감자탕 더하고부대찌개 봉평산골메밀촌 서울깍두기'),
  ('고기', '담가화로구이 가장맛있는족발 명륜진사갈비 원할머니보쌈 봉추찜닭 두찜 족발신선생 동궁찜닭 고반식당 마왕족발 창고43 깐깐한족발 육회바른연어 육칠이 맛찬들왕소금구이 하남돼지집 화포식당 새마을식당 유가네닭갈비 쪽쪽갈비 족발야시장 손정보쌈 박만배아리랑보쌈 막창도둑 연막창 목구멍
    팔각도 이차돌 일미리금계찜닭 대한민국삼겹살 전설의우대갈비 귀한족발 완미족발 청기와타운 역전할머니맥주 투다리 크라운호프 한신포차 신마포갈매기 화화돼지왕갈비 놀부보쌈 불막열삼 고기싸롱 송추가마골 땅스부대찌개 내가찜한닭 라무진 두마리찜닭두찜 고반가든'),
  ('회·해산물', '인생아구찜 용호동낙지 아구찜참잘하는집 황금코다리 달빛에구운고등어 착한낙지 조가네갑오징어 진땡이코다리찜'),
  ('일식', '백소정 갓텐스시 갓텐 아비꼬 역전우동 시마스시 연남토마 미소야 미스카츠 101번지남산돈까스 상무초밥 스시덴고쿠 홍익돈까스 정성카츠 하루엔소쿠 정직유부 코코이찌방야 최고당돈가스 쿠우쿠우 멘츠루 미카도스시 스시이안앤 캘리스코 사보텐 경양카츠 스시로 부엉이돈가스
    큐슈울트라아멘 호주에서온스시 만타스시31 동백카츠 생생돈까스 스시츠카무 양산도'),
  ('중식', '탕화쿵푸 보배반점 라홍방마라탕 마라섬 차이(chai) 춘리마라탕 차이나훠궈 홍콩반점 도야짬뽕 딤타오 크리스탈제이드 라쿵푸마라탕 짬뽕지존 하이디라오 이비가짬뽕 신룽푸마라탕 왕푸징마라탕 차알 용가회전훠궈 딤딤섬 딘타이펑 마유유마라탕 소림마라 호우섬 이가네양꼬치 핫쿵푸마라탕'),
  ('양식·아시안', '아웃백 샐러디 애슐리 포케올데이 슬로우캘리 롤링파스타 라라코스트 코지하우스 빕스 미분당 샐러리아 콘타이 땀땀 매드포갈릭 브런치빈 파머스포케 포베이 홍대쌀국수 홍대개미 스탠브루 리미니 서가앤쿡 생어거스틴 더플레이스 온더보더 피에프창 텍사스로드하우스 자연별곡 올반 에머이
    을지다락 낙원타코 갓잇 미태리 사이공본가 쿠차라 그레이핍플 더키친일뽀르노 리나스 몽중헌 치폴레')
) v (food, names), regexp_split_to_table(names, '\s+') as name;

-- 공정거래위원회에 등록된 외식 브랜드 이름. chain-brands 함수가 한 달에 한 번 새로 받는다.
-- 흔한 이름('양평해장국')도 있어, 지점 이름이 붙은 가게만 체인점으로 보고 이름만 같은 가게는 비워 둔다
create table public.ftc_brands (
  name text primary key,
  kind text not null -- '한식', '커피', '치킨'
);
alter table public.ftc_brands enable row level security;
revoke all on public.ftc_brands from public, anon, authenticated;

create function public.save_ftc_brands(p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  -- 덜 받은 자료로 지난 이름을 지우지 않는다
  if jsonb_array_length(p_rows) < 3000 then raise exception '브랜드가 너무 적습니다'; end if;
  delete from public.ftc_brands where true;
  insert into public.ftc_brands (name, kind) select r.name, coalesce(r.kind, '') from jsonb_to_recordset(p_rows) r (name text, kind text) where length(r.name) >= 2
  on conflict (name) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- 2. 견줄 때 쓰는 이름: 빈칸과 회사 표시를 떼고 영어는 소문자로
create function public.store_key(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(regexp_replace(coalesce(p_name, ''), '\(주\)|\(유\)|㈜|주식회사|유한회사|\s', '', 'g'));
$$;

-- 지점 이름으로 끝나는지. '반점', '전문점'처럼 가게 종류를 뜻하는 말은 지점이 아니다
create function public.is_branch(p_key text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_key ~ '점(\(.*)?$|점\)$' and p_key !~ '(반|전문|음식|제과|과자|커피|판매|(?<!산)본)점(\(.*)?$|(반|전문|음식|제과|과자|커피|판매|(?<!산)본)점\)$';
$$;

-- 3. 글자에서 음식 종류를 찾는다. 위에서부터 먼저 맞는 것이라 순서가 중요하다 ('갈비탕'은 고기가 아니라 국밥)
create function public.food_from_text(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_text ~ '떡볶이|김밥|분식|만두(?!전골)|핫도그|토스트|순대(?!국)' then '분식'
    when p_text ~ '마라탕|마라샹궈|훠궈|양꼬치|짬뽕|짜장|자장면|탕수육|반점|중화|중국|딤섬' then '중식'
    when p_text ~ '치킨|통닭(?!갈비)|닭강정|버거|피자|샌드위치' then '치킨·피자·버거'
    when p_text ~ '국밥|해장국|순대국|찌개|전골|곰탕|설렁탕|육개장|순두부|수제비|국수|냉면|밀면|막국수|메밀|면옥|샤브|백숙|청국장|옹심이|소바마을|(감자|갈비|추어|삼계|해물|매운|내장|도가니|알|대구|동태|닭볶음|꽃게|오리|소머리|닭한마리|고디|들깨|염소|보신|영양|조개|홍합|굴|동탯|어)탕|칼제비|국시|미역국' then '국밥·탕·면'
    when p_text ~ '초밥|스시|사시미|우동|소바|라멘|라면|돈까스|돈가스|돈카츠|카츠|오마카세|이자카야|일식|텐동|규동|오니기리' then '일식'
    when p_text ~ '횟집|회센[타터]|수산|물회|생선|갈치|장어|해물|해산물|고등어|복집|복어|복국|아구|아귀|낙지|쭈꾸미|주꾸미|대게|조개|코다리|명태|참치|전복|활어|게장|굴밥|굴구이|매운탕|바다회|황태|복전문|홍어|오징어|꼬막|꽃게|(?<![육국])회($|[,( ])' then '회·해산물'
    when p_text ~ '갈비|삼겹|돼지|흑돈|한돈|한우|소고기|구이|고기|족발|보쌈|정육|식육|숯불|불고기|막창|곱창|대창|오리(?!지|엔)|닭발|찜닭|주물럭|제육|두루치기|스테이크하우스|육회|목살|수육|등심|껍데기|갈매기살|뒷고기|화로|닭' then '고기'
    when p_text ~ '파스타|스파게티|스테이크|리조또|브런치|레스토랑|비스트로|쌀국수|베트남|태국|타이(?!거|틀|어|밍|요)|인도|(?<!이)커리|타코|멕시|케밥|샐러드|포케|이태리|이탈리|양식|분짜|팟타이|트라토리아|다이닝' then '양식·아시안'
    when p_text ~ '카페|까페|커피|베이커리|베이크|디저트|제과|빵|케이크|케익|다방|로스터|도넛|도너츠|아이스크림|젤라또|빙수|요거트|와플|호두과자|쿠키|마카롱|떡집|떡방|찻집|주스|쥬스|아메리카노|라떼|coffee|cafe|bakery|café' then '카페·빵'
    when p_text ~ '백반|정식|비빔밥|곤드레|쌈밥|보리밥|밥상|덮밥|돌솥|솥밥|기사식당|가정식|도시락|죽집|전복죽|김치찜|나물|산채|두부|한상|밥집' then '밥·백반'
  end;
$$;

-- 4. 나누기. 식당을 3,000곳씩 나누고 사이마다 쉰다. 7만 곳을 한 번에 나누면 작은 운영 DB가 30초 동안 다른 일을 거의 못 한다.
--    조각마다 저장(commit)하므로 함수가 아니라 프로시저이고, search_path를 정할 수 없어 이름을 모두 public.까지 적는다. 바뀐 식당만 고친다
create procedure public.sort_stores()
language plpgsql
as $$
declare
  v_from bigint := 0;
  v_last bigint;
begin
  select max(id) into v_last from public.restaurants;
  -- 지점 이름과 괄호를 뗀 이름이 둘 이상이면 체인점인지 흔한 이름인지 알 수 없다
  drop table if exists pg_temp.same_names;
  create temp table same_names as
    select regexp_replace(public.store_key(r.store_name), '\(.*$', '') as base
      from public.restaurants r where r.is_verified and not coalesce(r.is_closed, false) group by 1 having count(*) > 1;
  commit;

  while v_from <= v_last loop
    with store as materialized (
      select r.id, public.store_key(r.store_name) as key, lower(r.store_name) as name, lower(split_part(coalesce(r.main_menu, ''), ',', 1)) as menu,
             coalesce(r.biz_type, '') as biz
        from public.restaurants r where r.id >= v_from and r.id < v_from + 3000 and r.is_verified and not coalesce(r.is_closed, false)
    ),
    -- 짧은 이름('공차', '빕스')은 다른 가게 이름에 우연히 들어갈 수 있어, 이름이 똑같거나 지점 이름이 붙었을 때만 본다
    named as (
      select s.id, b.name, b.food, b.chain from store s join public.store_brands b on not b.chain and s.key = b.name
      union all
      select s.id, b.name, b.food, b.chain from store s join public.store_brands b on b.chain and (length(b.name) >= 4 or b.name in ('버거킹', '비비큐', '이디야', '할리스')) and strpos(s.key, b.name) > 0
      union all
      select s.id, b.name, b.food, b.chain
        from store s cross join generate_series(2, 3) n join public.store_brands b on b.chain and b.name = left(s.key, n)
       where s.key = b.name or substr(s.key, n + 1, 1) = '(' or public.is_branch(s.key)
      union all
      select s.id, b.name, b.food, b.chain
        from store s cross join generate_series(2, 3) n join public.store_brands b on b.chain and b.name = right(s.key, n)
       where right(s.key, n + 3) = '휴게소' || b.name
    ),
    brand as (
      select distinct on (id) id, food, chain from named order by id, chain, length(name) desc
    ),
    -- 공정위 브랜드로 시작하는 가장 긴 이름. 뒤에 지점 이름이 붙었는지는 아래에서 본다
    ftc as (
      select distinct on (s.id) s.id, f.kind
        from store s cross join lateral generate_series(3, least(length(s.key), 20)) n join public.ftc_brands f on f.name = left(s.key, n)
       order by s.id, n desc
    ),
    found as (
      select s.id,
             coalesce(b.food, public.food_from_text(s.name), public.food_from_text(s.menu), case
               when s.biz ~ '카페|디저트' or c.kind ~ '커피|제과|아이스크림|음료' then '카페·빵'
               when s.biz ~ '패스트푸드|치킨' then '치킨·피자·버거'
               when s.biz ~ '횟집|해산물' then '회·해산물'
               when s.biz ~ '육류' then '고기'
               when s.biz ~ '국밥' then '국밥·탕·면'
               when s.biz ~ '백반' then '밥·백반'
               when s.biz ~ '분식' then '분식'
               when s.biz ~ '중식' then '중식'
               when s.biz ~ '일식' then '일식'
               when s.biz ~ '양식|외국' then '양식·아시안'
             end) as food,
             case
               when b.chain then 'chain'
               when b.chain = false then 'solo'
               when c.kind is not null then case when public.is_branch(s.key) then 'chain' end
               -- 지점이 있거나, 회사·시설 안의 식당이거나, 이름이 겹치면 개인 식당이라고 하지 않는다
               when g.base is not null or public.is_branch(s.key) or s.key ~ '((?<!산)본점|[0-9]호|[0-9]관|별관|본관|직영)\)?$|[0-9]호점|본점\(' then null
               when s.name ~ '\(주\)|\(유\)|㈜|주식회사|유한회사|휴게소|주차장|백화점|아울렛|마트|홈플러스|롯데|신세계|현대|이랜드|풀무원|아워홈|삼성|호텔|리조트|콘도|골프|컨트리|클럽하우스|cc$|병원|대학|센터|조합|농협|축협|수협|공사|재단|법인|시니어클럽|푸드코트|산업|유통|상행|하행|역사|터미널|공항|웨딩|뷔페|컨벤션|코리아|프랜차이즈' then null
               else 'solo'
             end as kind
        from store s left join pg_temp.same_names g on g.base = regexp_replace(s.key, '\(.*$', '') left join brand b on b.id = s.id left join ftc c on c.id = s.id
    )
    update public.restaurants r set food_kind = f.food, store_kind = f.kind
      from found f
     where r.id = f.id and (r.food_kind, r.store_kind) is distinct from (f.food, f.kind);
    commit;
    v_from := v_from + 3000;
    perform pg_sleep(0.5);
  end loop;
end;
$$;

-- 5. 권한. 손님은 나눈 결과만 본다. 사장님은 이 두 칸을 고칠 수 없다
grant select (food_kind, store_kind) on public.restaurants to anon, authenticated;
revoke all on function public.store_key(text), public.is_branch(text), public.food_from_text(text), public.save_ftc_brands(jsonb) from public, anon, authenticated, service_role;
revoke all on procedure public.sort_stores() from public, anon, authenticated, service_role;
grant execute on function public.save_ftc_brands(jsonb) to service_role;

-- 6. 매일 밤 11시 50분(한국 시간)에 다시 나눈다. 메뉴를 채우는 store-facts(11시 30분) 다음이다
select cron.schedule('store-kinds', '50 14 * * *', 'call public.sort_stores()');

select public.accept_security();

commit;

-- 지금 있는 식당 나누기. 위에서 잠근 식당 표를 풀어 준 다음에 한다
call public.sort_stores();

-- 공정위 브랜드 받기 예약. chain-brands 함수를 배포한 다음에 실행한다 (매달 1일 밤 11시 40분, 한국 시간)
-- select cron.schedule('chain-brands', '40 14 1 * *', $$
--   select net.http_post(
--     url := 'https://zggkajpndvzhqfyvhuwo.supabase.co/functions/v1/chain-brands',
--     headers := jsonb_build_object('Content-Type', 'application/json',
--       'x-monitor-key', (select decrypted_secret from vault.decrypted_secrets where name = 'monitor_key')),
--     body := '{}'::jsonb,
--     timeout_milliseconds := 120000
--   );
-- $$);

-- 되돌리기 (앱을 먼저 되돌린다):
--   select cron.unschedule('store-kinds'); select cron.unschedule('chain-brands');
--   drop procedure public.sort_stores(); drop function public.is_branch(text), public.food_from_text(text), public.store_key(text), public.save_ftc_brands(jsonb); drop table public.store_brands, public.ftc_brands;
--   alter table public.restaurants drop column food_kind, drop column store_kind;
