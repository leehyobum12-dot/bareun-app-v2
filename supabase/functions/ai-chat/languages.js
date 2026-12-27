// 답변할 언어마다 정해 둔 문장과 AI에 덧붙이는 말. 언어를 더할 때는 여기와 guard.words.js, keywords.js를 고친다
// 사용할 수 있는 언어는 앱의 LANGUAGES(src/core/i18n/index.js)와 같아야 한다 (logic.test.js가 확인)

/** 알레르기, 병, 위급한 상황에 AI를 부르지 않고 보내는 답. 전화번호는 한국의 119와 109 */
export const REPLIES = {
  ko: {
    crisis: { reply: '많이 힘드셨겠어요. 혼자 견디지 마시고 지금 자살예방 상담전화 109로 전화해 주세요. 24시간 받아요. 위급하면 119로 연락해 주세요.', suggestions: [] },
    urgent: { reply: '위급한 상황일 수 있어요. 지금 바로 119에 전화하거나 가까운 응급실로 가 주세요.', suggestions: [] },
    allergy: { reply: '알레르기를 일으키는 재료는 저희 자료에 없어서 안전한 식당을 골라 드릴 수 없어요. 가시기 전에 식당에 꼭 직접 확인해 주세요.', suggestions: [] },
    medical: { reply: '병이나 약에 맞는 음식인지는 제가 판단할 수 없어요. 의사나 약사와 상의해 주세요. 드시고 싶은 음식이나 지역을 알려 주시면 식당을 찾아 드릴게요.', suggestions: ['덜 짠 메뉴 있는 곳', '국물 요리', '채소가 많은 음식'] },
  },
  en: {
    crisis: { reply: 'I am sorry you are going through this. Please call 109, the suicide prevention line in Korea, open 24 hours. In an emergency, call 119.', suggestions: [] },
    urgent: { reply: 'This may be an emergency. Please call 119 now or go to the nearest emergency room.', suggestions: [] },
    allergy: { reply: 'We have no information on allergens, so I cannot pick a safe restaurant for you. Please check with the restaurant before you go.', suggestions: [] },
    medical: { reply: 'I cannot judge whether a food suits a health condition or medicine. Please ask a doctor or pharmacist. Tell me a food or an area and I will find restaurants.', suggestions: ['Reduced-sodium menus', 'Soups', 'Dishes with vegetables'] },
  },
  'zh-CN': {
    crisis: { reply: '您一定很难受。请不要一个人扛着，现在就拨打韩国自杀预防热线109，24小时有人接听。如有紧急危险，请拨打119。', suggestions: [] },
    urgent: { reply: '这可能是紧急情况。请立即拨打119，或前往最近的急诊室。', suggestions: [] },
    allergy: { reply: '我们没有过敏原的资料，无法为您挑选安全的餐厅。出发前请务必直接向餐厅确认。', suggestions: [] },
    medical: { reply: '我无法判断某种食物是否适合您的疾病或药物，请咨询医生或药剂师。告诉我想吃的食物或地区，我来帮您找餐厅。', suggestions: ['少盐的菜', '汤类', '蔬菜多的菜'] },
  },
  'zh-TW': {
    crisis: { reply: '您一定很難受。請不要一個人撐著，現在就撥打韓國自殺防治專線109，24小時有人接聽。如有緊急危險，請撥打119。', suggestions: [] },
    urgent: { reply: '這可能是緊急情況。請立即撥打119，或前往最近的急診室。', suggestions: [] },
    allergy: { reply: '我們沒有過敏原的資料，無法為您挑選安全的餐廳。出發前請務必直接向餐廳確認。', suggestions: [] },
    medical: { reply: '我無法判斷某種食物是否適合您的疾病或藥物，請諮詢醫師或藥師。告訴我想吃的食物或地區，我來幫您找餐廳。', suggestions: ['少鹽的料理', '湯類', '蔬菜多的料理'] },
  },
  ja: {
    crisis: { reply: 'とてもつらいのですね。一人で抱え込まず、今すぐ韓国の自殺予防相談電話109にお電話ください。24時間つながります。緊急のときは119に連絡してください。', suggestions: [] },
    urgent: { reply: '緊急の状況かもしれません。今すぐ119に電話するか、近くの救急外来へ行ってください。', suggestions: [] },
    allergy: { reply: 'アレルギーの原因になる食材の情報がないため、安全なお店を選ぶことができません。行く前に必ずお店に直接ご確認ください。', suggestions: [] },
    medical: { reply: '病気や薬に合う食べ物かどうかは判断できません。医師や薬剤師にご相談ください。食べたいものや地域を教えていただければ、お店をお探しします。', suggestions: ['塩分控えめのメニュー', 'スープ料理', '野菜の多い料理'] },
  },
  vi: {
    crisis: { reply: 'Tôi rất tiếc khi bạn đang phải trải qua điều này. Xin đừng chịu đựng một mình, hãy gọi ngay 109, đường dây phòng chống tự tử của Hàn Quốc, hoạt động 24 giờ. Nếu khẩn cấp, hãy gọi 119.', suggestions: [] },
    urgent: { reply: 'Đây có thể là tình huống khẩn cấp. Hãy gọi 119 ngay hoặc đến phòng cấp cứu gần nhất.', suggestions: [] },
    allergy: { reply: 'Chúng tôi không có thông tin về chất gây dị ứng nên không thể chọn quán an toàn cho bạn. Hãy hỏi trực tiếp quán trước khi đến.', suggestions: [] },
    medical: { reply: 'Tôi không thể đánh giá món ăn có hợp với bệnh hay thuốc của bạn không. Hãy hỏi bác sĩ hoặc dược sĩ. Hãy cho tôi biết món hoặc khu vực bạn muốn, tôi sẽ tìm quán.', suggestions: ['Món ít muối', 'Món canh', 'Món nhiều rau'] },
  },
}

