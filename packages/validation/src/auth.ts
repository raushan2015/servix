// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/** Password rules exactly as listed on the Register mockup. */
export const passwordSchema = z
  .string()
  .min(8, 'At least 8 characters')
  .regex(/[A-Za-z]/, 'Include letters')
  .regex(/\d/, 'Include numbers')
  .regex(/[^A-Za-z0-9]/, 'Include a symbol').meta({ example: 'Tr0ub4dor&3-horse' });

export const loginSchema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
  rememberMe: z.boolean().default(true),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const COMPANY_SIZES = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'] as const;

export const registerSchema = z
  .object({
    /** Not asked on the Register page any more: the workspace is named after the administrator and edited later in Settings. */
    company: z
      .object({
        name: z.string().trim().min(2, 'Enter your company name').optional().or(z.literal('')),
        industry: z.string().optional(),
        size: z.enum(COMPANY_SIZES, { error: 'Select company size' }).optional(),
        country: z.string().length(2, 'Select a country or region').optional(),
        website: z.url('Enter a valid URL').optional().or(z.literal('')),
        phone: z.string().trim().max(32).optional().or(z.literal('')),
        /** Browser timezone (IANA), captured automatically on the Register page. */
        timezone: z.string().max(64).optional(),
      })
      .default({}),
    admin: z.object({
      fullName: z.string().trim().min(2, 'Enter your full name'),
      email: z.email('Enter a valid email address'),
      password: passwordSchema,
      confirmPassword: z.string(),
    }),
    /** The Register page has no confirmations to tick any more; only the newsletter choice is kept, for clients that send it. */
    consent: z.object({ productUpdates: z.boolean().default(false) }).default({ productUpdates: false }),
  })
  .refine((v) => v.admin.password === v.admin.confirmPassword, {
    path: ['admin', 'confirmPassword'],
    message: 'Passwords do not match',
  });
export type RegisterInput = z.infer<typeof registerSchema>;
