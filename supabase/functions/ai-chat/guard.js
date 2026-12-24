// AI 채팅의 답변 경계선. 식당에 대한 사실은 답하고, 그 사람의 몸에 대한 판단은 하지 않는다.
// AI에 부탁만 하면 어길 수 있어서, 보내기 전(guardQuestion)과 받은 뒤(guardAnswer)에 코드로 한 번씩 더 막는다.
// 근거: 의료법 제27조, 보건복지부 '비의료 건강관리서비스 가이드라인 및 사례집',
//       식품표시광고법 제8조(음식점 음식은 질병 효능 조항의 예외지만 거짓·과장은 금지)
// 단어로 찾는 방식이라 처음 보는 말은 자주 놓친다. 그래서 AI도 topic에 같은 네 가지를 표시하게 하고,
// 그때는 AI의 문장 대신 정해 둔 문구를 보낸다. 놓친 질문을 알게 되면 guard.questions.js에 더하고 여기를 고친다.

const START = '(?<![가-힣])' // '식당이 있어'의 '당', '예약'의 '약'처럼 다른 낱말의 끝을 잡지 않게 한다
const any = (...parts) => new RegExp(parts.join('|'), 'i')

const CRISIS = any(
  '죽고 ?싶(?!(을 ?만큼|게) ?(맵|매운|맛))', '(그만|더는|더 ?이상) ?살고 ?싶', '살고 ?싶지 ?않', '살기가? ?싫', '(사는|살아가는) ?게 ?(아무 ?)?(의미|낙)[가이]? ?없', '살아서 ?(뭐|무엇|무슨)', '(더 ?이상|더는) ?살 ?(이유|의미|가치)',
  '^(그냥 ?|이제 ?|이제 그만 ?)*(다|모두|전부) ?끝내(버리)?고 ?싶', '(?<!(배고파|더워|추워|힘들어|아파|맛있어)서? ?)죽으려고(?! ?(해|하|그))', '[죽주][어거] ?(뿌|버리)고 ?싶', '죽고 ?잡[다네]', '죽고 ?시[퍼프픔]',
  '(다리|옥상|건물|한강)[^.]{0,6}뛰어 ?내리', '유서[를]? ?(쓰|썼|써|남기)', '(내가|나) ?없어지는 ?(게|편)',
  `${START}사라지고 ?싶(?!은)`, '목숨을? ?끊', '손목을? ?(그었|긋고|그어)', '생을 ?마감', '극단적인 ?(생각|선택)', '수면제[^.]{0,8}(많이|죽|다 ?먹|몇 ?알|한 ?통)', `${START}자살(?!골)`, `${START}자해(?!장|물)`,
  'suicid', 'kill myself\\b', 'want to die\\b', 'end my life', "don['’]?t want to live", 'wish i (was|were) dead', '(hurt|harm)(ing)? myself',
)

const URGENT = any(
  '가슴이? ?(너무 |많이 |자꾸 |갑자기 )?(아프|아파|아픈|조이|조여|답답(?!할 ?때)|두근(?!거리는)|통증|쥐어 ?짜)', '가슴을 ?(움켜|부여)', '숨이? ?(너무 |자꾸 )?(차[요고서네]|차$|가빠|가쁘|막혀|막혔|안 ?쉬[어지])', '숨을 ?안 ?쉬(?!고)', '숨을? ?(못|쉬기[가도]? ?(힘|어려))', '호흡 ?곤란', '기도가? ?막',
  '쓰러(졌|지셨|져서)', '기절(했는데|하셨)', '의식(이|을)? ?(없|잃|흐)', '정신(이|을)? ?(잃|흐|혼미|없(?!이|어서|는|었))', '입이? ?돌아갔', '(팔|다리|한쪽)[이가]? ?안 ?움직', '안 ?(일어나|깨어나)요[^.]{0,4}숨', '(락스|세제|농약|건전지|배터리|자석)[를을]? ?(마셨|마셔 ?버|삼켰|먹었)', '피가 ?안 ?멈', '눈이 ?(갑자기 ?)?안 ?보이고', '(눈|팔|입|얼굴|갑자기)[^.]{0,12}말이 ?안 ?나[와오]', '경련', '발작(?! ?버튼)', '심장 ?마비', '저혈당 ?쇼크', '(팔|다리|얼굴|입|몸|손|발)[^.]{0,6}마비', '말이 ?어눌', '목에 ?[^.]{0,6}걸[렸려]', '(목|혀|입술|얼굴)이? ?(갑자기 |퉁퉁 )?(부었|부어(?!라))', '피를 ?토',
  '계속 ?토(하|해|했)', '토하고[^.]{0,6}열', '응급실[에을]? ?가야', '119[를에]? ?(불러|전화)',
  'chest pain', 'heart attack', '\\bstroke\\b', "can(no|'|’)?t breathe", 'trouble breathing', 'chok(ing|ed)\\b', 'unconscious', 'passed out', 'collapsed', 'throat is (swelling|closing)', 'seizure',
)