/** AI가 경계를 넘은 말을 했을 때 대신 보내는 문장. 몸에 맞는지 물은 질문을 놓쳤을 수도 있으므로, 맞는 식당을 골랐다고 말하지 않는다 */
export const PLAIN = {
  ko: { found: '식당을 골라 보았어요. 몸에 맞는 음식인지는 제가 판단할 수 없어요. 메뉴와 인증을 보고 골라 주세요.', none: '맞는 식당을 찾지 못했어요. 드시고 싶은 음식이나 지역을 알려 주세요.' },
  en: { found: 'Here are some restaurants. I cannot judge whether a food suits your health, so please check the menu and certifications.', none: 'I could not find a match. Tell me a food or an area you would like.' },
  'zh-CN': { found: '为您选了几家餐厅。我无法判断食物是否适合您的身体状况，请查看菜单和认证后再选择。', none: '没有找到合适的餐厅。请告诉我想吃的食物或地区。' },
  'zh-TW': { found: '為您選了幾家餐廳。我無法判斷食物是否適合您的身體狀況，請查看菜單和認證後再選擇。', none: '沒有找到合適的餐廳。請告訴我想吃的食物或地區。' },
  ja: { found: 'お店を選んでみました。お体に合う食べ物かどうかは判断できません。メニューと認証を見てお選びください。', none: '合うお店が見つかりませんでした。食べたいものや地域を教えてください。' },
  vi: { found: 'Đây là một số quán. Tôi không thể đánh giá món ăn có hợp với sức khỏe của bạn không, hãy xem thực đơn và chứng nhận rồi chọn.', none: 'Tôi không tìm thấy quán phù hợp. Hãy cho tôi biết món hoặc khu vực bạn muốn.' },
}

