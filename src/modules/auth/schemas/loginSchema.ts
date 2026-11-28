import { z } from 'zod';

export const passwordLoginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(64, 'Username must be at most 64 characters')
    .regex(/^[A-Za-z0-9._-]+$/, 'Use letters, numbers, dots, underscores, or hyphens'),
  password: z.string().min(1, 'Password is required').max(128, 'Password is too long'),
});

export type PasswordLoginFormValues = z.infer<typeof passwordLoginSchema>;
