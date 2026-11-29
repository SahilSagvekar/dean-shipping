import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import prisma from '@/lib/prisma'
vi.hoisted(() => { process.env.JWT_SECRET = 'test-secret-test-secret-test-secret' })
const verify = vi.fn()
vi.mock('@/lib/firebase-admin', () => ({ verifyFirebaseToken: (t: string) => verify(t) }))
import { nationalCandidates, userMatchesPhone } from '@/lib/phone-match'
import { POST as login } from '@/app/api/auth/login/route'
import { POST as register } from '@/app/api/auth/register/route'
const db = prisma as any
const req = (b: any) => new NextRequest('http://x/a', { method: 'POST', body: JSON.stringify(b) })
const u = { id: 'u1', role: 'USER', isActive: true, email: 'a@b.c', firstName: 'A', lastName: 'B', countryCode: '+1', mobileNumber: '2425551234', firebaseUid: 'f1' }
beforeEach(() => { verify.mockReset(); db.auditLog.create.mockResolvedValue({}) })

it('phone matching handles +1242 and other countries', () => {
  expect(nationalCandidates('+12425551234')).toContain('2425551234')
  expect(userMatchesPhone(u, '+12425551234')).toBe(true)
  expect(userMatchesPhone({ countryCode: '+91', mobileNumber: '9876543210' }, '+919876543210')).toBe(true)
  expect(userMatchesPhone({ countryCode: '+1', mobileNumber: '5551234' }, '+12425551234')).toBe(false)
  expect(userMatchesPhone({ countryCode: '+91', mobileNumber: '9876543210' }, '+19876543210')).toBe(false)
})
describe('login', () => {
  it('finds user by firebase uid', async () => {
    verify.mockResolvedValue({ uid: 'f1', phone_number: '+12425551234' })
    db.user.findFirst.mockResolvedValue(u)
    expect((await login(req({ loginType: 'user', firebaseIdToken: 't' }))).status).toBe(200)
  })
  it('first login: exact match on countryCode+mobile (no +1 stripping bug)', async () => {
    verify.mockResolvedValue({ uid: 'new', phone_number: '+12425551234' })
    db.user.findFirst.mockResolvedValue(null)
    db.user.findMany.mockResolvedValue([{ ...u, mobileNumber: '5551234' }, { ...u, firebaseUid: null }])
    db.user.update.mockResolvedValue({})
    expect((await login(req({ loginType: 'user', firebaseIdToken: 't' }))).status).toBe(200)
    expect(db.user.findMany.mock.calls[0][0].where.mobileNumber.in).toContain('2425551234')
    expect(db.user.update).toHaveBeenCalled()
  })
  it('does not match a different country with the same national number', async () => {
    verify.mockResolvedValue({ uid: 'new', phone_number: '+442425551234' })
    db.user.findFirst.mockResolvedValue(null)
    db.user.findMany.mockResolvedValue([u])
    expect((await login(req({ loginType: 'user', firebaseIdToken: 't' }))).status).toBe(404)
  })
  it('token without a phone cannot use body mobileNumber in production', async () => {
    verify.mockResolvedValue({ uid: 'x', phone_number: null })
    db.user.findFirst.mockResolvedValue(null)
    const r = await login(req({ loginType: 'user', firebaseIdToken: 't', mobileNumber: '2425551234' }))
    expect(r.status).toBe(400)
  })
})
describe('register', () => {
  const body = { firebaseIdToken: 't', firstName: 'A', lastName: 'B', email: 'a@b.c', countryCode: '+1', mobileNumber: '2425551234' }
  it('rejects token with no phone, or a different phone', async () => {
    verify.mockResolvedValue({ uid: 'n', phone_number: null })
    expect((await register(req(body))).status).toBe(400)
    verify.mockResolvedValue({ uid: 'n', phone_number: '+12425559999' })
    expect((await register(req(body))).status).toBe(400)
  })
  it('registers the verified number', async () => {
    verify.mockResolvedValue({ uid: 'n', phone_number: '+12425551234' })
    db.user.findFirst.mockResolvedValue(null); db.user.create.mockResolvedValue(u)
    expect((await register(req(body))).status).toBe(201)
  })
})
