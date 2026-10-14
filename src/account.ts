// Browser side of accounts and image packs: the /api/me, /api/auth/*, /api/profile and
// /api/checkout* routes. The session lives in an HttpOnly cookie the browser sends by itself;
// nothing here stores it.

import type { Profile } from './types.js';

export interface Allowance {
  freeLeft: number;
  freePerDay: number;
  credits: number;
  /** the account has no image limits (the site owner's testing account) */
  unlimited: boolean;
}

export interface Me {
  user: { email: string } | null;
  /** null when the site can't check limits right now */
  allowance: Allowance | null;
  /** Whether the site takes sign-ins / sells packs; hidden from the page when it doesn't */
  accounts: boolean;
  payments: boolean;
  /** On RATER_EMAILS: may use the private /rate page */
  rater: boolean;
}

const OFFLINE = "Couldn't reach the site. Check your connection and try again.";

/** POSTs JSON; resolves to the parsed body, or throws an Error whose message is ready to show. */
async function post<T>(path: string, body: unknown = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error(OFFLINE);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.');
  return data;
}

export async function fetchMe(): Promise<Me | null> {
  try {
    const res = await fetch('/api/me', { cache: 'no-store' });
    return res.ok ? ((await res.json()) as Me) : null;
  } catch {
    return null;
  }
}

export const sendCode = (email: string) => post<{ ok: true }>('/api/auth/send-code', { email });
export const verifyCode = (email: string, code: string) => post<{ user: { email: string } }>('/api/auth/verify', { email, code });
export const signOut = () => post<{ ok: true }>('/api/auth/sign-out');

/** The account's saved style profile: null when it has none yet, undefined when it couldn't be
 * loaded (so the caller doesn't overwrite it). Unchecked; run it through migrateProfile. */
export async function fetchProfile(): Promise<unknown> {
  try {
    const res = await fetch('/api/profile', { cache: 'no-store' });
    if (!res.ok) return undefined;
    const body: unknown = await res.json();
    return body && typeof body === 'object' && 'profile' in body ? body.profile : undefined;
  } catch {
    return undefined;
  }
}

export const saveAccountProfile = (profile: Profile) => post<{ ok: true }>('/api/profile', { profile });

/** Sends the browser to Stripe's payment page for a pack. */
export async function startCheckout(packId: string): Promise<void> {
  const { url } = await post<{ url: string }>('/api/checkout', { packId });
  location.assign(url);
}

/** After Stripe sends the buyer back: adds the pack now if the payment went through. `pending`
 * means Stripe hasn't confirmed yet; the credits arrive shortly either way. */
export const confirmCheckout = (sessionId: string) => post<{ images: number } | { pending: true }>('/api/checkout/confirm', { sessionId });
