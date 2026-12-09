import { z } from 'zod'

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB

export function validateImageFile(file) {
  if (!file) return null
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Please select a JPEG, PNG, or WebP image file.'
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'Image size must be 5 MB or smaller.'
  }
  return null
}

export const reportItemSchema = z.object({
  reportType: z.enum(['lost', 'found'], {
    message: 'Please select whether you lost or found an item.',
  }),
  title: z
    .string()
    .trim()
    .min(3, 'Item name must be at least 3 characters.')
    .max(80, 'Item name must be 80 characters or fewer.'),
  category: z.string().min(1, 'Please select a category.'),
  description: z
    .string()
    .trim()
    .min(15, 'Please provide at least 15 characters describing the item.')
    .max(600, 'Description must be 600 characters or fewer.'),
  location: z
    .string()
    .trim()
    .min(2, 'Please enter or select a location (at least 2 characters).')
    .max(100, 'Location must be 100 characters or fewer.'),
  locationDetail: z
    .string()
    .trim()
    .max(150, 'Specific spot must be 150 characters or fewer.')
    .optional(),
  dateTime: z.string().min(1, 'Please provide an approximate date and time.'),
})

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  rememberMe: z.boolean().optional(),
})

export const signupSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(80, 'Full name must be 80 characters or fewer.'),
    email: z.string().trim().email('Please enter a valid email address.'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
    acceptTerms: z.literal(true, {
      message: 'Please acknowledge the Privacy & Safety guidelines to continue.',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })

export function getPasswordStrength(password = '') {
  if (!password) {
    return { score: 0, label: 'Enter a password', checks: [] }
  }
  const checks = [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'Contains an uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'Contains a number', met: /[0-9]/.test(password) },
    { label: 'Contains a special character', met: /[^A-Za-z0-9]/.test(password) },
  ]
  const score = checks.filter((c) => c.met).length
  const labels = ['Weak', 'Weak', 'Fair', 'Good', 'Strong']
  return { score, label: labels[score], checks }
}
