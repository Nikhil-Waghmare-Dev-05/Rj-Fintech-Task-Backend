import { z } from 'zod';

export const createDepartmentSchema = z.object({
  body: z.object({
    name:        z.string().min(2).max(100),
    code:        z.string().min(2).max(20).regex(/^[A-Z0-9_-]+$/i, 'Code must be alphanumeric'),
    description: z.string().max(500).optional(),
    currency:    z.string().length(3).default('USD'),
  }),
});

export const updateDepartmentSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    name:        z.string().min(2).max(100).optional(),
    description: z.string().max(500).optional(),
    is_active:   z.boolean().optional(),
  }),
});

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>['body'];
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>['body'];
