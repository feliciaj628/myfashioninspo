import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type { Profile } from './shared/types.js';
import { loadProfile, migrateProfile, saveProfile } from './lib/storage.js';
import { confirmCheckout, fetchMe, fetchProfile, saveAccountProfile, signOut, type Me } from './client/account.js';
import { NavBar, type Page } from './components/NavBar.js';
import { AccountDialog, type DialogPurpose } from './components/AccountDialog.js';
import { HomePage } from './components/HomePage.js';
import { useSavedPieces } from './lib/useSavedPieces.js';

// The other pages are loaded only when visited: the generator (/create) brings the outfit engine and
// all its data, most of the site's code, which the home page never needs. Each becomes its own file
// that the browser fetches after this one; Suspense shows "Loading…" meanwhile. React.lazy wants a
// default export, so each named component is handed over as one.
const CreatePage = lazy(() => import('./components/CreatePage').then((m) => ({ default: m.CreatePage })));
const SavedPage = lazy(() => import('./components/SavedPage').then((m) => ({ default: m.SavedPage })));
const RatePage = lazy(() => import('./components/RatePage').then((m) => ({ default: m.RatePage })));

/** Home is /, the generator /create, saved outfits /saved and the private rating page /rate; the
 * static host serves index.html for all of them */
const PATH = location.pathname.replace(/\/+$/, '');
const PAGE: Page = PATH === '/create' ? 'create' : PATH === '/rate' ? 'rate' : PATH === '/saved' ? 'saved' : 'home';

/** Message after Stripe sends the buyer back, or when birthday images arrive */
type Notice = { kind: 'done' | 'pending' | 'cancelled' | 'birthday'; images?: number; name?: string } | null;

export default function App() {
  const [profile, setProfile] = useState<Profile>(loadProfile);
  const [me, setMe] = useState<Me | null>(null);
  const [dialog, setDialog] = useState<DialogPurpose | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  // Email of the signed-in account whose saved profile has been loaded; from then on, profile
  // changes save to that account too. Until then nothing is sent, so an unloaded account profile
  // can't be overwritten by this browser's.
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  const email = me?.user?.email ?? null;
  // Saved pieces load once per page view, so every ♡ shows whether its piece is saved
  const pieces = useSavedPieces(me?.accounts ? email : null);

  const refreshMe = useCallback(async () => {
    const next = await fetchMe();
    if (!next) return;
    setMe(next);
    // Only the request that added them reports birthday images, so this shows once a year
    if (next.user?.birthdayGift) setNotice({ kind: 'birthday', images: next.user.birthdayGift, name: next.user.name });
  }, []);

  useEffect(() => {
    // Back from Stripe: ?checkout=success&session_id=… or ?checkout=cancelled. The query is
    // cleared right away so a reload doesn't show the message again.
    const params = new URLSearchParams(location.search);
    const result = params.get('checkout');
    const sessionId = params.get('session_id');
    if (result) window.history.replaceState(null, '', location.pathname);
    void (async () => {
      if (result === 'cancelled') setNotice({ kind: 'cancelled' });
      if (result === 'success' && sessionId) {
        const r = await confirmCheckout(sessionId).catch(() => ({ pending: true as const }));
        setNotice('images' in r ? { kind: 'done', images: r.images } : { kind: 'pending' });
      }
      await refreshMe();
    })();
  }, [refreshMe]);

  // On sign-in: the account's saved profile replaces this browser's. An account without one yet
  // keeps this browser's, which the effect below then saves to it.
  useEffect(() => {
    if (!email || syncedFor === email) return;
    let cancelled = false;
    void (async () => {
      const saved = await fetchProfile();
      if (cancelled || saved === undefined) return;
      if (saved) {
        const p = migrateProfile(saved);
        setProfile(p);
        saveProfile(p);
      }
      setSyncedFor(email);
    })();
    return () => {
      cancelled = true;
    };
  }, [email, syncedFor]);

  // Signed in: each change is saved to the account, batched so a burst of clicks sends one request
  useEffect(() => {
    if (!email || syncedFor !== email) return;
    const timer = setTimeout(() => void saveAccountProfile(profile).catch(() => {}), 500);
    return () => clearTimeout(timer);
  }, [profile, email, syncedFor]);

  const handleProfileChange = (newProfile: Profile) => {
    setProfile(newProfile);
    saveProfile(newProfile);
  };

  const handleSignOut = async () => {
    await signOut().catch(() => {});
    setSyncedFor(null);
    await refreshMe();
  };

  return (
    <>
      <NavBar me={me} page={PAGE} onOpen={setDialog} onSignOut={() => void handleSignOut()} />
    <div className="app">
      {notice && (
        <p className={`notice ${notice.kind === 'cancelled' ? '' : 'success'}`} role="status">
          {notice.kind === 'birthday' && <>Happy birthday{notice.name ? `, ${notice.name}` : ''}! {notice.images} free images were added to your account.</>}
          {notice.kind === 'done' && <>Payment complete. {notice.images} images were added to your account.</>}
          {notice.kind === 'pending' && <>Thanks! Your payment is being confirmed; your images will appear in a minute or two.</>}
          {notice.kind === 'cancelled' && <>Checkout was cancelled. You weren't charged.</>}{' '}
          <button type="button" className="link-button" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </p>
      )}

      {/* One <main> landmark around whichever page this is, so screen readers can jump to it and
          every heading sits inside it */}
      <main className="page">
      <Suspense fallback={<p className="rate-status">Loading…</p>}>
        {PAGE === 'home' ? (
          <HomePage me={me} onSignUp={() => setDialog('sign-up')} />
        ) : PAGE === 'rate' ? (
          <RatePage me={me} profile={profile} />
        ) : PAGE === 'saved' ? (
          <SavedPage key={email ?? ''} me={me} pieces={pieces} onSignIn={() => setDialog('sign-in')} />
        ) : (
          <CreatePage me={me} profile={profile} onProfileChange={handleProfileChange} pieces={pieces} onOpen={setDialog} onImageUsed={() => void refreshMe()} />
        )}
      </Suspense>
      </main>

      <footer className="site-footer">
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
      </footer>

      {dialog && me && (
        <AccountDialog
          me={me}
          purpose={dialog}
          onClose={() => setDialog(null)}
          // Signing in from the home page goes straight to the generator, free images ready.
          // Buying keeps the dialog open for the packs, so that only refreshes.
          onSignedIn={PAGE === 'home' && (dialog === 'sign-up' || dialog === 'sign-in') ? async () => location.assign('/create') : refreshMe}
        />
      )}
    </div>
    </>
  );
}
