import { z } from 'zod';

const configSchema = z.object({
  UPS_CLIENT_ID: z.string().min(1),
  UPS_CLIENT_SECRET: z.string().min(1),
  UPS_ACCOUNT_NUMBER: z.string().min(1),
  UPS_BASE_URL: z.url().default('https://onlinetools.ups.com'),
  UPS_TOKEN_URL: z.url().default('https://onlinetools.ups.com/security/v1/oauth/token'),
  HTTP_TIMEOUT_MS: z.coerce.number().positive().default(10000),
  HTTP_MAX_RETRIES: z.coerce.number().int().nonnegative().default(3),
});

const parsed = configSchema.safeParse(process.env);

if (!parsed.success) {
  const missing = parsed.error.issues
    .map((e) => `  ${e.path.join('.')}: ${e.message}`)
    .join('\n');
  throw new Error(`Invalid environment configuration:\n${missing}`);
}

export type Config = z.infer<typeof configSchema>;

export const config: Config = parsed.data;
