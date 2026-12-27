// domains/stamps/lib/kinds.js — 저장의 세 가지. key는 supabase/sql/save_kinds.sql의 keep_store가 받는 값
// 방문으로 받는 '단골 도장'(stamps.js의 REGULAR)과 달리, 단골 저장은 회원이 직접 고른다

export const KINDS = [
  {
    key: 'regular', icon: 'star', name: '단골', saved: '단골에 저장했어요. 인증이나 영업시간이 바뀌면 알려 드릴게요.',
    about: '자주 가는 식당이에요. 인증이나 영업시간이 바뀌면 알려 드려요.',
    empty: '자주 가는 식당에서 ‘단골’을 누르면 여기에 모여요.',
  },
  {
    key: 'wish', icon: 'bookmark', name: '관심', saved: '관심에 저장했어요. 인증이나 영업시간이 바뀌면 알려 드릴게요.',
    about: '가 보고 싶은 식당이에요. 인증이나 영업시간이 바뀌면 알려 드려요.',
    empty: '가 보고 싶은 식당에서 ‘관심’을 누르면 여기에 모여요.',
  },
  {
    key: 'together', icon: 'users', name: '같이 고르기', saved: '담았어요. 몇 곳 더 담아 친구에게 보내 보세요.',
    about: '친구와 고를 식당이에요. 2곳에서 5곳을 골라 링크로 보내면 친구가 투표해요.',
    empty: '친구와 갈 만한 식당에서 ‘같이 고르기’를 누르면 여기에 모여요.',
  },
]

/** 한 종류로 저장한 식당 */
export const savedAs = (data, key) => (key === 'together' ? data.together : data.saved.filter((s) => s.kind === key))
