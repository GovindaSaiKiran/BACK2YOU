import { describe, expect, it } from 'vitest'
import {
  MAX_IMAGE_SIZE_BYTES,
  getPasswordStrength,
  loginSchema,
  reportItemSchema,
  signupSchema,
  validateImageFile,
} from './validation'

describe('validateImageFile', () => {
  it('returns null when no file is provided', () => {
    expect(validateImageFile(null)).toBeNull()
    expect(validateImageFile(undefined)).toBeNull()
  })

  it('accepts valid JPEG, PNG, and WebP files within 5 MB', () => {
    const jpeg = new File(['abc'], 'photo.jpg', { type: 'image/jpeg' })
    const png = new File(['abc'], 'photo.png', { type: 'image/png' })
    const webp = new File(['abc'], 'photo.webp', { type: 'image/webp' })

    expect(validateImageFile(jpeg)).toBeNull()
    expect(validateImageFile(png)).toBeNull()
    expect(validateImageFile(webp)).toBeNull()
  })

  it('rejects unsupported MIME types such as SVG or text', () => {
    const svg = new File(['<svg/>'], 'xss.svg', { type: 'image/svg+xml' })
    const txt = new File(['hello'], 'notes.txt', { type: 'text/plain' })

    expect(validateImageFile(svg)).toMatch(/JPEG, PNG, or WebP/i)
    expect(validateImageFile(txt)).toMatch(/JPEG, PNG, or WebP/i)
  })

  it('enforces the 5 MB size boundary', () => {
    const exactLimit = new File(['x'], 'exact.png', { type: 'image/png' })
    Object.defineProperty(exactLimit, 'size', { value: MAX_IMAGE_SIZE_BYTES })
    expect(validateImageFile(exactLimit)).toBeNull()

    const overLimit = new File(['x'], 'big.png', { type: 'image/png' })
    Object.defineProperty(overLimit, 'size', { value: MAX_IMAGE_SIZE_BYTES + 1 })
    expect(validateImageFile(overLimit)).toMatch(/5 MB/i)
  })
})

describe('reportItemSchema', () => {
  const validPayload = {
    reportType: 'lost',
    title: 'Black Leather Wallet',
    category: 'Wallets',
    description: 'Lost near the Science Library entrance with student ID inside.',
    location: 'Science Library',
    locationDetail: 'Second floor study tables',
    dateTime: '2026-12-09T10:00',
  }

  it('accepts a valid lost or found item report', () => {
    expect(reportItemSchema.safeParse(validPayload).success).toBe(true)
    expect(
      reportItemSchema.safeParse({ ...validPayload, reportType: 'found' }).success,
    ).toBe(true)
  })

  it('rejects invalid reportType, short title, short description, and missing dateTime', () => {
    expect(
      reportItemSchema.safeParse({ ...validPayload, reportType: 'other' }).success,
    ).toBe(false)
    expect(
      reportItemSchema.safeParse({ ...validPayload, title: 'ab' }).success,
    ).toBe(false)
    expect(
      reportItemSchema.safeParse({ ...validPayload, description: 'Too short' }).success,
    ).toBe(false)
    expect(
      reportItemSchema.safeParse({ ...validPayload, dateTime: '' }).success,
    ).toBe(false)
  })
})

describe('loginSchema', () => {
  it('validates email format and minimum 8-char password', () => {
    expect(
      loginSchema.safeParse({
        email: 'alice@university.edu',
        password: 'Password1',
      }).success,
    ).toBe(true)

    expect(
      loginSchema.safeParse({
        email: 'not-an-email',
        password: 'Password1',
      }).success,
    ).toBe(false)

    expect(
      loginSchema.safeParse({
        email: 'alice@university.edu',
        password: 'short',
      }).success,
    ).toBe(false)
  })
})

describe('signupSchema', () => {
  const validSignup = {
    fullName: 'Alice Johnson',
    email: 'alice@university.edu',
    password: 'Password1',
    confirmPassword: 'Password1',
    acceptTerms: true,
  }

  it('accepts a valid signup payload', () => {
    expect(signupSchema.safeParse(validSignup).success).toBe(true)
  })

  it('rejects missing uppercase, missing number, mismatched confirmPassword, and unaccepted terms', () => {
    expect(
      signupSchema.safeParse({
        ...validSignup,
        password: 'password1',
        confirmPassword: 'password1',
      }).success,
    ).toBe(false)

    expect(
      signupSchema.safeParse({
        ...validSignup,
        password: 'PasswordOnly',
        confirmPassword: 'PasswordOnly',
      }).success,
    ).toBe(false)

    expect(
      signupSchema.safeParse({
        ...validSignup,
        confirmPassword: 'Different1',
      }).success,
    ).toBe(false)

    expect(
      signupSchema.safeParse({
        ...validSignup,
        acceptTerms: false,
      }).success,
    ).toBe(false)
  })
})

describe('getPasswordStrength', () => {
  it('scores empty, weak, fair, good, and strong passwords', () => {
    expect(getPasswordStrength('')).toMatchObject({ score: 0 })
    expect(getPasswordStrength('abc')).toMatchObject({ score: 0, label: 'Weak' })
    expect(getPasswordStrength('abcdefgh')).toMatchObject({ score: 1, label: 'Weak' })
    expect(getPasswordStrength('Abcdefgh')).toMatchObject({ score: 2, label: 'Fair' })
    expect(getPasswordStrength('Abcdefg1')).toMatchObject({ score: 3, label: 'Good' })
    expect(getPasswordStrength('Abcdefg1!')).toMatchObject({ score: 4, label: 'Strong' })
  })
})
