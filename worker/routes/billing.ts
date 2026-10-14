// Image packs, paid through Stripe Checkout:
//   POST /api/checkout       { packId }  — signed in only; returns the Stripe payment page URL
//   POST /api/stripe-webhook             — Stripe's payment events; adds the pack's credits
//   POST /api/checkout/confirm { sessionId } — called when the buyer lands back on the site, so
//                                           credits show right away even if the webhook is slow
// Credits are added at most once per payment (see credits.ts), whichever of the last two arrives
// first. The price always comes from src/packs.ts on the server, never from the browser.

import Stripe from 'stripe';
import { IMAGE_PACKS } from '../../src/packs.js';
import { currentUser } from '../auth.js';
import { addCreditsOnce } from '../credits.js';
import { setting, type Env } from '../env.js';
import { redis } from '../redis.js';

const stripeFor = (env: Env) => {
  const key = setting(env, 'STRIPE_SECRET_KEY');
  return key ? new Stripe(key, { httpClient: Stripe.createFetchHttpClient() }) : null;
};

const notSetUp = () => Response.json({ error: 'Buying images is not set up on this site yet.' }, { status: 503 });

export async function postCheckout(request: Request, env: Env): Promise<Response> {
  const stripe = stripeFor(env);
  const db = redis(env);
  if (!stripe || !db) return notSetUp();
  const user = await currentUser(db, request);
  if (!user) return Response.json({ error: 'Sign in to buy images.' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { packId?: unknown } | null;
  const pack = IMAGE_PACKS.find((p) => p.id === body?.packId);
  if (!pack) return Response.json({ error: 'Unknown image pack.' }, { status: 400 });

  const origin = new URL(request.url).origin;
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: pack.priceCents,
          // AI as a service, cloud-based, personal use: one of the tax codes Managed Payments accepts
          product_data: { name: `MyFashionInspo: ${pack.images} images`, description: 'AI outfit images. Never expire.', tax_code: 'txcd_10105001' },
        },
      },
    ],
    // Stripe is the merchant of record: it calculates, collects and files sales tax/VAT, and handles
    // fraud and disputes. Whether tax is added on top or included follows the Dashboard tax setting.
    managed_payments: { enabled: true },
    customer_email: user.email,
    // Who to credit and how much, read back from Stripe (not the browser) when the payment completes
    client_reference_id: user.id,
    metadata: { userId: user.id, packId: pack.id, images: String(pack.images) },
    success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/?checkout=cancelled`,
  });
  return Response.json({ url: session.url });
}

/** Adds a completed session's credits, once. Returns the number of images in the pack, or null if
 * the session isn't a paid image-pack purchase. */
async function fulfill(env: Env, stripe: Stripe, sessionId: string): Promise<{ images: number; userId: string } | null> {
  const db = redis(env);
  if (!db) throw new Error('Redis is not configured');
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  // Card payments are 'paid' on completion; slower methods arrive later as async_payment_succeeded
  if (session.payment_status !== 'paid') return null;
  const userId = session.metadata?.userId;
  const pack = IMAGE_PACKS.find((p) => p.id === session.metadata?.packId);
  if (!userId || !pack || userId !== session.client_reference_id) return null;
  // The pack price charged (before tax, which Stripe adds per buyer location) must match the pack,
  // so an old or altered session can't buy a bigger pack. Currency stays USD even when Adaptive
  // Pricing shows the buyer their local currency.
  if (session.amount_subtotal !== pack.priceCents || session.currency !== 'usd') {
    console.error('Checkout amount mismatch', sessionId, session.amount_subtotal, pack.priceCents);
    return null;
  }
  await addCreditsOnce(db, session.id, userId, pack.images);
  return { images: pack.images, userId };
}

export async function postStripeWebhook(request: Request, env: Env): Promise<Response> {
  const stripe = stripeFor(env);
  const webhookSecret = setting(env, 'STRIPE_WEBHOOK_SECRET');
  if (!stripe || !webhookSecret) return new Response('Not set up', { status: 503 });
  // The signature covers the exact raw body, so it's read as text before anything parses it
  const payload = await request.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(payload, request.headers.get('stripe-signature') ?? '', webhookSecret, undefined, Stripe.createSubtleCryptoProvider());
  } catch {
    return new Response('Invalid signature', { status: 400 });
  }
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    try {
      await fulfill(env, stripe, event.data.object.id);
    } catch (e) {
      // A 500 makes Stripe retry later; adding credits is safe to repeat
      console.error('Fulfillment failed', e);
      return new Response('Fulfillment failed', { status: 500 });
    }
  }
  return new Response('ok');
}

export async function postCheckoutConfirm(request: Request, env: Env): Promise<Response> {
  const stripe = stripeFor(env);
  const db = redis(env);
  if (!stripe || !db) return notSetUp();
  const user = await currentUser(db, request);
  if (!user) return Response.json({ error: 'Sign in to see your images.' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { sessionId?: unknown } | null;
  const sessionId = typeof body?.sessionId === 'string' && /^cs_[\w]{10,200}$/.test(body.sessionId) ? body.sessionId : null;
  if (!sessionId) return Response.json({ error: 'Unknown purchase.' }, { status: 400 });
  try {
    const done = await fulfill(env, stripe, sessionId);
    // Only the buyer can confirm their own purchase
    if (!done || done.userId !== user.id) return Response.json({ pending: true });
    return Response.json({ images: done.images });
  } catch (e) {
    console.error('Checkout confirm failed', e);
    return Response.json({ pending: true });
  }
}
