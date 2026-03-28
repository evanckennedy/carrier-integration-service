import { z } from "zod";

const EnvSchema = z.object({
  UPS_CLIENT_ID: z.string().min(1),
  UPS_CLIENT_SECRET: z.string().min(1),
  UPS_OAUTH_URL: z.string().url(),
  UPS_RATING_URL: z.string().url(),
  UPS_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
});

export type AppConfig = z.infer<typeof EnvSchema>;

export function loadConfig(
  source: Record<string, string | undefined> = process.env,
): AppConfig {
  const parsed = EnvSchema.safeParse(source);

  if (!parsed.success) {
    const issueText = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid configuration: ${issueText}`);
  }

  return parsed.data;
}
