// 국세청에 보낼 내용과 받은 답을 다룬다. Deno 함수와 시험이 함께 쓴다

/** 진위확인에 보낼 내용. 사업자등록번호, 개업일, 대표자 이름만 보낸다 */
export const toRequest = ({ number, ownerName, openedOn }) => ({
  businesses: [{ b_no: number.replace(/\D/g, ''), start_dt: openedOn.replaceAll('-', ''), p_nm: ownerName }],
})

/**
 * 받은 답 → match(셋이 맞고 영업 중), suspended(휴업), closed(폐업), mismatch(맞지 않음).
 * 아는 모양이 아니면 null을 준다. 모르는 답을 맞다고 여기지 않는다.
 */
export function readAnswer(body, number) {
  const answer = body?.data?.[0]
  if (body?.data?.length !== 1 || answer.b_no !== number.replace(/\D/g, '')) return null
  if (answer.valid === '02') return 'mismatch'
  if (answer.valid !== '01') return null
  return { '01': 'match', '02': 'suspended', '03': 'closed' }[answer.status?.b_stt_cd] ?? null
}
