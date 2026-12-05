import { describe, expect, it } from 'vitest'
import { linkPassword, passwordQuery } from './route'

describe('link password', () => {
  it('writes a query that reads back as the same password', () => {
    for (const password of ['paper lantern (test only)', 'a+b=c&d#e?f', '%41 not an escape', '纸灯笼', '']) {
      expect(linkPassword(passwordQuery(password))).toBe(password)
    }
    expect(passwordQuery('a b+c')).toBe('?pwd=a+b%2Bc')
    expect(passwordQuery(null)).toBe('')
  })

  it('reads only the first password and ignores the rest of the query', () => {
    expect(linkPassword('?tag=shared&pwd=one&pwd=two')).toBe('one')
    expect(linkPassword('?pwd=a%20b+c')).toBe('a b c')
    expect(linkPassword('?tag=shared')).toBeNull()
    expect(linkPassword('')).toBeNull()
  })
})
