import { useEffect, useState } from 'react';
import { MODEL_SIZES, type ModelSize, type Outfit } from '../types';
import { OCCASIONS, STYLES } from '../styleData';
import { lensUrl, outfitImagePublicUrl, outfitImageUrl } from '../catalog';
import { ReportImage } from './ReportImage';

/** Flux/z-image renders can take 30s+; give up after this long. */
const IMAGE_TIMEOUT_MS = 60000;

type ImageStatus = 'loading' | 'loaded' | 'error' | 'timeout';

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

export function OutfitCard({ outfit, modelSize }: { outfit: Outfit; modelSize: ModelSize }) {
  const rules = outfit.notes;
  const imgUrl = outfitImageUrl({ ...outfit, modelSize });
  const [status, setStatus] = useState<ImageStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const [lastUrl, setLastUrl] = useState(imgUrl);

  if (lastUrl !== imgUrl) {
    setLastUrl(imgUrl);
    setStatus('loading');
  }

  useEffect(() => {
    if (status !== 'loading') return;
    const timeout = setTimeout(() => setStatus('timeout'), IMAGE_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [status, imgUrl, attempt]);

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
        <figure className="image-frame" aria-busy={status === 'loading'}>
          {status === 'loading' && (
            <div className="image-placeholder">
              <span className="spinner" aria-hidden="true" />
              <span>Generating image…</span>
              <span className="muted">This can take up to a minute.</span>
            </div>
          )}
          {failed && (
            <div className="image-placeholder failed" role="alert">
              <strong>Image didn't load</strong>
              <span>
                {status === 'timeout' ? 'The image generator took longer than a minute.' : 'The image generator returned an error.'}
              </span>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setAttempt((a) => a + 1);
                  setStatus('loading');
                }}
              >
                Try again
              </button>
            </div>
          )}
          {!failed && (
            <img
              key={`${imgUrl}#${attempt}`}
              src={imgUrl}
              alt={`AI-generated photo of the outfit: ${outfit.items.map((i) => i.label).join(', ')}`}
              decoding="async"
              onLoad={() => setStatus('loaded')}
              onError={() => setStatus('error')}
              hidden={status !== 'loaded'}
            />
          )}
          {status === 'loaded' && (
            <figcaption>
              <span>
                AI-generated ·{' '}
                <a href={lensUrl(outfitImagePublicUrl(imgUrl))} target="_blank" rel="noreferrer">
                  Find similar on Google Lens
                </a>
              </span>
              {/* Keyed by image, so a new look or model size starts with a fresh, closed form */}
              <ReportImage
                key={imgUrl}
                report={{
                  outfitName: outfit.name,
                  occasion: occasion ?? outfit.occasion,
                  aesthetic: STYLES.find((s) => s.id === outfit.style)?.label ?? null,
                  modelSize: MODEL_SIZES.find(([id]) => id === modelSize)?.[1] ?? modelSize,
                  pieces: outfit.items.map((i) => `${i.slot}: ${i.ownColor ? '' : `${i.color.name} `}${describe(i)}`),
                  imagePath: imgUrl,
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
                    {!item.ownColor && <span className="piece-color">{item.color.name} </span>}
                    {describe(item)}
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