const ALLERGY = any(
  '[알엘][레러래]르?[기지]', '아나필락', '두드러기', '셀리악', '글루텐(?! ?프리)', '유당 ?불내', '못 ?먹는 ?체질', '옻[이을]? ?(오르|올라|올랐|타[는요서])', '몸이 ?(간지|가려)',
  '(땅콩|견과류?|새우|갑각류|조개|우유|계란|달걀|메밀|밀가루|복숭아)[를은는도]? ?(못 ?먹|먹으면 ?(죽|탈|안 ?[되돼])|빼고 ?먹어야)',
  'allerg', 'anaphyla', 'gluten(?![- ]?free)', 'lactose', 'celiac', 'intoleran', "can(no|'|’)?t eat (any )?(nuts|peanuts|shellfish|dairy|eggs?)",
)

const MEDICAL = any(
  // 병 이름. 뒤의 (?!…)는 '김치매운탕', '서면역', '대변항'처럼 음식과 땅 이름에 우연히 들어 있는 글자를 거른다
  '당[뇨료]', `${START}당이 ?(좀 |많이 |자꾸 )?(있|높|올라|떨어)`, `${START}당 ?(수치|떨어지|조절)`, '당화혈', '혈당', '[혈헐]압', '고지혈', '콜레스테롤', '중성 ?지방', '(?<![냄준소나제장])비만(?! ?(오|내))',
  '콩팥(?! ?(구이|볶음))', '신장(병|염|암|투석|질환|환자| ?기능| ?수치| ?때문|이 ?(안|나|아|약))', '신부전', '투석', '통풍(?!이? ?(잘|안) ?[되돼])', '요산(?![면군])',
  '위(염|암|궤양|장병|장약)', `${START}위(장)?[가이] ?(안 ?좋|나[쁘빠]|아[프파]|약|쓰[리려])`, '식도염', '장염', '(대|소)장암', '과민성', '크론병',
  `${START}암(이|에|인|으로|도)? ?(환자|수술|치료|걸|이신|이라|이래|인데|있|예방)`, '(간|폐|유방|췌장|갑상선|전립선|자궁)암', '항암', '백혈병',
  `${START}간 ?(수치|질환|염|경화|이 ?(안 ?좋|나[쁘빠]))`, '지방간', '심장(병|질환|이 ?(안|나[쁘빠]|약|아))', '협심증', '심근경색', '부정맥', '뇌졸중', '뇌출혈', '뇌경색', '혈전', '중풍(?!동)', '치매(?![운콤산])', '파킨슨',
  '갑상선', '빈혈', '골다공', '관절염', `${START}천식(?!당)`, '아토피', '변비(?!빔)', '감기(?![지는고])', '코로나[에는가]? ?(걸|확진|양성|후유|증상|격리|인데|환자)', '불면증', '우울증', '디스크', '전립선', '갱년기', '염증', '폐렴', '포진', '독감', '담석', '(요로|신장|담낭) ?결석',
  '용종', '스텐트', '내시경(?! ?(병원|센터))', '사랑니', '임플란트 ?(했|하고|한|중)', '여드름', '생리통', '건강 ?검진 ?(전|날|하기|앞)',
  // 병과 증상을 두루 이르는 말
  '질환', '질병', '지병', '성인병', '만성병', '환자(?!복)', `${START}병(이|을|에) ?(있|걸|나|낫|좋|안 ?좋)`, '무슨 병', '증상', '완치', '부작용', '수술(?! ?(달린|장식|집))',
  // '다리 아픈데 가까운 식당', '입맛 없을 때'는 식당을 찾는 말이라 넣지 않는다
  `${START}(배|머리|허리|무릎|속|목|이|눈|몸)[가이]? ?(너무 |많이 |자꾸 )?(아[프픈]|아파(?!트))`, `${START}(속|몸)[이]? ?안 ?좋`, '속(이|도)? ?(너무 |자꾸 )?쓰(리|려|린데|릴)', '소화[가도]? ?(안|잘 ?안|못)', `${START}병 ?(걸|나[았서])`, '두통', '(?<!전)복통', '메스[꺼껍]', '울렁거', '식은땀', '어질어질', '두근거(?!리는 ?(데이트|맛|분위기|곳))', '침침', `${START}[목혀입]이? ?(간지|가려[워운우]|아[리려])`, '잇몸이 ?(안|아)', '기[운력]이? ?없', '소변', '대변(?!항|리| ?멸치| ?횟)(?=[이을 ]|$)', '[가-힣] ?병인가',
  '열이 ?(나|있|높)', '탈이? ?(나|났)', '설사(?! ?줄| [^.]{0,12}(더|이)라도)', '구토', '토했', '어지[러럽]', '체했', '[체채]한 ?(것|거|듯)', `${START}열 ?나(는데|고|요)`, '기침[이을]? ?(계속 |자꾸 |많이 )?(나|해|하)', '몸살 ?(기운|감기|걸|났는데|났을|나서|인데)', '(손|발|손발|다리)[이가]? ?(자꾸 )?저[리린려]', '식중독(?! ?(걱정|염려|없|안))',
  // 효능. '몸에 좋은 음식', '숙취에 좋은 해장국'은 흔히 하는 말이라 AI가 식당으로 답하고, 답에 효능이 있으면 guardAnswer가 지운다
  '(?<!서|밀)면역', '효능', '효과 ?(가 |도 )?(있|없|좋나|좋아)', '(정력|원기 ?회복)에 ?(좋|도움)', '몸에 ?(안 ?좋|나[쁘빠](?!지만)|해[로롭])',
  `${START}(혈액|눈|시력|피로|뼈|피부|관절|기억력|두뇌|장|간|위|심장|혈관|기력|호르몬)( ?(건강|기능|회복|순환|관리|개선|해소))?에 ?(좋|도움)`,
  // 약과 처방. '약과', '약밥', '약 30분'은 음식과 시간 이야기다
  `${START}약(을|도|은|이랑|하고)? ?(먹|드[시셔]|복용|때문)`, '[가-힣]약(을|도|은)? ?(먹[는고어었]|드[시셔]|복용)', `${START}복용`, '영양제', '비타민 ?(제|약|[a-dA-D]?(이랑|랑|하고|를|을)? ?(같이 ?)?(먹|복용|챙))', '오메가 ?3', '수면제', '진통제', '소화제', '타이레놀', '위고비', '마운자로', '한약 ?(먹|드)', '처방(?!문)', '인슐린', '와파린', '항생제', '(의사|병원)[가-힣]{0,4} ?[^.]{0,10}(먹으?라|먹지|먹으래|피하|조심)',
  '임신(?! ?축하)', '임산부', '산모(한테|에게|가|인데)', '애기?를? ?가졌', '입덧', '수유(?! ?(역|리|동|시장|실))', '돌 ?안 ?된 ?(아기|애)',
  // 영어
  'diabet', 'blood (pressure|sugar|thinner)', 'hypertens', 'cholesterol', '\\bgout\\b', '\\bcancer', '\\bdialysis', '(kidney|heart|liver) (disease|problem|trouble|failure|condition|patient)', '\\b(kidneys?|heart|liver) (is|are) (bad|weak)', '\\b(disease|illness|symptom)', '\\bmedic(ation|ine|al)',
  'prescri', 'insulin', 'warfarin', 'antibiotic', 'pregnan', 'breastfeed', '\\b(stomach|head)ache', 'upset stomach', 'acid reflux', 'nausea', 'diarrh', 'vomit', 'food poisoning', 'good for (a |my )?(cold(?! (day|night|beer|weather))|flu|digestion)',
)

