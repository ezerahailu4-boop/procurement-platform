import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'
import { prisma } from './prisma'

const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw new Error('JWT_SECRET is not set in environment variables')
  }
  return secret
}
const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN || '30m') as string
const COOKIE_NAME = process.env.COOKIE_NAME || 'pp_session'
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true'
const COOKIE_SAME_SITE = (process.env.COOKIE_SAME_SITE || 'lax') as 'lax' | 'strict' | 'none'
const SESSION_TIMEOUT_MINUTES = parseInt(process.env.SESSION_TIMEOUT_MINUTES || '30', 10)
const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '12', 10)
const MAX_FAILED_ATTEMPTS = parseInt(process.env.MAX_FAILED_LOGIN_ATTEMPTS || '5', 10)
const LOCKOUT_DURATION_MINUTES = parseInt(process.env.LOCKOUT_DURATION_MINUTES || '15', 10)

export type SessionUser = {
  id: string
  companyId: string
  email: string
  fullName: string
  role: string
  permissions: string[]
  telegramLinked: boolean
}

/** Hash a plaintext password */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS)
}

/** Verify a plaintext password against a hash */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}

/** Hash a PIN */
export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, BCRYPT_ROUNDS)
}

/** Verify a PIN */
export async function verifyPin(pin: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pin, hash)
}

/** Generate a JWT access token */
export function signToken(payload: { userId: string; companyId: string }): string {
  const options: jwt.SignOptions = {
    expiresIn: JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  }
  return jwt.sign(payload, getJwtSecret(), options)
}

/** Verify and decode a JWT */
export function verifyToken(token: string): { userId: string; companyId: string } | null {
  try {
    return jwt.verify(token, getJwtSecret()) as { userId: string; companyId: string }
  } catch {
    return null
  }
}

/** Set the session cookie */
export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: COOKIE_SAME_SITE,
    path: '/',
    maxAge: 60 * SESSION_TIMEOUT_MINUTES,
  })
}

/** Clear the session cookie */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_NAME, '', {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: COOKIE_SAME_SITE,
    path: '/',
    maxAge: 0,
  })
}

/** Read the session cookie */
export async function getSessionCookie(): Promise<string | undefined> {
  const cookieStore = await cookies()
  return cookieStore.get(COOKIE_NAME)?.value
}

/** Get the current session user from the cookie */
export async function getSessionUser(): Promise<SessionUser | null> {
  const token = await getSessionCookie()
  if (!token) return null

  const decoded = verifyToken(token)
  if (!decoded) return null

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    include: { company: true },
  })

  if (!user || user.status !== 'ACTIVE') return null
  if (!user.company || user.company.status !== 'ACTIVE') return null

  const permissions = user.permissions ? user.permissions.split(',').filter(Boolean) : []

  return {
    id: user.id,
    companyId: user.companyId,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    permissions,
    telegramLinked: user.telegramLinked,
  }
}

/** Check if a user is a platform administrator */
export function isPlatformAdmin(user: SessionUser): boolean {
  return user.role === 'PLATFORM_ADMIN'
}

/** Check if a user has a specific permission */
export function hasPermission(user: SessionUser, permission: string): boolean {
  if (user.role === 'PLATFORM_ADMIN') return true
  if (user.role === 'COMPANY_ADMIN' && permission !== 'PLATFORM_ADMIN') return true
  return user.permissions.includes(permission)
}

/** Check if user has any of the given permissions */
export function hasAnyPermission(user: SessionUser, permissions: string[]): boolean {
  if (user.role === 'PLATFORM_ADMIN') return true
  if (user.role === 'COMPANY_ADMIN') {
    return permissions.some((p) => p !== 'PLATFORM_ADMIN')
  }
  return permissions.some((p) => user.permissions.includes(p))
}

/** Parse comma-separated permissions string to array */
export function parsePermissions(permissions: string): string[] {
  return permissions.split(',').filter(Boolean)
}

/** Format permissions array to comma-separated string */
export function formatPermissions(permissions: string[]): string {
  return [...new Set(permissions)].join(',')
}

/** Increment failed login attempts and lock if threshold reached */
export async function recordFailedLogin(
  model: 'user' | 'company',
  id: string
): Promise<void> {
  if (model === 'user') {
    const user = await prisma.user.findUnique({ where: { id } })
    if (!user) return
    const attempts = (user.failedLoginAttempts || 0) + 1
    const data: { failedLoginAttempts: number; lockedUntil?: Date } = { failedLoginAttempts: attempts }
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      data.lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MINUTES * 60 * 1000)
    }
    await prisma.user.update({ where: { id }, data })
  } else {
    const company = await prisma.company.findUnique({ where: { id } })
    if (!company) return
    const attempts = (company.failedLoginAttempts || 0) + 1
    const data: { failedLoginAttempts: number; lockedUntil?: Date } = { failedLoginAttempts: attempts }
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      data.lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MINUTES * 60 * 1000)
    }
    await prisma.company.update({ where: { id }, data })
  }
}

/** Reset failed login attempts after successful login */
export async function resetFailedLogin(model: 'user' | 'company', id: string): Promise<void> {
  if (model === 'user') {
    await prisma.user.update({ where: { id }, data: { failedLoginAttempts: 0, lockedUntil: null } })
  } else {
    await prisma.company.update({ where: { id }, data: { failedLoginAttempts: 0, lockedUntil: null } })
  }
}

/** Check if an account is currently locked */
export function isLocked(lockedUntil: Date | null): boolean {
  if (!lockedUntil) return false
  return new Date() < lockedUntil
}

/** Default purchaser permissions per spec */
export const PURCHASER_DEFAULT_PERMISSIONS = [
  'ATTACH_PAYMENT',
  'CONFIRM_RECEIPT',
  'CANCEL_ORDER',
  'REVIEW_SUPPLIER',
]

/** All available permissions */
export const ALL_PERMISSIONS = [
  'PLATFORM_ADMIN',
  'COMPANY_ADMIN',
  'PURCHASER',
  'SIGNER',
  'SELECTOR',
  'ATTACH_PAYMENT',
  'CONFIRM_RECEIPT',
  'CANCEL_ORDER',
  'REVIEW_SUPPLIER',
]
