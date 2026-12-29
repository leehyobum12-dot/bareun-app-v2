// 도움말 챗봇의 질문과 정해 둔 답. AI를 쓰지 않고, 적은 글은 휴대폰 안에서만 찾아 서버로 보내지 않는다.
// 앱의 화면이나 규칙이 바뀌면 여기 답도 함께 고친다. 답을 모르면 지어내지 않고 문의로 넘긴다.
import { topicOf } from '../../../../supabase/functions/ai-chat/guard.js'
import { REPLIES } from '../../../../supabase/functions/ai-chat/languages.js'

/**
 * key: 주소(?q=)에 쓰는 이름, ask: 단추 글자, answer: 답, to: 바로 가는 [이름, 주소],
 * reason: 문의로 넘길 때 고를 종류(feedback.js의 REASONS.inquiry), words: 적은 글에서 찾는 말.
 * fixes: '안 돼요'라고 적어도 이 답이 도움이 되는 것. 없으면 고장으로 보고 문의로 넘긴다.
 * 위에 있는 것부터 찾으므로, 넓은 말일수록 아래에 둔다
 */
export const TOPICS = [
  {
    key: 'rights', ask: '내 사진이나 글이 쓰였어요', reason: 'etc',
    answer: '내 사진, 글, 얼굴, 상표가 허락 없이 쓰였다면 권리 침해 신고로 보내 주세요. 로그인하지 않아도 보낼 수 있어요.',
    to: ['권리 침해 신고하기', '/help?kind=rights'], fixes: true,
    words: /저작권|초상권|상표권?|명예 ?훼손|권리 ?침해|도용|무단|허락 ?없이|copyright|trademark|defamation|my (photo|picture|face)|版权|版權|侵权|侵權|肖像|著作権|商標|bản quyền/i,
  },
  {
    key: 'withdraw', ask: '회원 탈퇴', reason: 'privacy',
    answer: '마이페이지 맨 아래 ‘회원 탈퇴 및 데이터 삭제’를 누르면 돼요. 탈퇴하면 저장한 정보가 모두 지워지고 되돌릴 수 없어요.',
    to: ['마이페이지로 가기', '/mypage'],
    words: /탈퇴|계정.{0,4}(삭제|지우|지워|없애)|(delete|close|remove) (my )?account|注销|註銷|刪除帳號|删除账号|退会|アカウント.{0,4}削除|xóa tài khoản/i,
  },
  {
    key: 'login', ask: '로그인이 안 돼요', reason: 'error', fixes: true, email: true,
    answer: '카카오나 구글로 로그인할 수 있어요. 창이 열리지 않으면 인터넷 연결을 확인하고 크롬이나 사파리에서 다시 열어 보세요. 가입할 때 쓴 계정과 같은 계정을 골라야 저장한 내용이 보여요.',
    to: ['로그인 화면으로 가기', '/login'],
    words: /로그인|로그 ?아웃|가입|비밀 ?번호|(log|sign)[ -]?(in|up)|password|登录|登入|注册|註冊|ログイン|パスワード|đăng (nhập|ký tài khoản)|mật khẩu/i,
  },
  {
    key: 'owner', ask: '사장님 가게 등록', reason: 'store',
    answer: '마이페이지의 ‘가게 등록하고 사장님 되기’에서 우리 가게를 찾아 등록해 주세요. 사업자등록번호와 사업자등록증 사진이 필요하고, 서류를 확인한 뒤 연결돼요. 정부나 지방자치단체의 인증을 받은 식당만 등록할 수 있어요.',
    to: ['가게 등록하러 가기', '/owner'],
    words: /사장|점주|(우리|제|내|저희) ?(가게|식당|매장)|(가게|식당|매장)[을를]? ?등록|입점|사업자|(my|own a|register a?) ?(restaurant|store|shop)|店主|老板|老闆|登记店铺|登記店鋪|オーナー|店を登録|chủ quán|đăng ký quán/i,
  },
  {
    key: 'wrong', ask: '식당 정보가 틀려요', reason: 'etc',
    answer: '식당 화면에서 ‘정보가 달라요’를 눌러 알려 주세요. 로그인하지 않아도 보낼 수 있고, 확인한 뒤 고쳐요.',
    to: ['식당 찾으러 가기', '/'],
    words: /(정보|전화|번호|영업 ?시간|메뉴|가격|위치|주소|휴무|쉬는 ?날|인증).{0,12}(달라|다르|다른|틀|잘못|바뀌|바뀐|안 ?맞)|폐업|문[을]? ?닫(았|은)|없어진 ?(가게|식당)|wrong|incorrect|outdated|closed down|有误|有誤|错误|錯誤|倒闭|停業|間違|閉店|không đúng|sai thông tin|đóng cửa/i,
  },
  {
    key: 'order', ask: '한국어로 주문하기', reason: 'use',
    answer: '주문할 때 쓸 문장을 고르면 한국어로 크게 보여 드려요. 직원에게 휴대폰을 보여 주세요. 고른 문장은 저장하지 않아요.',
    to: ['주문 카드 열기', '/order'],
    words: /한국어로.{0,6}(주문|말)|주문.{0,6}한국어|주문 ?카드|(order|speak|say).{0,12}korean|(韩语|韓語).{0,4}(点|點|说|說)|韓国語で(注文|話|言)|(gọi món|nói).{0,12}tiếng hàn/i,
  },
  {
    key: 'abroad', ask: '해외 한식당', reason: 'use',
    answer: '한국 정부가 지정한 해외 우수 한식당을 도시별로 볼 수 있어요. 지금 문을 여는지는 가시기 전에 식당에 확인해 주세요.',
    to: ['해외 한식당 보기', '/abroad'],
    words: /해외.{0,8}(한식|식당)|외국에 있는|(abroad|overseas|outside (of )?korea)|(海外|国外|國外).{0,6}(韩|韓|店|餐)|nước ngoài/i,
  },
  {
    key: 'cert', ask: '인증 마크가 뭐예요?', reason: 'etc',
    answer: '식품안심업소, 모범음식점, 나트륨 줄이기 실천음식점, 안심식당은 정부나 지방자치단체가 지정한 식당이에요. 어떤 인증을 받았는지는 식당 화면에 나와요. 맛이나 안전을 저희가 보증한다는 뜻은 아니에요.',
    to: ['식당 찾으러 가기', '/'],
    words: /인증|마크|위생 ?등급|안심 ?식당|안심 ?업소|모범 ?음식점|certifi|认证|認證|認証|chứng nhận/i,
  },
  {
    key: 'reply', ask: '답변은 어디서 봐요?', reason: 'use',
    answer: '답변이 오면 알림으로 알려 드려요. 보낸 문의와 답변은 ‘신고 · 문의’ 화면의 ‘내가 보낸 내용’에서 볼 수 있어요.',
    to: ['보낸 내용 보기', '/help'],
    words: /답변|답장|문의(한|했|하신)|(your|a|any) (reply|response)|回复|回覆|返信|回答|trả lời/i,
  },
  {
    key: 'alerts', ask: '알림 켜고 끄기', reason: 'use', fixes: true,
    answer: '마이페이지의 ‘알림’에서 ‘이 기기에서 알림 받기’를 켜거나 끌 수 있어요. 켜지지 않으면 휴대폰이나 브라우저 설정에서 알림을 허용했는지 확인해 주세요.',
    to: ['알림 설정으로 가기', '/alerts'],
    words: /알림|푸시|notification|push|通知|プッシュ|お知らせ|thông báo/i,
  },
  {
    key: 'location', ask: '내 위치와 개인정보', reason: 'privacy', fixes: true,
    answer: '현재 위치는 휴대폰 안에서 가까운 식당과 가는 길을 찾는 데만 쓰고, 저희 서버로 보내거나 저장하지 않아요. 위치를 찾지 못하면 휴대폰이나 브라우저 설정에서 위치를 허용했는지 확인해 주세요. 다른 정보는 마이페이지의 개인정보처리방침에 적어 두었어요.',
    to: ['마이페이지로 가기', '/mypage'],
    words: /(내|현재|제) ?위치|위치 ?(정보|권한|추적)|gps|개인 ?정보|(건강|질환) ?정보|my location|location (permission|data|access)|privacy|personal (data|info)|定位|我的位置|隐私|隱私|个人信息|個人資料|現在地|位置情報|個人情報|プライバシー|vị trí của tôi|quyền riêng tư/i,
  },
  {
    key: 'language', ask: '언어 바꾸기', reason: 'use',
    answer: '마이페이지의 ‘언어’에서 바꿀 수 있어요. 한국어, 영어, 중국어 간체와 번체, 일본어, 베트남어가 있어요.',
    to: ['마이페이지로 가기', '/mypage'],
    words: /언어|한국어|영어|중국어|일본어|베트남어|language|english|语言|語言|言語|日本語|ngôn ngữ/i,
  },
  {
    key: 'local', ask: '동네 식당 추천하기', reason: 'use',
    answer: '‘동네 손맛’에서 아는 식당을 추천할 수 있어요. 가입한 지 7일이 지난 서로 다른 손님 3명이 추천하면 확인한 뒤 소개해요. 광고비는 받지 않아요.',
    to: ['동네 손맛 보기', '/local'],
    words: /동네 ?손맛|식당[을를]? ?추천(하|할|해)(?! ?주)|recommend a|local flavors|邻家味道|鄰家味道|推荐一家|町の味|hương vị địa phương/i,
  },
  {
    key: 'ai', ask: 'AI 추천이 쉬고 있어요', reason: 'use', fixes: true,
    answer: 'AI 추천은 로그인한 회원만 쓸 수 있고, 하루에 답할 수 있는 양이 정해져 있어요. 다 쓰면 그날은 쉬었다가 다음 날 오전 9시에 다시 시작해요. 지도와 목록은 그대로 쓸 수 있어요.',
    to: ['식당 찾으러 가기', '/'],
    words: /ai ?(추천|채팅|가 |는 |한테|에게|recommend|chat|picks?\b|推荐|推薦|おすすめ|gợi ý)|인공 ?지능/i,
  },
  {
    key: 'stamps', ask: '밥도장과 밥 일기', reason: 'use',
    answer: '식당 화면에서 ‘다녀왔어요’를 누르면 밥도장이 찍히고 밥 일기에도 남아요. 둘 다 마이페이지에서 볼 수 있고, 다른 손님에게는 보이지 않아요.',
    to: ['내 밥도장 보기', '/stamps'],
    words: /도장|뱃지|배지|일기|다녀[왔온]|stamps?\b|badge|diary|印章|日记|日記|スタンプ|con dấu|nhật ký/i,
  },
  {
    key: 'save', ask: '식당 저장하기', reason: 'use',
    answer: '식당 화면에서 단골, 관심, 같이 고르기로 나눠 저장할 수 있어요. 저장한 식당은 마이페이지에 모여 있어요.',
    to: ['저장한 식당 보기', '/saved'],
    words: /저장|단골|즐겨 ?찾기|찜|\bsaved?\b|favou?rites?|bookmark|收藏|保存|お気に入り|lưu quán|đã lưu/i,
  },
]

