import { z } from 'zod';

const positiveDecimal = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/, 'Amount must be a positive decimal with up to 2 decimal places')
  .refine(v => parseFloat(v) > 0, { message: 'Amount must be greater than 0' });

export const creditSchema = z.object({
  params: z.object({ id: z.string().uuid('Invalid wallet ID') }),
  body: z.object({
    amount:       positiveDecimal,
    description:  z.string().min(1).max(500),
    reference_id: z.string().max(100).optional(),
  }),
});

export const paySchema = z.object({
  params: z.object({ id: z.string().uuid('Invalid wallet ID') }),
  headers: z.object({
    'x-idempotency-key': z.string().uuid('X-Idempotency-Key must be a valid UUID'),
  }),
  body: z.object({
    amount:       positiveDecimal,
    description:  z.string().min(1).max(500),
    reference_id: z.string().max(100).optional(),
  }),
});

export type CreditInput = z.infer<typeof creditSchema>['body'];
export type PayInput    = z.infer<typeof paySchema>['body'] & { idempotency_key: string };
