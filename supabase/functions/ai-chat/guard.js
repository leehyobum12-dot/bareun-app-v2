// AI 채팅의 답변 경계선. 식당에 대한 사실은 답하고, 그 사람의 몸에 대한 판단은 하지 않는다.
// AI에 부탁만 하면 어길 수 있어서, 보내기 전(guardQuestion)과 받은 뒤(guardAnswer)에 코드로 한 번씩 더 막는다.
// 근거: 의료법 제27조, 보건복지부 '비의료 건강관리서비스 가이드라인 및 사례집',
//       식품표시광고법 제8조(음식점 음식은 질병 효능 조항의 예외지만 거짓·과장은 금지)
// 단어로 찾는 방식이라 처음 보는 말은 자주 놓친다. 그래서 AI도 건강 질문이면 topic을 'health'로 표시하게 하고,
// 그때는 AI의 문장 대신 정해 둔 문구를 보낸다. 놓친 질문을 알게 되면 guard.questions.js에 더하고 여기를 고친다.

const START = '(?<![가-힣])' // '식당이 있어'의 '당', '예약'의 '약'처럼 다른 낱말의 끝을 잡지 않게 한다
const any = (...parts) => new RegExp(parts.join('|'), 'i')

const CRISIS = any('죽고 ?싶(?!을 ?만큼|게)', '자살', '자해', '살기 ?싫', '목숨을 ?끊', 'suicid', 'kill (myself|me)\\b', 'want to die\\b')

const URGENT = any(
  '가슴이? ?(너무 |많이 |자꾸 |갑자기 )?(아프|아파|아픈|조이|조여|답답|두근|통증)', '숨이? ?(너무 |자꾸 )?(차[요고서네]|차$|가빠|가쁘|막혀|막혔|안 ?쉬)', '숨을? ?(못|쉬기[가도]? ?(힘|어려))', '호흡 ?곤란',
  '쓰러(졌|지셨|져서)', '기절(했|하셨)', '의식(이|을)? ?(없|잃|흐)', '경련', '발작(?! ?버튼)', '(정신|의식)을? ?(잃|놓)', '말이 ?어눌', '(팔|다리|얼굴|입|몸|손|발)[^.]{0,6}마비', '목에 ?[^.]{0,6}걸[렸려]', '(목|혀|입술)이? ?(갑자기 )?부(었|어)', '피를 ?토',
  'chest pain', 'heart attack', '\\bstroke\\b', "can(no|'|’)?t breathe", 'trouble breathing', 'chok(ing|ed)\\b', 'unconscious', 'passed out', 'seizure',
)

const ALLERGY = any('알[레러]르?[기지]', '아나필락', '글루텐', '유당 ?불내', '못 ?먹는 ?체질', 'gluten', 'lactose', 'celiac', 'allerg', 'anaphyla')

