// Settings the Worker reads. On Cloudflare they're the Worker's variables and secrets (set in the
// dashboard or with `wrangler secret put`); locally they come from `.dev.vars`. Values are trimmed,
// since a secret pasted into the dashboard can pick up a stray space or newline.

export interface Env {
  /** Static site files (the built React app), served for every non-API path */
  ASSETS: Fetcher;
  POLLINATIONS_KEY?: string;
  IMAGE_LINK_SECRET?: string;
  /** Upstash Redis REST credentials (daily limits, accounts, credits) */
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
  DAILY_IMAGE_LIMIT_PER_VISITOR?: string;
  DAILY_IMAGE_LIMIT_SITE?: string;
  /** Comma-separated account emails with no image limits (the owner's, for testing) */
  UNLIMITED_IMAGE_EMAILS?: string;
  /** Comma-separated account emails allowed to use the private /rate page */
  RATER_EMAILS?: string;
  /** Sign-in code emails (Resend) */
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  /** Image packs (Stripe) */
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** "Report a problem" (GitHub issues) */
  GITHUB_TOKEN?: string;
  GITHUB_REPO?: string;
  /** "production" on the deployed site; anything else is local development */
  ENVIRONMENT?: string;
}

export type SecretName = Exclude<keyof Env, 'ASSETS'>;

/** A trimmed setting, or null when it's missing or blank. */
export const setting = (env: Env, name: SecretName): string | null => env[name]?.trim() || null;

/** True when `email` is on a comma-separated list setting (UNLIMITED_IMAGE_EMAILS, RATER_EMAILS).
 * Compared trimmed and lowercased, since a list pasted into the dashboard keeps stray spaces. */
export const onEmailList = (env: Env, name: 'UNLIMITED_IMAGE_EMAILS' | 'RATER_EMAILS', email: string | undefined): boolean =>
  !!email && !!setting(env, name)?.split(',').some((e) => e.trim().toLowerCase() === email.toLowerCase());

/** True on the deployed site, where a missing setting is a mistake to fail closed on; false on a
 * local dev server, where features that need it are simply off. */
export const isProduction = (env: Env) => env.ENVIRONMENT === 'production';

/** The visitor's IP address. Cloudflare sets CF-Connecting-IP itself on every request, so a
 * visitor can't spoof it; local dev has no such header. */
export const clientIp = (request: Request) => request.headers.get('cf-connecting-ip')?.trim() || 'local';
