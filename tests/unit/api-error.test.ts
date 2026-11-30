import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { API_ERROR_STATUS, codeFromStatus, isApiErrorBody, issuesToDetails } from '#shared/core/api-error'

describe('issuesToDetails()', () => {
  it('đổi lỗi Zod thành { "đường.dẫn": "thông báo" }', () => {
    const schema = z.object({
      lines: z.array(z.object({ quantity: z.number().int().positive() })),
      note: z.string().max(5),
    })
    const r = schema.safeParse({ lines: [{ quantity: 1 }, { quantity: 0 }], note: 'quá dài' })
    expect(r.success).toBe(false)
    const details = issuesToDetails(r.error!.issues)
    expect(Object.keys(details).sort()).toEqual(['lines.1.quantity', 'note'])
  })
  it('chỉ giữ lỗi đầu tiên của mỗi trường; lỗi gốc dùng khoá "_"', () => {
    expect(issuesToDetails([
      { path: ['a'], message: 'lỗi 1' },
      { path: ['a'], message: 'lỗi 2' },
      { path: [], message: 'lỗi chung' },
    ])).toEqual({ a: 'lỗi 1', _: 'lỗi chung' })
  })
})

describe('codeFromStatus()', () => {
  it('ánh xạ HTTP status sang mã lỗi', () => {
    expect(codeFromStatus(401)).toBe('UNAUTHENTICATED')
    expect(codeFromStatus(404)).toBe('NOT_FOUND')
    expect(codeFromStatus(500)).toBe('INTERNAL')
    expect(codeFromStatus(503)).toBe('INTERNAL')
  })
  it('mỗi mã lỗi có HTTP status khớp với BE/api.md', () => {
    expect(API_ERROR_STATUS.PRICE_CHANGED).toBe(409)
    expect(API_ERROR_STATUS.MFA_REQUIRED).toBe(403)
    expect(API_ERROR_STATUS.BUSINESS_RULE).toBe(422)
  })
})

describe('isApiErrorBody()', () => {
  it('nhận đúng định dạng, từ chối mã lạ', () => {
    expect(isApiErrorBody({ code: 'NOT_FOUND', message: 'x' })).toBe(true)
    expect(isApiErrorBody({ code: 'HACKED', message: 'x' })).toBe(false)
    expect(isApiErrorBody(null)).toBe(false)
  })
})
