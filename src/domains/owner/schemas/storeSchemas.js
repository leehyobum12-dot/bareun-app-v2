// src/domains/owner/schemas/storeSchemas.js

import { z } from 'zod'
import { PHONE } from '@/core/security/validators'
import { isBizNumber, isPastDate } from '../lib/bizInfo'

// 보안 정책(CSP)이 막는 new Function을 시도하지 않게 한다
z.config({ jitless: true })

/* [공통] 전화번호: 빈 문자열 허용 (선택 입력) */
const phoneSchema = z
  .string()
  .regex(PHONE, '연락처 형식이 올바르지 않습니다. (예: 064-123-4567)')
  .or(z.literal(''))
  .optional()

/*
 * [공통] 사업자등록번호: 123-45-67890 또는 1234567890
 */
const bizNumberSchema = z
  .string()
  .regex(/^\d{3}-?\d{2}-?\d{5}$/, '사업자등록번호 형식이 올바르지 않습니다. (예: 123-45-67890)')
  .refine(isBizNumber, '없는 번호예요. 사업자등록증을 보고 다시 적어 주세요.')

/* [공통] 여는 시간만 있으면 언제까지 하는지 알 수 없어 손님 화면에 쓸 수 없다. 비우려면 둘 다 비운다 */
const bothTimes = [
  (v) => Boolean(v.open_time) === Boolean(v.close_time),
  { path: ['close_time'], message: '여는 시간과 닫는 시간을 함께 적어 주세요.' },
]

/*
 * StoreEdit — 가게 운영 정보 수정
 */
export const storeEditSchema = z.object({
  // [기존] 운영 정보
  phone: phoneSchema,
  open_time: z.string().optional(),
  close_time: z.string().optional(),
  closed_days: z.string().max(100, '100자 이내로 입력해 주세요.').optional(),
  
  // [추가] 주소 정보
  road_name: z.string().min(1, '주소를 입력해 주세요.'),
  lot_num: z.string().optional(),
  si: z.string().min(1, '시/도 정보가 필요합니다.'),
  emd: z.string().min(1, '읍/면/동 정보가 필요합니다.'),
  lat: z.number({ required_error: '좌표가 필요합니다. 주소 검색을 사용해 주세요.' }).nullable(),
  lng: z.number({ required_error: '좌표가 필요합니다. 주소 검색을 사용해 주세요.' }).nullable(),
}).refine(...bothTimes)

/*
 * MenuManager — 메뉴·영양소 관리
 */
export const menuSchema = z.object({
  main_menu: z.string().min(1, '대표 메뉴 이름을 입력해 주세요.').max(40, '40자 이내로 입력해 주세요.'),
  est_sodium_mg: z.string()
    .min(1, '나트륨 함량을 입력해 주세요. (모르면 대략적인 추정치)')
    .refine((v) => Number(v) > 0 && Number(v) <= 20000, '1~20,000 사이의 숫자로 입력해 주세요.'),
  avoid_tags: z.array(z.string()),
})

/*
 * StoreRegistration — 신규 등록 / 연동 서류 제출
 * (Phase 2-d에서 적용)
 */
export const storeRegistrationSchema = z.object({
  store_name: z.string().min(1, '가게 이름을 입력해 주세요.').max(40, '40자 이내로 입력해 주세요.'),
  biz_type: z.string().min(1, '업종을 선택해 주세요.'),
  phone: phoneSchema,
  road_name: z.string().min(1, '주소를 검색해 주세요.'),
  lot_num: z.string().optional(),
  si: z.string().optional(),
  emd: z.string().optional(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  business_days: z.array(z.string()),
  open_time: z.string().optional(),
  close_time: z.string().optional(),
  closed_days: z.string().max(100).optional(),
  certs: z.array(z.string()),
  biz_reg_number: bizNumberSchema,
  owner_name: z.string().trim().min(2, '대표자 이름을 적어 주세요.').max(50, '50자 이내로 입력해 주세요.'),
  opened_on: z.string().refine(isPastDate, '개업일을 숫자 8자리로 적어 주세요. (예: 2015-03-02)'),
}).refine(...bothTimes)
