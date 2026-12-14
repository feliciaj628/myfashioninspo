import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import type { ModelSize, Outfit } from '../shared/types.js';
import { OCCASIONS, STYLES } from '../engine/styleData.js';
import { imageRequestFor } from '../shared/outfitImage.js';
import { DailyLimitError, outfitImageLink } from '../client/imageClient.js';
import { QUOTA_MESSAGES, SIGNUP_FREE_IMAGES } from '../shared/packs.js';
import { lookToSave, type LookToSave, type SavedLook, type SavedPieces } from '../client/saved.js';
import { HomePhotoButton } from './HomePhotoButton.js';
import { OutfitPieces } from './OutfitPieces.js';
import { ReportImage } from './ReportImage.js';

/** Renders take 10-40s; give up after this long */
const IMAGE_TIMEOUT_MS = 60_000;

/** loading: asking for the signed link · rendering: the <img> is loading it (hidden) ·
 * limit: no images left (see DailyLimitError), with the server's message */
type ImageState =
  | { status: 'loading' }
  | { status: 'rendering' | 'loaded'; src: string }
  | { status: 'error' | 'timeout' }
  | { status: 'limit'; message: string; limit: DailyLimitError['limit'] };

type SaveState = { step: 'idle' | 'saving' } | { step: 'saved'; image: boolean } | { step: 'failed'; message: string };

/** "Save" in the card's corner. Signed out it opens sign-in. A look saved before its picture
 * loaded gets the picture added once it does, so the saved page can show it. */
function SaveButton({ outfit, modelSize, src, onSave, onSignUp }: { outfit: Outfit; modelSize: ModelSize; src?: string; onSave?: (look: LookToSave, src?: string) => Promise<SavedLook>; onSignUp?: () => void }) {
  const [state, setState] = useState<SaveState>({ step: 'idle' });

  const save = async (withSrc: string | undefined) => {
    if (!onSave) return;
    setState({ step: 'saving' });
    try {
      const saved = await onSave(lookToSave(outfit, modelSize), withSrc);
      setState({ step: 'saved', image: saved.image });
    } catch (e) {
      setState({ step: 'failed', message: e instanceof Error ? e.message : 'Something went wrong. Please try again.' });
    }
  };

  // Saved before the picture loaded: add it once it does, quietly (the look is already saved)
  const needsPicture = state.step === 'saved' && !state.image && !!src;
  const addPicture = useEffectEvent(() => {
    onSave?.(lookToSave(outfit, modelSize), src).then(
      (saved) => setState({ step: 'saved', image: saved.image }),
      () => {},
    );
  });
  useEffect(() => {
    if (needsPicture) addPicture();
  }, [needsPicture]);

  if (state.step === 'saved')
    return (
      <p className="save-done" role="status">
        <span className="save-mark" aria-hidden="true">♥</span> Saved · <a href="/saved?tab=outfits">View saved</a>
      </p>
    );
  return (
    <div className="save-look">
      <button type="button" className="secondary save-button" disabled={state.step === 'saving'} onClick={onSave ? () => void save(src) : onSignUp}>
        <span aria-hidden="true">♡</span> {state.step === 'saving' ? 'Saving…' : 'Save'}
      </button>
      {!onSave && <span className="save-hint">Sign in to save outfits</span>}
      {state.step === 'failed' && (
        <span className="save-error" role="alert">
          {state.message}
        </span>
      )}
    </div>
  );
}

/** `onBuy` is set when the site sells image packs; `onSignUp` while the visitor is signed out of a
 * site that takes sign-ins; `noImagesLeft` when /api/me says the visitor can't make an image now
 * (signed out with no free images, say), so the card shows its prompt without asking the server;
 * `onImageUsed` lets the header refresh the images-left count after a new image loads; `onSave`
 * saves the look (with its picture, once loaded) to the signed-in account; `pieces` (signed in)
 * gives each piece a ♡ for the saved pieces list; `homeCaption` (the site owner) offers the loaded
 * photo for the home page, with that caption suggested. */
