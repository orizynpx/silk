import assert from 'node:assert/strict'
import { hashPassword, signSession, verifyPassword, verifySession } from './auth.ts'

const hash = hashPassword('secret123')
assert.equal(verifyPassword('secret123', hash), true)
assert.equal(verifyPassword('wrongpass', hash), false)

const secret = 'test-secret'
const token = signSession(
  { id: '1', identifier: '2410817210007', full_name: 'Test', role: 'student' },
  secret
)
const parsed = verifySession(token, secret)
assert.equal(parsed?.identifier, '2410817210007')
assert.equal(verifySession(`${token}tampered`, secret), null)
console.log('auth.check passed')
