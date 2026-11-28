import { z } from 'zod';

export const profileFormSchema = z.object({
  display_name: z
    .string()
    .trim()
    .min(1, 'Display name is required')
    .max(120, 'Display name must be at most 120 characters'),
  given_name: z.string().trim().max(80, 'Given name must be at most 80 characters'),
  family_name: z.string().trim().max(80, 'Family name must be at most 80 characters'),
  locale: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/, 'Enter a valid locale tag (e.g. en-IN)'),
  timezone: z.string().trim().min(1, 'Timezone is required').max(64),
});

export type ProfileFormValues = z.infer<typeof profileFormSchema>;