export function OutfitCard({
  outfit,
  modelSize,
  onBuy,
  onSignUp,
  noImagesLeft,
  onImageUsed,
  onSave,
  pieces,
  homeCaption,
}: {
  outfit: Outfit;
  modelSize: ModelSize;
  onBuy?: () => void;
  onSignUp?: () => void;
  noImagesLeft?: 'free' | 'paid-only';
  onImageUsed?: () => void;
  onSave?: (look: LookToSave, src?: string) => Promise<SavedLook>;
  pieces?: SavedPieces;
  homeCaption?: string;
}) {
  const request = useMemo(() => imageRequestFor(outfit, modelSize), [outfit, modelSize]);
  const [fetched, setImage] = useState<ImageState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // Signing in from the "no images" prompt brings the account's images: ask again right away
  const signedOut = !!onSignUp;
  const [wasSignedOut, setWasSignedOut] = useState(signedOut);
  if (wasSignedOut !== signedOut) {
    setWasSignedOut(signedOut);
    if (!signedOut && fetched.status === 'limit') setAttempt((a) => a + 1);
  }

  // Get the signed link; the <img> below then loads it and reports when it's done. When /api/me
  // already says there's nothing to make it with, there's no request (it could only be refused):
  // the card shows that prompt straight away, worked out here rather than stored.
  const image: ImageState = noImagesLeft ? { status: 'limit', message: QUOTA_MESSAGES[noImagesLeft], limit: noImagesLeft } : fetched;
  useEffect(() => {
    if (noImagesLeft) return;
    let live = true;
    setImage({ status: 'loading' });
    outfitImageLink(request).then(
      (src) => live && setImage({ status: 'rendering', src }),
      (e) => live && setImage(e instanceof DailyLimitError ? { status: 'limit', message: e.message, limit: e.limit } : { status: 'error' }),
    );
    return () => {
      live = false;
    };
  }, [request, attempt, noImagesLeft]);

  // Renders take 10-40s; give up after a minute
  const pending = image.status === 'loading' || image.status === 'rendering';
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setImage({ status: 'timeout' }), IMAGE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [pending, request, attempt]);

  const status = image.status;
  const failed = status === 'error' || status === 'timeout';
  const occasion = OCCASIONS.find((o) => o.id === outfit.occasion)?.label;

  return (
    <article className="outfit">
      {/* Title and Save sit beside the photo, so the photo starts at the top of the card and the
          whole of it fits under the sticky toolbar */}
      <div className="outfit-body with-head">
        <header className="outfit-head">
          <div>
            {occasion && <p className="eyebrow">{occasion}</p>}
            <h2>{outfit.name}</h2>
            {outfit.description && <p className="desc">{outfit.description}</p>}
          </div>
          {/* Keyed by look and model size: a new picture is a new save */}
          {(onSave || onSignUp) && <SaveButton key={`${outfit.id}-${modelSize}`} outfit={outfit} modelSize={modelSize} src={image.status === 'loaded' ? image.src : undefined} onSave={onSave} onSignUp={onSignUp} />}
        </header>

        <figure className="image-frame" aria-busy={pending}>
          {pending && (
            <div className="image-placeholder">
              <span className="spinner" aria-hidden="true" />
              <span>Generating image…</span>
              <span className="muted">This can take up to a minute.</span>
            </div>
          )}
          {image.status === 'limit' && (
            <div className="image-placeholder" role="status">
              {onSignUp && image.limit !== 'unavailable' ? (
                // Signed out: a new account starts with free images, so that's the way to keep going
                <>
                  <strong>Get {SIGNUP_FREE_IMAGES} free images</strong>
                  <span>Sign up with your email to see this look. No password needed.</span>
                  <button type="button" className="primary" onClick={onSignUp}>
                    Sign up
                  </button>
                </>
              ) : (
                <>
                  <strong>{image.limit === 'unavailable' ? 'Images are paused' : image.limit === 'paid-only' ? 'Images come in packs' : 'No free images left today'}</strong>
                  <span>{image.message}</span>
                  {/* Bought images work even after the free ones (or the site's daily share) run out */}
                  {onBuy && image.limit !== 'unavailable' && (
                    <>
                      {image.limit !== 'paid-only' && <span>Buy a pack to keep going now, or come back tomorrow for more free images.</span>}
                      <button type="button" className="primary" onClick={onBuy}>
                        Buy images
                      </button>
                    </>
                  )}
                </>
              )}
              {/* Only worth retrying when the block can lift by itself (limits couldn't be checked,
                  or the site's daily share): not while signed out or out of bought images */}
              {(image.limit === 'unavailable' || image.limit === 'site') && (
                <button type="button" className="link-button" onClick={() => setAttempt((a) => a + 1)}>
                  Try again
                </button>
              )}
              <span className="muted">You can still generate outfits; the pieces and styling rules always show.</span>
            </div>
          )}
          {failed && (
            <div className="image-placeholder failed" role="alert">
              <strong>Image didn't load</strong>
              <span>
                {status === 'timeout' ? 'The image generator took longer than a minute.' : 'The image generator returned an error.'}
              </span>
              <button type="button" className="secondary" onClick={() => setAttempt((a) => a + 1)}>
                Try again
              </button>
            </div>
          )}
          {(image.status === 'rendering' || image.status === 'loaded') && (
            <img
              // A fresh element per attempt, so "Try again" re-requests instead of reusing the failure
              key={`${image.src}#${attempt}`}
              src={image.src}
              alt={`AI-generated photo of the outfit: ${outfit.items.map((i) => i.label).join(', ')}`}
              decoding="async"
              hidden={image.status !== 'loaded'}
              onLoad={() => {
                setImage((s) => (s.status === 'rendering' ? { status: 'loaded', src: s.src } : s));
                onImageUsed?.();
              }}
              onError={() => setImage((s) => (s.status === 'rendering' ? { status: 'error' } : s))}
            />
          )}
          {image.status === 'loaded' && (
            <figcaption>
              <span>AI-generated</span>
              {/* Keyed by look and model size, so a new image starts with a fresh, closed form.
                  Signed-in only (the server refuses others), the same accounts that can save */}
              {onSave && (
                <ReportImage
                  key={`${outfit.id}-${modelSize}`}
                  report={{
                    outfitName: outfit.name,
                    aesthetic: STYLES.find((s) => s.id === outfit.style)?.label ?? null,
                    image: request,
                  }}
                />
              )}
              {homeCaption && (
                <HomePhotoButton
                  key={`home-${outfit.id}-${modelSize}`}
                  src={image.src}
                  caption={homeCaption}
                  alt={`AI-generated photo of the outfit: ${outfit.items.map((i) => `${i.ownColor ? '' : `${i.color.name} `}${i.label}`).join(', ')}`}
                />
              )}
            </figcaption>
          )}
        </figure>

        <OutfitPieces items={outfit.items} rules={outfit.notes} outfitId={outfit.id} pieces={pieces} />
      </div>
    </article>
  );
}
