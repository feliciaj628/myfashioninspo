// Sends email through Resend: sign-in codes and birthday-image notices. Needs RESEND_API_KEY and
// EMAIL_FROM ("MyFashionInspo <login@myfashioninspo.com>", on a domain verified in Resend).

import { isProduction, setting, type Env } from './env.js';

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

type Sent = { ok: true } | { ok: false; error: string };

export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
}

const SEND_FAILED = "Couldn't send the email. Please try again in a moment.";

/** What happens to an email when Resend isn't set up: printed to the dev server's console locally,
 * a failure in production. */
function sendWithoutResend(env: Env, email: Email): Sent {
  if (isProduction(env)) return { ok: false, error: 'Emails are not set up on this site yet.' };
  console.log(`\n[dev] Email to ${email.to}: ${email.subject}\n${email.text}\n`);
  return { ok: true };
}

/** Sends one email. Locally without Resend set up, it's printed to the dev server's console instead. */
export async function sendEmail(env: Env, email: Email): Promise<Sent> {
  const key = setting(env, 'RESEND_API_KEY');
  const from = setting(env, 'EMAIL_FROM');
  if (!key || !from) return sendWithoutResend(env, email);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to: [email.to], subject: email.subject, text: email.text, html: email.html }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res?.ok) {
    console.error('Resend send failed', res?.status, await res?.text().catch(() => ''));
    return { ok: false, error: SEND_FAILED };
  }
  return { ok: true };
}

// Resend's batch endpoint takes at most this many emails per request
const BATCH_SIZE = 100;

/** Sends many emails through Resend's batch endpoint, one request per 100 instead of one each: a
 * Worker invocation only gets so many subrequests (50 on the Free plan), which the daily birthday
 * cron would otherwise run out of. Returns one result per email, in the same order. Locally without
 * Resend set up, they're printed to the dev server's console instead. */
export async function sendEmails(env: Env, emails: Email[]): Promise<Sent[]> {
  const key = setting(env, 'RESEND_API_KEY');
  const from = setting(env, 'EMAIL_FROM');
  if (!key || !from) return emails.map((email) => sendWithoutResend(env, email));
  const results: Sent[] = [];
  // One batch after another rather than all at once, to stay under Resend's 10 requests a second
  for (let i = 0; i < emails.length; i += BATCH_SIZE) {
    const batch = emails.slice(i, i + BATCH_SIZE);
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${key}`,
        'content-type': 'application/json',
        // By default one invalid email (a mistyped address, say) rejects the whole batch; permissive
        // sends the rest and lists the failed ones by their index in the batch
        'x-batch-validation': 'permissive',
      },
      body: JSON.stringify(batch.map((email) => ({ from, to: [email.to], subject: email.subject, text: email.text, html: email.html }))),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (!res?.ok) {
      console.error('Resend batch send failed', res?.status, await res?.text().catch(() => ''));
      results.push(...batch.map((): Sent => ({ ok: false, error: SEND_FAILED })));
      continue;
    }
    const { errors } = (await res.json().catch(() => ({}))) as { errors?: { index: number; message: string }[] };
    const failed = new Map((errors ?? []).map((e) => [e.index, e.message]));
    results.push(...batch.map((_, j): Sent => {
      const error = failed.get(j);
      return error === undefined ? { ok: true } : { ok: false, error };
    }));
  }
  return results;
}

export function sendSignInCode(env: Env, to: string, code: string): Promise<Sent> {
  return sendEmail(env, {
    to,
    subject: `${code} is your MyFashionInspo sign-in code`,
    text: `Your sign-in code is ${code}\n\nIt expires in 10 minutes. If you didn't ask for this, you can ignore this email.`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:24px;color:#1b2430">
  <p style="margin:0 0 8px">Your MyFashionInspo sign-in code:</p>
  <p style="font-size:32px;letter-spacing:6px;font-weight:700;margin:0 0 16px">${escapeHtml(code)}</p>
  <p style="color:#5d6b7a;font-size:14px;margin:0">It expires in 10 minutes. If you didn't ask for this, you can ignore this email.</p>
</div>`,
  });
}

/** The email telling an account its birthday images have arrived, with a link to the generator.
 * Built once here so /api/me's single email and the daily cron's batch are the same email. */
export function birthdayEmail(env: Env, to: string, name: string, images: number): Email {
  const hello = name ? `Happy birthday, ${name}!` : 'Happy birthday!';
  const link = `${setting(env, 'SITE_URL') ?? ''}/create`;
  return {
    to,
    subject: `${hello} ${images} free images are waiting`,
    text: `${hello}\n\nWe've added ${images} free images to your MyFashionInspo account. They never expire.\n\nMake a birthday look: ${link}\n\nYou're getting this because you added your birthday to your MyFashionInspo account.`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:24px;color:#1b2430">
  <p style="font-size:22px;font-weight:700;margin:0 0 12px">${escapeHtml(hello)} 🎂</p>
  <p style="margin:0 0 16px">We've added <strong>${images} free images</strong> to your MyFashionInspo account. They never expire.</p>
  <p style="margin:0 0 20px"><a href="${escapeHtml(link)}" style="background:#3f6a93;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:600">Make a birthday look</a></p>
  <p style="color:#5d6b7a;font-size:13px;margin:0">You're getting this because you added your birthday to your MyFashionInspo account.</p>
</div>`,
  };
}