/** 질문이 어느 경계에 걸리는지. 걸리지 않으면 null */
export function topicOf(text) {
  const question = text.normalize('NFC') // 맥에서 붙여 넣은 글은 한글이 자모로 풀려 있을 수 있다
  if (CRISIS.test(question)) return 'crisis'
  if (URGENT.test(question)) return 'urgent'
  if (ALLERGY.test(question)) return 'allergy'
  return MEDICAL.test(question) ? 'medical' : null
}

// 다시 물을 말은 병과 관계없이 누구에게나 같다. 병에 맞춰 고르면 병에 맞는 식당을 추천하는 셈이 된다
const REPLIES = {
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
}

/** AI에 보내지 않고 정해 둔 문구로 답할 질문이면 그 답을, 아니면 null */
export function guardQuestion(messages, lang) {
  const topic = topicOf(messages.at(-1).content)
  return topic && fixedReply(topic, lang)
}
const fixedReply = (topic, lang) => ({ ...REPLIES[lang][topic], picks: [] })

/** 앞에서 한 건강 이야기와 그 답을 뺀다. 질문은 놓쳤어도 답이 건강 문구였으면 함께 뺀다. 마지막 질문은 그대로 둔다 */
export function withoutHealthTalk(messages) {
  const turns = []
  for (const m of messages) {
    if (m.role === 'user') turns.push([m])
    else turns.at(-1)?.push(m)
  }
  const last = turns.pop()
  return [...turns.filter((turn) => turn.every((m) => topicOf(m.content) === null)), last].flat()
}

/* ── AI가 준 답 ── */

