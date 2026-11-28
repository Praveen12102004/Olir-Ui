import { z } from 'zod';

const envSchema = z.object({
  VITE_API_BASE_URL: z
    .string()
    .trim()
    .default('http://localhost:8000')
    .transform((val) => val.replace(/\/+$/, '')),
  VITE_APP_NAME: z.string().trim().min(1).default('PDF OLIR'),
  VITE_CSRF_COOKIE_NAME: z.string().trim().min(1).default('pdf_csrf'),
});

const rawEnv: Record<string, string | undefined> = {
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
  VITE_APP_NAME: import.meta.env.VITE_APP_NAME,
  VITE_CSRF_COOKIE_NAME: import.meta.env.VITE_CSRF_COOKIE_NAME,
};

const parsed = envSchema.safeParse(rawEnv);

if (!parsed.success) {
  throw new Error(`Invalid frontend environment configuration: ${parsed.error.message}`);
}

export const env = parsed.data;
