// Sends the sign-in code email through Resend. Needs RESEND_API_KEY and EMAIL_FROM
// ("My Fashion Inspo <login@myfashioninspo.com>", on a domain verified in Resend).

import { isProduction, setting, type Env } from './env.js';

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function sendSignInCode(env: Env, to: string, code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const key = setting(env, 'RESEND_API_KEY');
  const from = setting(env, 'EMAIL_FROM');
  if (!key || !from) {
    // Local dev without email set up: the code goes to the dev server's console instead
    if (!isProduction(env)) {
      console.log(`\n[dev] Sign-in code for ${to}: ${code}\n`);
      return { ok: true };
    }
    return { ok: false, error: 'Sign-in emails are not set up on this site yet.' };
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [to],
      subject: `${code} is your My Fashion Inspo sign-in code`,
      text: `Your sign-in code is ${code}\n\nIt expires in 10 minutes. If you didn't ask for this, you can ignore this email.`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:24px;color:#1b2430">
  <p style="margin:0 0 8px">Your My Fashion Inspo sign-in code:</p>
  <p style="font-size:32px;letter-spacing:6px;font-weight:700;margin:0 0 16px">${escapeHtml(code)}</p>
  <p style="color:#5d6b7a;font-size:14px;margin:0">It expires in 10 minutes. If you didn't ask for this, you can ignore this email.</p>
</div>`,
    }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res?.ok) {
    console.error('Resend send failed', res?.status, await res?.text().catch(() => ''));
    return { ok: false, error: "Couldn't send the email. Please try again in a moment." };
  }
  return { ok: true };
}
