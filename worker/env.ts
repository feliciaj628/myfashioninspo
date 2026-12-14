// Settings the Worker reads. On Cloudflare they're the Worker's variables and secrets (set in the
// dashboard or with `wrangler secret put`); locally they come from `.dev.vars`. Values are trimmed,
// since a secret pasted into the dashboard can pick up a stray space or newline.

export interface Env {
  /** Static site files (the built React app), served for every non-API path */
  ASSETS: Fetcher;
  /** Pictures of saved outfits (R2), so revisiting one never renders it again */
  SAVED_IMAGES: R2Bucket;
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
  /** Comma-separated account emails that can fill the home page's photos ("Use on home page") */
  HOME_PHOTO_EMAILS?: string;
  /** Comma-separated admin account emails: style presets in the profile panel */
  ADMIN_EMAILS?: string;
  /** Sign-in code and birthday emails (Resend) */
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  /** The site's address (https://myfashioninspo.com), for links in emails sent outside a request */
  SITE_URL?: string;
  /** Image packs (Stripe) */
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** "Report a problem" (GitHub issues) */
  GITHUB_TOKEN?: string;
  GITHUB_REPO?: string;
  /** "production" on the deployed site; anything else is local development */
  ENVIRONMENT?: string;
}

export type SecretName = Exclude<keyof Env, 'ASSETS' | 'SAVED_IMAGES'>;

/** A trimmed setting, or null when it's missing or blank. */
export const setting = (env: Env, name: SecretName): string | null => env[name]?.trim() || null;

/** True when `email` is on a comma-separated list setting (UNLIMITED_IMAGE_EMAILS, RATER_EMAILS,
 * HOME_PHOTO_EMAILS, ADMIN_EMAILS). Compared trimmed and lowercased, since a list pasted into the
 * dashboard keeps stray spaces. */
export const onEmailList = (env: Env, name: 'UNLIMITED_IMAGE_EMAILS' | 'RATER_EMAILS' | 'HOME_PHOTO_EMAILS' | 'ADMIN_EMAILS', email: string | undefined): boolean =>
  !!email && !!setting(env, name)?.split(',').some((e) => e.trim().toLowerCase() === email.toLowerCase());

/** True on the deployed site, where a missing setting is a mistake to fail closed on; false on a
 * local dev server, where features that need it are simply off. */
export const isProduction = (env: Env) => env.ENVIRONMENT === 'production';

/** The visitor's IP address. Cloudflare sets CF-Connecting-IP itself on every request, so a
 * visitor can't spoof it; local dev has no such header. */
export const clientIp = (request: Request) => request.headers.get('cf-connecting-ip')?.trim() || 'local';

/** The visitor's connection for rate limits: the IP address, with IPv6 trimmed to its /64 network,
 * since one home connection can rotate through every address inside it. */
export function visitorAddress(request: Request): string {
  const ip = clientIp(request).toLowerCase();
  if (!ip.includes(':')) return ip;
  // Expand "::" so the first four groups are the /64 prefix
  const [head, tail = ''] = ip.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const groups = [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return `${groups.slice(0, 4).join(':')}::/64`;
}
