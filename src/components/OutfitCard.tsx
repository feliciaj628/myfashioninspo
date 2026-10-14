import { useEffect, useMemo, useState } from 'react';
import type { ModelSize, Outfit } from '../types.js';
import { OCCASIONS, STYLES } from '../styleData.js';
import { imageRequestFor } from '../outfitImage.js';
import { DailyLimitError, outfitImageLink } from '../imageClient.js';
import { SIGNUP_FREE_IMAGES } from '../packs.js';
import { ReportImage } from './ReportImage';

/** Renders take 10-40s; give up after this long */
const IMAGE_TIMEOUT_MS = 60_000;

/** loading: asking for the signed link · rendering: the <img> is loading it (hidden) ·
 * limit: no images left (see DailyLimitError), with the server's message */
type ImageState =
  | { status: 'loading' }
  | { status: 'rendering' | 'loaded'; src: string }
  | { status: 'error' | 'timeout' }
  | { status: 'limit'; message: string; limit: DailyLimitError['limit'] };

/** "navy soft viscose wide boat neckline blouse with bell sleeves" */
function describe(item: Outfit['items'][number]): string {
  return [
    item.fabric,
    ...item.cut.filter((c) => !c.startsWith('with ')),
    item.label,
    ...item.cut.filter((c) => c.startsWith('with ')),
  ]
    .filter(Boolean)
    .join(' ');
}

/** `onBuy` is set when the site sells image packs; `onSignUp` while the visitor is signed out of a
 * site that takes sign-ins; `onImageUsed` lets the header refresh the images-left count after a
 * new image loads. */
export function OutfitCard({ outfit, modelSize, onBuy, onSignUp, onImageUsed }: { outfit: Outfit; modelSize: ModelSize; onBuy?: () => void; onSignUp?: () => void; onImageUsed?: () => void }) {
  const rules = outfit.notes;
  const request = useMemo(() => imageRequestFor(outfit, modelSize), [outfit, modelSize]);
  const [image, setImage] = useState<ImageState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // Signing in from the "no images" prompt brings the account's images: ask again right away
  const signedOut = !!onSignUp;
  const [wasSignedOut, setWasSignedOut] = useState(signedOut);
  if (wasSignedOut !== signedOut) {
    setWasSignedOut(signedOut);
    if (!signedOut && image.status === 'limit') setAttempt((a) => a + 1);
  }

  // Get the signed link; the <img> below then loads it and reports when it's done
  useEffect(() => {
    let live = true;
    setImage({ status: 'loading' });
    outfitImageLink(request).then(
      (src) => live && setImage({ status: 'rendering', src }),
      (e) => live && setImage(e instanceof DailyLimitError ? { status: 'limit', message: e.message, limit: e.limit } : { status: 'error' }),
    );
    return () => {
      live = false;
    };
  }, [request, attempt]);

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
      <header className="outfit-head">
        {occasion && <p className="eyebrow">{occasion}</p>}
        <h2>{outfit.name}</h2>
        {outfit.description && <p className="desc">{outfit.description}</p>}
      </header>

      <div className="outfit-body">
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
                  <span>Sign up with your email to get {SIGNUP_FREE_IMAGES} free images. No password needed.</span>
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
              <button type="button" className="link-button" onClick={() => setAttempt((a) => a + 1)}>
                Try again
              </button>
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
              {/* Keyed by look and model size, so a new image starts with a fresh, closed form */}
              <ReportImage
                key={`${outfit.id}-${modelSize}`}
                report={{
                  outfitName: outfit.name,
                  aesthetic: STYLES.find((s) => s.id === outfit.style)?.label ?? null,
                  image: request,
                }}
              />
            </figcaption>
          )}
        </figure>

        <div className="pieces">
          <h3>The pieces</h3>
          <ul>
            {outfit.items.map((item) => (
              <li key={item.slot + item.label}>
                <span className="piece-slot">{item.slot}</span>
                <span className="piece-name">
                  <span className="dot" style={{ background: item.color.hex }} aria-hidden="true" />
                  <span>
                    {/* Google Shopping for this exact piece. Lens can't be linked to: Google stopped
                        loading images passed to it by URL, so it opened to an empty page. */}
                    <a className="piece-shop" href={`https://www.google.com/search?udm=28&q=${encodeURIComponent(item.query)}`} target="_blank" rel="noreferrer" title="Shop similar on Google">
                      {!item.ownColor && <span className="piece-color">{item.color.name} </span>}
                      {describe(item)}
                    </a>
                  </span>
                </span>
              </li>
            ))}
          </ul>

          {rules.length > 0 && (
            <details className="rules">
              <summary>Styling rules used ({rules.length})</summary>
              <ul>
                {rules.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
    </article>
  );
}