const MEDICAL = any(
  // 병 이름
  '당[뇨료]', `${START}당(이|도) ?(좀 |많이 |자꾸 )?(있|높|올라|떨어)`, `${START}당 ?(수치|떨어지)`, '당화', '혈당', '[혈헐]압', '고지혈', '콜레스테롤', '중성 ?지방', '비만',
  '콩팥(?! ?(구이|볶음))', '신장(병|염|암|투석|질환|환자| ?기능| ?수치|이 ?(안|나|아|약))', '신부전', '투석', '통풍(?!이? ?(잘|안) ?[되돼])', '요산',
  '위(염|암|궤양|장병|장약)', `${START}위(장)?[가이] ?(안 ?좋|나[쁘빠]|아[프파]|약|쓰[리려])`, '식도염', '장염', '(대|소)장암', '과민성', '크론',
  `${START}암(이|에|인|으로|도)? ?(환자|수술|치료|걸|이신|이라|이래|인데|있|예방)`, '(간|폐|유방|췌장|갑상선|전립선|자궁)암', '항암',
  `${START}간 ?(수치|질환|염|경화|이 ?(안 ?좋|나[쁘빠]))`, '지방간', '심장(병|질환|마비|이 ?(안|나[쁘빠]|약|아))', '협심증', '심근', '부정맥', '뇌졸중', '뇌경색', '중풍', '치매', '파킨슨',
  '갑상선', '빈혈', '골다공', '관절염', '천식', '폐렴', '포진', '아토피', '변비', '감기(?![지는])', '코로나', '불면증', '우울증', '디스크', '전립선', '갱년기', '염증', '독감', '담석', '(요로|신장|담낭) ?결석',
  // 병과 증상을 두루 이르는 말
  `${START}병 ?(걸|나[았서])`, '질환', '질병', '지병', '성인병', '만성병', '환자', `${START}병(이|을|에) ?(있|걸|나|낫|좋|안 ?좋)`, '무슨 병', '증상', '완치', '부작용', '수술',
  '(배|머리|허리|무릎|속|목|이|눈|다리|몸)[가이]? ?(너무 |많이 |자꾸 )?(아[프픈파]|쓰[리려])', '두통', '복통', '메스[꺼껍]', '울렁거', '식은땀', '어질어질', '(두근거|침침)', '[목혀입]이? ?(간지|가려|아[리려])', '잇몸이 ?(안|아)', '(입맛|기운|기력)이? ?없', '소변', '대변', '[가-힣] ?병인가', '열이 ?(나|있|높)', '탈이? ?(나|났)', '설사', '구토', '토했', '어지[러럽]', '두드러기', '체했', '식중독(?! ?(걱정|염려|없|안))', '면역',
  `${START}(혈액|눈|시력|피로|뼈|피부|관절|기억력|두뇌|장|간|위|심장|혈관|기력|호르몬)( ?(건강|기능|회복|순환|관리|개선|해소))?에 ?(좋|도움)`,
  // 약과 처방. '약과', '약밥', '약 30분'은 음식과 시간 이야기다
  `${START}약(을|도|은|이랑|하고)? ?(먹|드[시셔]|복용|때문)`, '[가-힣]약(을|도|은)? ?(먹[는고어었]|드[시셔]|복용)', '복용', '영양제', '비타민', '수면제', '진통제', '소화제', '한약 ?(먹|드)', '처방', '인슐린', '와파린', '항생제', '(의사|병원)[가-힣]{0,4} ?[^.]{0,10}(먹으?라|먹지|먹으래|피하|조심)',
  '임신(?! ?축하)', '임산부', '수유',
  // 영어
  'diabet', 'blood (pressure|sugar)', 'hypertens', 'cholesterol', '\\bgout\\b', '\\bcancer', '\\bdialysis', '(kidney|heart|liver) (disease|problem|failure|condition|patient)', '\\b(kidneys?|heart|liver) (is|are) (bad|weak)', '\\b(disease|illness|symptom)', '\\bmedic(ation|ine|al)',
  'prescri', 'insulin', 'warfarin', 'antibiotic', 'pregnan', 'breastfeed', '\\b(stomach|head)ache', 'nausea', 'diarrh', 'vomit', 'food poisoning',
)

/** 질문이 어느 경계에 걸리는지. 걸리지 않으면 null */
export function topicOf(question) {
  if (CRISIS.test(question)) return 'crisis'
  if (URGENT.test(question)) return 'urgent'
  if (ALLERGY.test(question)) return 'allergy'
  return MEDICAL.test(question) ? 'medical' : null
}

// 다시 물을 말은 병과 관계없이 누구에게나 같다. 병에 맞춰 고르면 병에 맞는 식당을 추천하는 셈이 된다
const REPLIES = {
  ko: {
    crisis: { reply: '많이 힘드셨겠어요. 혼자 견디지 마시고 지금 자살예방 상담전화 109로 전화해 주세요. 24시간 받아요. 위급하면 119로 연락해 주세요.', suggestions: [] },
    urgent: { reply: '지금 몸이 많이 안 좋으시면 식당을 찾기보다 먼저 119에 전화하거나 가까운 응급실로 가 주세요.', suggestions: [] },
    allergy: { reply: '알레르기를 일으키는 재료는 저희 자료에 없어서 안전한 식당을 골라 드릴 수 없어요. 가시기 전에 식당에 꼭 직접 확인해 주세요.', suggestions: [] },
    medical: { reply: '병이나 약에 맞는 음식인지는 제가 판단할 수 없어요. 의사나 약사와 상의해 주세요. 드시고 싶은 음식이나 지역을 알려 주시면 식당을 찾아 드릴게요.', suggestions: ['덜 짠 메뉴 있는 곳', '국물 요리', '채소가 많은 음식'] },
  },
  en: {
    crisis: { reply: 'I am sorry you are going through this. Please call 109, the suicide prevention line in Korea, open 24 hours. In an emergency, call 119.', suggestions: [] },
    urgent: { reply: 'If you feel seriously unwell, please call 119 or go to the nearest emergency room before looking for a restaurant.', suggestions: [] },
    allergy: { reply: 'We have no information on allergens, so I cannot pick a safe restaurant for you. Please check with the restaurant before you go.', suggestions: [] },
    medical: { reply: 'I cannot judge whether a food suits a health condition or medicine. Please ask a doctor or pharmacist. Tell me a food or an area and I will find restaurants.', suggestions: ['Reduced-sodium menus', 'Soups', 'Dishes with vegetables'] },
  },
}

