import { useCallback, useEffect, useState } from 'react';
import { MODEL_SIZES, type Profile } from './types.js';
import { SizeIcon } from './components/SizeIcon.js';
import { EMPTY_HISTORY, generateOutfits, remember, type GeneratedOutfits, type History } from './engine.js';
import { OCCASIONS } from './styleData.js';
import { loadProfile, migrateProfile, saveProfile } from './storage.js';
import { confirmCheckout, fetchMe, fetchProfile, saveAccountProfile, signOut, type Me } from './account.js';
import { ProfilePanel } from './components/ProfilePanel';
import { OutfitCard } from './components/OutfitCard';
import { AccountMenu } from './components/AccountMenu';
import { AccountDialog, type DialogPurpose } from './components/AccountDialog';
import { RatePage } from './components/RatePage';

/** The private rating page lives at /rate; the static host serves index.html for it */
const ON_RATE_PAGE = location.pathname.replace(/\/+$/, '') === '/rate';

/** Message after Stripe sends the buyer back */
type CheckoutNotice = { kind: 'done' | 'pending' | 'cancelled'; images?: number } | null;

export default function App() {
  const [profile, setProfile] = useState<Profile>(loadProfile);
  const [outfits, setOutfits] = useState<GeneratedOutfits | null>(null);
  // Looks shown this session, so the next Generate picks something different
  const [history, setHistory] = useState<History>(EMPTY_HISTORY);
  const [me, setMe] = useState<Me | null>(null);
  const [dialog, setDialog] = useState<DialogPurpose | null>(null);
  const [notice, setNotice] = useState<CheckoutNotice>(null);
  // Email of the signed-in account whose saved profile has been loaded; from then on, profile
  // changes save to that account too. Until then nothing is sent, so an unloaded account profile
  // can't be overwritten by this browser's.
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  const email = me?.user?.email ?? null;

  const refreshMe = useCallback(async () => {
    const next = await fetchMe();
    if (next) setMe(next);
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

  const handleGenerate = () => {
    const seed = Math.floor(Math.random() * 2 ** 31);
    const result = generateOutfits(profile, seed, 1, history);
    setOutfits(result);
    setHistory(result.outfits.reduce(remember, history));
  };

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
    <div className="app">
      <header className="top">
        <div className="top-row">
          <div>
            <h1>MyFashionInspo</h1>
            <p className="tagline">Outfit ideas shaped by your color season, Kibbe type and Kitchener essence.</p>
          </div>
          <AccountMenu me={me} onOpen={setDialog} onSignOut={() => void handleSignOut()} />
        </div>
        {notice && (
          <p className={`notice ${notice.kind === 'cancelled' ? '' : 'success'}`} role="status">
            {notice.kind === 'done' && <>Payment complete. {notice.images} images were added to your account.</>}
            {notice.kind === 'pending' && <>Thanks! Your payment is being confirmed; your images will appear in a minute or two.</>}
            {notice.kind === 'cancelled' && <>Checkout was cancelled. You weren't charged.</>}{' '}
            <button type="button" className="link-button" onClick={() => setNotice(null)}>
              Dismiss
            </button>
          </p>
        )}
      </header>

      {ON_RATE_PAGE ? (
        <RatePage me={me} profile={profile} />
      ) : (
      <div className="layout">
        <ProfilePanel profile={profile} onChange={handleProfileChange} />

        <main>
          <div className="toolbar">
            <div className="toolbar-pickers">
              <div className="occasion-picker" role="radiogroup" aria-label="Occasion">
                {OCCASIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={profile.occasion === o.id}
                    className={`chip ${profile.occasion === o.id ? 'active' : ''}`}
                    onClick={() => handleProfileChange({ ...profile, occasion: o.id })}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {/* Only changes the photo, so it sits with the generate controls, not the style profile */}
              <div className="model-picker" role="radiogroup" aria-labelledby="model-size-label">
                <span id="model-size-label" className="picker-label">
                  Model size
                </span>
                <div className="segmented size-icons">
                  {MODEL_SIZES.map(([id], i) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={profile.modelSize === id}
                      aria-label={`Size ${i + 1}`}
                      className={profile.modelSize === id ? 'active' : ''}
                      onClick={() => handleProfileChange({ ...profile, modelSize: id })}
                    >
                      <SizeIcon size={id} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <button type="button" className="primary" onClick={handleGenerate}>
              {outfits ? 'Generate another' : 'Generate outfit'}
            </button>
          </div>

          {!outfits && (
            <div className="empty-state">
              <h2>Ready when you are</h2>
              <p>
                Pick an occasion and generate a look. Your profile on the left is optional, but each part you fill
                in makes the outfit more personal.
              </p>
              <p className="muted">Images are AI-generated and can take up to a minute.</p>
            </div>
          )}

          {outfits?.outfits.map((o) => (
            <OutfitCard
              key={o.id}
              outfit={o}
              modelSize={profile.modelSize}
              onBuy={me?.payments ? () => setDialog('buy') : undefined}
              onSignUp={me?.accounts && !me.user ? () => setDialog('sign-in') : undefined}
              onImageUsed={() => void refreshMe()}
            />
          ))}
        </main>
      </div>
      )}

      <footer className="site-footer">
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
      </footer>

      {dialog && me && <AccountDialog me={me} purpose={dialog} onClose={() => setDialog(null)} onSignedIn={refreshMe} />}
    </div>
  );
}
