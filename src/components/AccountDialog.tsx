import { useEffect, useRef, useState } from 'react';
import { saveAccountDetails, sendCode, startCheckout, verifyCode, type Me } from '../client/account.js';
import { BIRTHDAY_FREE_IMAGES, BIRTHDAY_WAIT_DAYS, formatPrice, IMAGE_PACKS } from '../shared/packs.js';

/** What the dialog is for: signing up (from a sign-up offer), signing in (the nav's Sign in), buying
 * images (which signs in first if needed), or editing the signed-in account's name and birthday.
 * Sign-up and sign-in are the same email-code steps (the first sign-in creates the account); only
 * the wording differs. */
export type DialogPurpose = 'sign-up' | 'sign-in' | 'buy' | 'details';

type Step = { name: 'email' } | { name: 'code'; email: string } | { name: 'packs' } | { name: 'details' };

/** Today as YYYY-MM-DD in the visitor's time zone: the latest birthday the date picker allows. */
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

/** Sign in with an emailed 6-digit code, buy image packs, and edit profile details. A native modal
 * <dialog>, so focus stays inside, Escape closes it and the page behind can't be clicked. */
export function AccountDialog({ me, purpose, onClose, onSignedIn }: { me: Me; purpose: DialogPurpose; onClose: () => void; onSignedIn: () => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<Step>(me.user && purpose === 'buy' ? { name: 'packs' } : me.user && purpose === 'details' ? { name: 'details' } : { name: 'email' });
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState(me.user?.name ?? '');
  const [birthday, setBirthday] = useState(me.user?.birthday ?? '');
  // Saved birthdays are locked (the server refuses changes), so the field is read-only once set
  const birthdayLocked = !!me.user?.birthday;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // showModal() moves focus to the dialog's first focusable control (Close), overriding autoFocus,
  // so the form's first field is focused after it, and on each step change
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  useEffect(() => {
    ref.current?.querySelector<HTMLInputElement>('form input:not([readonly]):not(:disabled)')?.focus();
  }, [step.name]);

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
      else if (purpose === 'details') setStep({ name: 'details' });
      else onClose();
    });

  // Stays disabled on success: the page is leaving for Stripe, so the buttons shouldn't come back
  const [leaving, setLeaving] = useState(false);
  const buy = (packId: string) =>
    run(async () => {
      await startCheckout(packId);
      setLeaving(true);
    });

  const submitDetails = () =>
    run(async () => {
      await saveAccountDetails({ name: name.trim(), birthday });
      await onSignedIn();
      onClose();
    });

  const title =
    step.name === 'packs'
      ? 'Buy images'
      : step.name === 'details'
        ? 'Profile details'
        : purpose === 'buy'
          ? 'Sign in to buy images'
          : purpose === 'sign-in'
            ? 'Sign in'
            : 'Sign up';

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
              : purpose === 'sign-in'
                ? `We'll email you a 6-digit code. No password needed. New here? This creates your account, with free images to start.`
                : `Enter your email and we'll send a 6-digit code. No password needed. Already have an account? The same code signs you in.`}
          </p>
          <label className="field">
            <span>Email</span>
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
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

      {step.name === 'details' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitDetails();
          }}
        >
          <p className="muted">
            Both are optional and only shown to you. Add your birthday to get {BIRTHDAY_FREE_IMAGES} free images on it every year (starting {BIRTHDAY_WAIT_DAYS} days after you add it).
          </p>
          <label className="field">
            <span>Email</span>
            <input type="email" value={me.user?.email ?? ''} readOnly disabled />
          </label>
          <label className="field">
            <span>Name</span>
            <input autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} disabled={busy} />
          </label>
          <label className="field">
            <span>Birthday</span>
            <input
              type="date"
              autoComplete="bday"
              min="1900-01-01"
              max={today()}
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              disabled={busy || birthdayLocked}
              aria-describedby="birthday-note"
            />
            <small id="birthday-note" className="muted">
              {birthdayLocked ? "Your birthday can't be changed once it's added." : "Check it before saving: it can't be changed later."}
            </small>
          </label>
          <div className="dialog-actions">
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="report-error" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
