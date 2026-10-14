import { useEffect, useRef, useState } from 'react';
import { sendCode, startCheckout, verifyCode, type Me } from '../account.js';
import { formatPrice, IMAGE_PACKS, SIGNUP_FREE_IMAGES } from '../packs.js';

/** What the dialog is for: signing in, or buying images (which signs in first if needed). */
export type DialogPurpose = 'sign-in' | 'buy';

type Step = { name: 'email' } | { name: 'code'; email: string } | { name: 'packs' };

/** Sign in with an emailed 6-digit code, and buy image packs. A native modal <dialog>, so focus
 * stays inside, Escape closes it and the page behind can't be clicked. */
export function AccountDialog({ me, purpose, onClose, onSignedIn }: { me: Me; purpose: DialogPurpose; onClose: () => void; onSignedIn: () => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<Step>(me.user && purpose === 'buy' ? { name: 'packs' } : { name: 'email' });
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const submitEmail = () =>
    run(async () => {
      const address = email.trim();
      await sendCode(address);
      setCode('');
      setStep({ name: 'code', email: address });
    });

  const submitCode = (address: string) =>
    run(async () => {
      await verifyCode(address, code.trim());
      await onSignedIn();
      if (purpose === 'buy') setStep({ name: 'packs' });
      else onClose();
    });

  // Stays disabled on success: the page is leaving for Stripe, so the buttons shouldn't come back
  const [leaving, setLeaving] = useState(false);
  const buy = (packId: string) =>
    run(async () => {
      await startCheckout(packId);
      setLeaving(true);
    });

  const title = step.name === 'packs' ? 'Buy images' : purpose === 'buy' ? 'Sign in to buy images' : 'Sign in';

  return (
    <dialog ref={ref} className="account-dialog" aria-labelledby="account-dialog-title" onClose={onClose}>
      <div className="dialog-head">
        <h2 id="account-dialog-title">{title}</h2>
        <button type="button" className="link-button" onClick={onClose} aria-label="Close">
          Close
        </button>
      </div>

      {step.name === 'email' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitEmail();
          }}
        >
          <p className="muted">
            {purpose === 'buy'
              ? 'Images you buy are saved to your account, so they work on any device.'
              : `We'll email you a 6-digit code. No password needed; your first sign-in creates the account, with ${SIGNUP_FREE_IMAGES} free images to start.`}
          </p>
          <label className="field">
            <span>Email</span>
            <input type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
          </label>
          <div className="dialog-actions">
            <button type="submit" className="primary" disabled={busy || !email.trim()}>
              {busy ? 'Sending…' : 'Email me a code'}
            </button>
          </div>
        </form>
      )}

      {step.name === 'code' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitCode(step.email);
          }}
        >
          <p className="muted">
            We sent a code to <strong>{step.email}</strong>. It expires in 10 minutes.
          </p>
          <label className="field">
            <span>6-digit code</span>
            <input
              className="code-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              disabled={busy}
            />
          </label>
          <div className="dialog-actions">
            <button type="submit" className="primary" disabled={busy || code.length !== 6}>
              {busy ? 'Checking…' : 'Sign in'}
            </button>
            <button
              type="button"
              className="link-button"
              disabled={busy}
              onClick={() => {
                setError(null);
                setStep({ name: 'email' });
              }}
            >
              Use a different email
            </button>
          </div>
        </form>
      )}

      {step.name === 'packs' && (
        <div>
          <p className="muted">
            {me.user ? <>Signed in as {me.user.email}. </> : null}
            {me.allowance?.freePerDay ? 'Bought images never expire and are used only after the free daily ones.' : 'Bought images never expire.'} Payment is handled by Stripe.
          </p>
          <ul className="packs">
            {IMAGE_PACKS.map((p) => (
              <li key={p.id}>
                <button type="button" className="pack" disabled={busy || leaving} onClick={() => void buy(p.id)}>
                  <span className="pack-label">{p.label}</span>
                  <span className="pack-price">{formatPrice(p.priceCents)}</span>
                  {p.note && <span className="pack-note">{p.note}</span>}
                </button>
              </li>
            ))}
          </ul>
          {(busy || leaving) && !error && <p className="muted">Opening secure checkout…</p>}
        </div>
      )}

      {error && (
        <p className="report-error" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