/** 처음에 보여 줄 질문. 나머지는 '다른 질문 보기'를 눌러야 나온다 */
const FIRST = ['wrong', 'cert', 'withdraw', 'login', 'owner', 'location']
export const topicBy = (key) => TOPICS.find((t) => t.key === key)
export const FIRST_TOPICS = FIRST.map(topicBy)
export const MORE_TOPICS = TOPICS.filter((t) => !FIRST.includes(t.key))

const BROKEN = /안 ?(돼|되|됨|됩|보|떠|뜨|열|나와|나오|눌|들어가|와요)|오류|에러|버그|멈[추춰췄]|튕|먹통|사라[졌지]|does ?n.?t|can.?t|cannot|not working|\berror|\bbug|crash|打不开|打不開|无法|無法|不能|开不了|エラー|できない|できません|開かない|動かない|không (được|mở|hiện)|bị lỗi/i
const HEALTH = '건강이나 알레르기에 맞는 음식인지는 저희가 알려 드릴 수 없어요. 의사나 약사와 상의하고, 재료는 가시기 전에 식당에 직접 확인해 주세요.'

/**
 * 적은 글에 맞는 답을 찾는다.
 * topic: 정해 둔 답이 있음, note: 번역까지 된 위급 안내, health: 건강 이야기, 셋 다 없으면 모르는 질문이라 문의로 넘긴다
 */
export function findAnswer(text, language = 'ko') {
  const question = String(text).normalize('NFC')
  const danger = topicOf(question)
  if (danger === 'crisis' || danger === 'urgent') return { note: REPLIES[language][danger].reply }
  const broken = BROKEN.test(question)
  const topic = TOPICS.find((t) => t.words.test(question))
  if (topic && (!broken || topic.fixes)) return { topic }
  if (danger) return { health: HEALTH }
  return { reason: broken ? 'error' : 'etc' }
}

/* ── 문의로 넘기기: 적은 글을 문의 양식에 미리 넣는다. 로그인하고 돌아와도 남도록 이 탭에만 잠시 둔다 ── */
const DRAFT = 'help-draft'
export function keepDraft(draft) {
  try { sessionStorage.setItem(DRAFT, JSON.stringify(draft)) } catch { /* 저장소를 막아 두면 빈 양식이 열린다 */ }
}
export function readDraft() {
  try { return JSON.parse(sessionStorage.getItem(DRAFT)) ?? {} } catch { return {} }
}
export function dropDraft() {
  try { sessionStorage.removeItem(DRAFT) } catch { /* 넣은 것도 없다 */ }
}