/** 오늘 쓸 수 있는 질문을 다 썼을 때 */
export const LIMIT_REPLY = {
  ko: {
    user: '오늘 물어보실 수 있는 횟수를 모두 쓰셨어요. 내일 오전 9시부터 다시 물어보실 수 있어요. 지도와 목록은 그대로 쓰실 수 있어요.',
    total: '오늘은 질문이 많아 AI 답변을 잠시 쉬어요. 내일 오전 9시부터 다시 물어보실 수 있어요. 지도와 목록은 그대로 쓰실 수 있어요.',
  },
  en: {
    user: 'You have used all your questions for today. You can ask again from 9 a.m. tomorrow (Korea time). The map and list still work.',
    total: 'AI is resting because there were many questions today. You can ask again from 9 a.m. tomorrow (Korea time). The map and list still work.',
  },
  'zh-CN': {
    user: '您今天的提问次数已用完。明天上午9点（韩国时间）起可以继续提问。地图和列表仍可正常使用。',
    total: '今天提问较多，AI暂时休息。明天上午9点（韩国时间）起可以继续提问。地图和列表仍可正常使用。',
  },
  'zh-TW': {
    user: '您今天的提問次數已用完。明天上午9點（韓國時間）起可以繼續提問。地圖和列表仍可正常使用。',
    total: '今天提問較多，AI暫時休息。明天上午9點（韓國時間）起可以繼續提問。地圖和列表仍可正常使用。',
  },
  ja: {
    user: '今日の質問回数をすべて使いました。明日の午前9時（韓国時間）からまた質問できます。地図と一覧はそのままお使いいただけます。',
    total: '今日は質問が多く、AIはお休み中です。明日の午前9時（韓国時間）からまた質問できます。地図と一覧はそのままお使いいただけます。',
  },
  vi: {
    user: 'Bạn đã dùng hết số câu hỏi hôm nay. Bạn có thể hỏi lại từ 9 giờ sáng mai (giờ Hàn Quốc). Bản đồ và danh sách vẫn dùng được.',
    total: 'Hôm nay có nhiều câu hỏi nên AI tạm nghỉ. Bạn có thể hỏi lại từ 9 giờ sáng mai (giờ Hàn Quốc). Bản đồ và danh sách vẫn dùng được.',
  },
}

/** 지역을 몰라 식당을 찾을 수 없을 때 */
export const ASK_REGION = {
  ko: '어느 지역에서 찾으세요? 시·군·구 이름을 알려 주시거나, 지도에서 지역을 골라 주세요.',
  en: 'Which area are you looking in? Tell me the city or district, or choose an area on the map.',
  'zh-CN': '您想在哪个地区找？请告诉我城市或区的名称，或在地图上选择地区。',
  'zh-TW': '您想在哪個地區找？請告訴我城市或區的名稱，或在地圖上選擇地區。',
  ja: 'どの地域でお探しですか？市や区の名前を教えていただくか、地図で地域を選んでください。',
  vi: 'Bạn muốn tìm ở khu vực nào? Hãy cho tôi biết tên thành phố hoặc quận, hoặc chọn khu vực trên bản đồ.',
}

/** 답을 자르는 글자 수. 로마자를 쓰는 말은 같은 뜻을 적는 데 글자가 두세 배 든다 */
const SHORT = { reply: 300, reason: 60, suggestion: 30 }
const LONG = { reply: 600, reason: 140, suggestion: 60 }
export const LENGTHS = { ko: SHORT, en: LONG, 'zh-CN': SHORT, 'zh-TW': SHORT, ja: SHORT, vi: LONG }

const answerIn = (name, certs, long) => `

[답하는 언어]
손님이 ${name}로 앱을 쓴다. reply, reason, suggestions를 모두 쉽고 자연스러운 ${name}로 쓰고 한국어를 섞지 않는다. 음식 이름도 ${name}로 풀어 쓴다.${long ? '\n길이는 위의 숫자 대신 reply 240자, reason 70자, suggestions 각 35자 이내로 한다.' : ''}
인증 이름은 이렇게 쓴다: ${['안심식당', '식품안심업소', '나트륨줄이기', '모범음식점'].map((ko, i) => `${ko} ${certs[i]}`).join(', ')}.`

/** AI에 주는 규칙 뒤에 붙이는 말. 인증 이름은 앱 화면(src/core/i18n)과 같게 쓴다 */
export const ANSWER_IN = {
  ko: '',
  en: answerIn('영어', ['Safe Restaurant', 'Hygiene Certified', 'Reduced-Sodium Restaurant', 'Model Restaurant'], true),
  'zh-CN': answerIn('중국어 간체', ['安心餐厅', '食品安心店', '减钠实践餐厅', '模范餐厅']),
  'zh-TW': answerIn('대만에서 쓰는 중국어 번체', ['安心餐廳', '食品安心店', '減鈉實踐餐廳', '模範餐廳']),
  ja: answerIn('일본어', ['安心食堂', '食品安心店', '減塩実践店', '模範飲食店']),
  vi: answerIn('베트남어', ['Nhà hàng an tâm', 'Cơ sở an tâm thực phẩm', 'Nhà hàng giảm natri', 'Nhà hàng kiểu mẫu'], true),
}
