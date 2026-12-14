// Image packs, paid through Stripe Checkout:
//   POST /api/checkout       { packId }  — signed in only; returns the Stripe payment page URL
//   POST /api/stripe-webhook             — Stripe's events: payments add the pack's credits;
//                                          refunds and disputes take them back (charge.refunded,
//                                          charge.dispute.created)
//   POST /api/checkout/confirm { sessionId } — called when the buyer lands back on the site, so
//                                           credits show right away even if the webhook is slow
// Credits are added at most once per payment (see credits.ts), whichever of the payment event and
// the confirm arrives first. The price always comes from src/packs.ts on the server, never from the browser.

import { IMAGE_PACKS } from '../../src/shared/packs.js';
import { currentUser } from '../auth.js';
import { addCreditsOnce, recordPurchase, takeBackCredits } from '../credits.js';
import { setting, type Env } from '../env.js';
import { redis } from '../redis.js';
import { stripe, verifyStripeEvent, type CheckoutSession, type Stripe } from '../stripe.js';

const notSetUp = () => Response.json({ error: 'Buying images is not set up on this site yet.' }, { status: 503 });

export async function postCheckout(request: Request, env: Env): Promise<Response> {
  const api = stripe(env);
  const db = redis(env);
  if (!api || !db) return notSetUp();
  const user = await currentUser(db, request);
  if (!user) return Response.json({ error: 'Sign in to buy images.' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { packId?: unknown } | null;
  const pack = IMAGE_PACKS.find((p) => p.id === body?.packId);
  if (!pack) return Response.json({ error: 'Unknown image pack.' }, { status: 400 });

  const origin = new URL(request.url).origin;
  // A Stripe error throws, and index.ts answers "Something went wrong. Please try again."
  const session = await api.request<CheckoutSession>('POST', '/v1/checkout/sessions', {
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
    success_url: `${origin}/create?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/create?checkout=cancelled`,
  });
  return Response.json({ url: session.url });
}

/** Adds a completed session's credits, once. Returns the number of images in the pack, or null if
 * the session isn't a paid image-pack purchase. */
async function fulfill(env: Env, api: Stripe, sessionId: string): Promise<{ images: number; userId: string } | null> {
  const db = redis(env);
  if (!db) throw new Error('Redis is not configured');
  const session = await api.request<CheckoutSession>('GET', `/v1/checkout/sessions/${encodeURIComponent(sessionId)}`);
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
  // Which account this payment credited, so a refund or dispute can take the credits back
  const paymentIntent = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
  if (paymentIntent) await recordPurchase(db, paymentIntent, userId, pack.images);
  // Marks the Checkout Session as credited, so a repeated event adds nothing
  await addCreditsOnce(db, `paid:${session.id}`, userId, pack.images);
  return { images: pack.images, userId };
}

export async function postStripeWebhook(request: Request, env: Env): Promise<Response> {
  const api = stripe(env);
  const webhookSecret = setting(env, 'STRIPE_WEBHOOK_SECRET');
  if (!api || !webhookSecret) return new Response('Not set up', { status: 503 });
  // The signature covers the exact raw body, so it's read as text before anything parses it
  const payload = await request.text();
  const event = await verifyStripeEvent(payload, request.headers.get('stripe-signature') ?? '', webhookSecret);
  if (!event) return new Response('Invalid signature', { status: 400 });
  try {
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      await fulfill(env, api, event.data.object.id);
    } else if (event.type === 'charge.refunded' || event.type === 'charge.dispute.created') {
      // Refunds take back the refunded share of the images; a dispute takes back all of them
      const db = redis(env);
      if (!db) throw new Error('Redis is not configured');
      const obj = event.data.object;
      const pi = typeof obj.payment_intent === 'string' ? obj.payment_intent : obj.payment_intent?.id;
      const share = event.type === 'charge.refunded' ? event.data.object.amount_refunded / Math.max(1, event.data.object.amount) : 1;
      if (pi) {
        const removed = await takeBackCredits(db, pi, share);
        console.log(`${event.type}: took back ${removed} credits for ${pi}`);
      }
    }
  } catch (e) {
    // A 500 makes Stripe retry later; every step is safe to repeat
    console.error('Stripe event failed', event.type, e);
    return new Response('Event failed', { status: 500 });
  }
  return new Response('ok');
}

export async function postCheckoutConfirm(request: Request, env: Env): Promise<Response> {
  const api = stripe(env);
  const db = redis(env);
  if (!api || !db) return notSetUp();
  const user = await currentUser(db, request);
  if (!user) return Response.json({ error: 'Sign in to see your images.' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { sessionId?: unknown } | null;
  const sessionId = typeof body?.sessionId === 'string' && /^cs_[\w]{10,200}$/.test(body.sessionId) ? body.sessionId : null;
  if (!sessionId) return Response.json({ error: 'Unknown purchase.' }, { status: 400 });
  try {
    const done = await fulfill(env, api, sessionId);
    // Only the buyer can confirm their own purchase
    if (!done || done.userId !== user.id) return Response.json({ pending: true });
    return Response.json({ images: done.images });
  } catch (e) {
    console.error('Checkout confirm failed', e);
    return Response.json({ pending: true });
  }
}
