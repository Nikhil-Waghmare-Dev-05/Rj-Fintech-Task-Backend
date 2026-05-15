import { z } from 'zod';

export const registerSchema = z.object({
  body: z.object({
    email:        z.string().email('Invalid email address'),
    password:     z.string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Password must contain an uppercase letter')
      .regex(/[0-9]/, 'Password must contain a number')
      .regex(/[^A-Za-z0-9]/, 'Password must contain a special character'),
    full_name:    z.string().min(2).max(150),
    role:         z.enum(['ADMIN', 'MEMBER']).default('MEMBER'),
    department_id: z.string().uuid('Invalid department ID').optional(),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email:    z.string().email(),
    password: z.string().min(1, 'Password is required'),
  }),
});

export type RegisterInput = z.infer<typeof registerSchema>['body'];
export type LoginInput    = z.infer<typeof loginSchema>['body'];
