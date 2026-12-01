import { describe, it, expect } from 'vitest'
import { parseCerts } from './certs'

describe('parseCerts', () => {
  it('parses a single cert', () => {
    expect(parseCerts('안심식당')).toEqual(['안심식당'])
  })
  it('strips array-literal braces and maps legacy alias', () => {
    expect(parseCerts('{나트륨줄이기,안심식당}')).toEqual(['나트륨 줄이기 실천음식점', '안심식당'])
  })
  it('trims, drops empties, de-duplicates', () => {
    expect(parseCerts(' 모범음식점 , ,모범음식점')).toEqual(['모범음식점'])
  })
  it('accepts arrays', () => {
    expect(parseCerts(['식품안심업소'])).toEqual(['식품안심업소'])
  })
  it('handles null and keeps unknown names', () => {
    expect(parseCerts(null)).toEqual([])
    expect(parseCerts('새인증')).toEqual(['새인증'])
  })
})
