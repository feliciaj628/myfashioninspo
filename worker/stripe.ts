// Stripe over its REST API, for image packs (routes/billing.ts). Plain fetch instead of the stripe
// SDK: the SDK was about 550 KB of the Worker's 870 KB bundle, parsed on every cold start for every
// route, though only the three billing endpoints use two of its calls and its webhook check.

import { setting, type Env } from './env.js';

// The API version the stripe@23 SDK pinned, so responses and webhook payloads keep the shape the
// code was written against. Changing it can change field names: read Stripe's changelog first.
const STRIPE_VERSION = '2026-09-30.endive';

/** Request parameters, nested the way Stripe's form encoding allows (objects and arrays). */
type StripeParams = { [key: string]: StripeParam };
type StripeParam = string | number | boolean | StripeParam[] | StripeParams;

/** An id field that Stripe returns as the id, or as the object when it was expanded. */
type Expandable = string | { id: string } | null;

/** The Checkout Session fields billing.ts reads. */
export interface CheckoutSession {
  id: string;
  url: string | null;
  payment_status: 'paid' | 'unpaid' | 'no_payment_required';
  metadata: Record<string, string> | null;
  client_reference_id: string | null;
  amount_subtotal: number | null;
  currency: string | null;
  payment_intent: Expandable;
}

/** The Charge fields read on charge.refunded (amounts in the smallest currency unit). */
interface Charge {
  amount: number;
  amount_refunded: number;
  payment_intent: Expandable;
}

/** The Dispute fields read on charge.dispute.created. */
interface Dispute {
  payment_intent: Expandable;
}

/** The webhook events billing.ts handles, each with its object. The webhook endpoint in Stripe's
 * Dashboard should only send these; any other type that arrives falls through the handler unused. */
export type StripeEvent =
  | { type: 'checkout.session.completed' | 'checkout.session.async_payment_succeeded'; data: { object: CheckoutSession } }
  | { type: 'charge.refunded'; data: { object: Charge } }
  | { type: 'charge.dispute.created'; data: { object: Dispute } };

export interface Stripe {
  /** One API call: `params` are sent form-encoded (POST body or GET query). Throws on an error
   * response, or after 10 s. */
  request<T>(method: 'GET' | 'POST', path: string, params?: StripeParams): Promise<T>;
}

// Stripe's form encoding of nested parameters: { line_items: [{ price_data: { currency: 'usd' } }] }
// becomes line_items[0][price_data][currency]=usd. Booleans are sent as true/false.
function addParams(form: URLSearchParams, prefix: string, value: StripeParam): void {
  if (Array.isArray(value)) value.forEach((v, i) => addParams(form, `${prefix}[${i}]`, v));
  else if (typeof value === 'object') for (const [k, v] of Object.entries(value)) addParams(form, prefix ? `${prefix}[${k}]` : k, v);
  else form.append(prefix, String(value));
}

/** The client, or null when STRIPE_SECRET_KEY isn't set. */
export function stripe(env: Env): Stripe | null {
  const key = setting(env, 'STRIPE_SECRET_KEY');
  if (!key) return null;
  return {
    async request<T>(method: 'GET' | 'POST', path: string, params?: StripeParams): Promise<T> {
      const form = new URLSearchParams();
      if (params) addParams(form, '', params);
      const query = method === 'GET' && params ? `?${form}` : '';
      // 10 s and no retries (the SDK waited 80 s and retried twice): a webhook that fails is
      // delivered again by Stripe, and a buyer whose checkout fails can press the button again.
      const res = await fetch(`https://api.stripe.com${path}${query}`, {
        method,
        headers: { authorization: `Bearer ${key}`, 'stripe-version': STRIPE_VERSION, 'content-type': 'application/x-www-form-urlencoded' },
        body: method === 'POST' ? form : undefined,
        signal: AbortSignal.timeout(10_000),
      });
      const body = (await res.json().catch(() => null)) as { error?: { message?: string; type?: string } } | null;
      // Stripe's message is for the log only; the routes answer with their own wording
      if (!res.ok || !body || body.error) throw new Error(`Stripe ${res.status} on ${method} ${path}: ${body?.error?.message ?? body?.error?.type ?? 'no details'}`);
      return body as T;
    },
  };
}

/** The event in a webhook request, or null if its Stripe-Signature header doesn't prove it came
 * from Stripe within the last 5 minutes. Stripe's scheme: the header is `t=<unix time>,v1=<hex>`
 * (more than one v1 while a signing secret is being rolled), and each v1 is the HMAC-SHA256 of
 * `<t>.<raw body>` with the endpoint's signing secret. */
export async function verifyStripeEvent(payload: string, header: string, secret: string): Promise<StripeEvent | null> {
  let timestamp = NaN;
  const signatures: string[] = [];
  for (const part of header.split(',')) {
    const [k, v = ''] = part.trim().split('=');
    if (k === 't') timestamp = Number(v);
    else if (k === 'v1' && /^[0-9a-f]{64}$/i.test(v)) signatures.push(v);
  }
  // An old (or far-future) timestamp means a replayed request, even with a valid signature
  if (!Number.isInteger(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300 || !signatures.length) return null;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const signed = encoder.encode(`${timestamp}.${payload}`);
  // subtle.verify compares in constant time, so the check leaks nothing about the expected value
  for (const signature of signatures) {
    const bytes = new Uint8Array(signature.match(/../g)!.map((h) => parseInt(h, 16)));
    if (await crypto.subtle.verify('HMAC', key, bytes, signed)) {
      try {
        return JSON.parse(payload) as StripeEvent;
      } catch {
        return null;
      }
    }
  }
  return null;
}