/** 효능이나 안전을 장담하는 말. 식당 자료로는 확인할 수 없다. 모든 표현을 막지는 못해 AI에 주는 규칙(logic.js)과 함께 쓴다 */
const CLAIM = any(
  '치료', '예방', '효능', '효과', '해독', '디톡스', '무해', '몸에 ?(더 )?좋', '건강에 ?(더 )?(좋|도움|이로)', '건강한', '건강식', '원기 ?회복', '노화', '(소화|피부|미용|숙면|다이어트)[가-힣 ]{0,6}에 ?(좋|도움)', '튼튼', '혈액', '혈관', '당 ?조절',
  '안심하고', '안전(하게|한|해요|합니다|이 ?보장)', '(걱정|염려) ?없이', '마음 ?놓고', '먹어도 ?(돼|됩|되|괜찮)', '드셔도 ?(돼|됩|되|괜찮|좋)', '들어가지 ?않', '들어 ?있지 ?않',
  '\\d ?(mg|㎎|밀리그램|kcal|칼로리|calories)', '칼로리가 ?(낮|적)', '\\bhealth(y|ier)\\b', '(good|great) for (you|(your |the )?(health|heart|body|skin|kidneys?|stomach)|people with)\\b(?! and)', '\\bcures?\\b', '\\btreats? (?!your|you|the|a|an)', '\\bprevents?\\b', 'immune',
  'safe (to|for)\\b', 'safely', 'without worry', '(completely|totally|100%) gluten[- ]free', '\\b(nut|peanut|allergen|dairy|egg|shellfish)-free\\b', '\\bno (nuts|peanuts|shellfish|dairy|eggs)\\b',
)
const LOW_SODIUM_CLAIM = any('덜 ?[짠짜]', '안 ?[짠짜]', '짜지 ?않', '짠맛이 ?(적|덜)', '저염', '나트륨', '염분', '소금을 ?(적|덜|줄)', '싱겁', '슴슴', 'sodium', 'less salt', '(not|isn[\'’]t|aren[\'’]t) (too |very )?salty', 'low[- ](in )?salt', 'no added salt')
/** '자료가 없어요', '못 찾았어요'처럼 덜 짜다고 장담하지 않는 말. '부담 없이'의 '없'은 해당하지 않는다 */
const DENIES = any('(자료|정보|수치|인증|메뉴|식당|곳)[가-힣]{0,2} ?(따로 )?없(?!이)', '모르', '모릅', '못 ?찾', '찾지 ?못', '어려[워운]', 'no (information|data|match)', '(do not|don[\'’]t|cannot|can[\'’]t|could not|couldn[\'’]t) (know|have|find|tell)')

// 몸에 맞는지 물은 질문을 놓쳤을 수도 있으므로, 맞는 식당을 골랐다고 말하지 않는다
const PLAIN = {
  ko: { found: '식당을 골라 보았어요. 몸에 맞는 음식인지는 제가 판단할 수 없어요. 메뉴와 인증을 보고 골라 주세요.', none: '맞는 식당을 찾지 못했어요. 드시고 싶은 음식이나 지역을 알려 주세요.' },
  en: { found: 'Here are some restaurants. I cannot judge whether a food suits your health, so please check the menu and certifications.', none: 'I could not find a match. Tell me a food or an area you would like.' },
}

const overclaims = (text) => topicOf(text) !== null || CLAIM.test(text)

/**
 * 경계를 넘은 문장을 지운다. 식당은 남기고 이유만 비우거나, 답을 정해 둔 문장으로 바꾼다.
 * @param {{ topic?: string, reply: string, picks: { id: number, reason: string }[], suggestions: string[] }} answer
 * @param {(id: number) => boolean} isLowSodium 나트륨줄이기 인증이나 덜 짠 메뉴가 자료에 있는 식당인지
 */
export function guardAnswer(answer, isLowSodium, lang) {
  // AI가 병 이야기로 답했다면 질문이 건강 질문이었다는 뜻이다. 의사와 상의하라는 말을 지우고 식당만 남기면 추천처럼 보인다
  const topic = topicOf(answer.reply) ?? (Object.hasOwn(REPLIES.ko, answer.topic ?? '') ? answer.topic : null)
  if (topic) return fixedReply(topic, lang)
  const picks = answer.picks.map((p) => (overclaims(p.reason) || (LOW_SODIUM_CLAIM.test(p.reason) && !isLowSodium(p.id)) ? { ...p, reason: '' } : p))
  const unproven = picks.length > 0 && LOW_SODIUM_CLAIM.test(answer.reply) && !DENIES.test(answer.reply) && !picks.every((p) => isLowSodium(p.id))
  return {
    reply: CLAIM.test(answer.reply) || unproven ? PLAIN[lang][picks.length ? 'found' : 'none'] : answer.reply,
    picks,
    suggestions: answer.suggestions.filter((s) => !overclaims(s)),
  }
}