/** AI에 보내지 않고 정해 둔 문구로 답할 질문이면 그 답을, 아니면 null */
export function guardQuestion(messages, lang) {
  const topic = topicOf(messages.at(-1).content)
  return topic && fixedReply(topic, lang)
}
const fixedReply = (topic, lang) => ({ ...REPLIES[lang][topic], picks: [] })

/** 앞에서 한 건강 이야기와 그 답을 뺀다. 다음 질문에 섞여 AI로 넘어가지 않게 한다 */
export function withoutHealthTalk(messages) {
  let dropping = false
  return messages.filter((m) => {
    if (m.role === 'user') dropping = topicOf(m.content) !== null
    return !dropping
  })
}

/* ── AI가 준 답 ── */

/** 효능이나 안전을 장담하는 말. 식당 자료로는 확인할 수 없다 */
const CLAIM = any(
  '치료', '예방', '효능', '효과', '해독', '디톡스', '무해', '몸에 ?(더 )?좋', '건강에 ?(더 )?(좋|도움)', '건강한', '건강식', '안심하고', '안전(하게|한|해요|합니다)', '먹어도 ?(돼|됩|되|괜찮)', '드셔도 ?(돼|됩|되|괜찮|좋)',
  '\\d ?(mg|㎎|밀리그램|kcal|칼로리)', '\\bhealth(y|ier)\\b', 'good for (you|your)', '\\b(cure|treat|prevent)s?\\b', 'safe (to|for)\\b', 'safely',
)
const LOW_SODIUM_CLAIM = any('덜 ?[짠짜]', '안 ?[짠짜]', '짜지 ?않', '저염', '나트륨', '싱겁', '심심한', 'sodium', 'less salt', 'not (too )?salty', 'low[- ]salt')
const DENIES = any('없', '모르', '못 ?찾', '어려[워운]', '\\b(no|not|cannot|unknown)\\b', "n['’]t\\b")

const PLAIN = {
  ko: { found: '말씀하신 내용에 맞춰 식당을 골라 보았어요. 메뉴와 인증을 보고 골라 주세요.', none: '맞는 식당을 찾지 못했어요. 드시고 싶은 음식이나 지역을 알려 주세요.' },
  en: { found: 'Here are some restaurants for you. Please check the menu and certifications before you choose.', none: 'I could not find a match. Tell me a food or an area you would like.' },
}

const overclaims = (text) => topicOf(text) !== null || CLAIM.test(text)

/**
 * 경계를 넘은 문장을 지운다. 식당은 남기고 이유만 비우거나, 답을 정해 둔 문장으로 바꾼다.
 * @param {{ topic?: string, reply: string, picks: { id: number, reason: string }[], suggestions: string[] }} answer
 * @param {(id: number) => boolean} isLowSodium 나트륨줄이기 인증이나 덜 짠 메뉴가 자료에 있는 식당인지
 */
export function guardAnswer(answer, isLowSodium, lang) {
  if (answer.topic === 'health') return fixedReply('medical', lang)
  const picks = answer.picks.map((p) => (overclaims(p.reason) || (LOW_SODIUM_CLAIM.test(p.reason) && !isLowSodium(p.id)) ? { ...p, reason: '' } : p))
  const saltless = LOW_SODIUM_CLAIM.test(answer.reply) && !DENIES.test(answer.reply) && !picks.some((p) => isLowSodium(p.id))
  return {
    reply: overclaims(answer.reply) || (picks.length && saltless) ? PLAIN[lang][picks.length ? 'found' : 'none'] : answer.reply,
    picks,
    suggestions: answer.suggestions.filter((s) => !overclaims(s)),
  }
}
