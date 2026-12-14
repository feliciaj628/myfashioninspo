import { useRef, useState } from 'react';
import { MODEL_SIZES, type Profile } from '../shared/types.js';
import { EMPTY_HISTORY, generateOutfits, remember, type GeneratedOutfits, type History } from '../engine/engine.js';
import { KIBBE, OCCASIONS, SEASONS } from '../engine/styleData.js';
import { saveLook, type Me } from '../client/account.js';
import type { SavedPieces } from '../client/saved.js';
import { useCssHeightVar } from '../lib/useCssHeightVar.js';
import { rovingRadio } from '../lib/rovingRadio.js';
import type { DialogPurpose } from './AccountDialog.js';
import { OutfitCard } from './OutfitCard.js';
import { ProfilePanel } from './ProfilePanel.js';
import { SizeIcon } from './SizeIcon.js';

/* The generator page (/create): the style profile, the occasion and model-size pickers, Generate and
 * the outfit it makes. It's its own chunk, loaded by App only on /create, because the outfit engine
 * and its data (formulas, styling rules, garment traits) are most of the site's code and the other
 * pages never use them. The profile itself lives in App, which keeps it in sync with the account
 * from any page. */

/** Short occasion names for home page captions ("Everyday casual" → "Everyday") */
const OCCASION_WORD: Record<string, string> = { everyday: 'Everyday', work: 'Work', date: 'Date', event: 'Event', weekend: 'Weekend' };

/** The home page caption suggested for a look made from `profile`: season · Kibbe type · occasion,
 * the parts picked (model sizes are never named on screen) */
function homeCaption(profile: Profile, occasionId: string): string {
  const season = SEASONS.find((s) => s.id === profile.seasons[0])?.label;
  const kibbe = KIBBE.find((k) => k.id === profile.kibbe[0])?.label;
  return [season, kibbe, OCCASION_WORD[occasionId] ?? OCCASIONS.find((o) => o.id === occasionId)?.label].filter(Boolean).join(' · ');
}

/** Why the visitor can't make an image right now, from /api/me, or undefined if they can (or it
 * isn't known): nothing free today and nothing bought. Only these two are certain enough to skip
 * asking the server; the site's daily cap and an outage are still left to it. */
function noImagesLeft(me: Me | null): 'free' | 'paid-only' | undefined {
  const a = me?.allowance;
  if (!a || a.unlimited || a.credits > 0) return undefined;
  if (a.freePerDay === 0) return 'paid-only';
  return a.freeLeft === 0 ? 'free' : undefined;
}

export function CreatePage({
  me,
  profile,
  onProfileChange,
  pieces,
  onOpen,
  onImageUsed,
}: {
  me: Me | null;
  profile: Profile;
  onProfileChange: (profile: Profile) => void;
  pieces: SavedPieces;
  onOpen: (purpose: DialogPurpose) => void;
  /** An image was made, so the images left (in the nav bar) need refreshing */
  onImageUsed: () => void;
}) {
  const [outfits, setOutfits] = useState<GeneratedOutfits | null>(null);
  // Looks shown this session, so the next Generate picks something different
  const [history, setHistory] = useState<History>(EMPTY_HISTORY);
  const toolbarRef = useRef<HTMLDivElement>(null);
  useCssHeightVar(toolbarRef, '--toolbar-h');

  const handleGenerate = () => {
    const seed = Math.floor(Math.random() * 2 ** 31);
    const result = generateOutfits(profile, seed, 1, history);
    setOutfits(result);
    setHistory(result.outfits.reduce(remember, history));
    // Bring the new photo into view (if it isn't already): its top lines up under the sticky bars
    requestAnimationFrame(() =>
      document.querySelector('.outfit .image-frame')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }),
    );
  };

  // Arrow keys move through the occasion and model-size radios; Tab stops only on the checked one
  const occasionRadio = rovingRadio(OCCASIONS.map((o) => o.id), profile.occasion, (occasion) => onProfileChange({ ...profile, occasion }));
  const sizeRadio = rovingRadio(MODEL_SIZES.map(([id]) => id), profile.modelSize, (modelSize) => onProfileChange({ ...profile, modelSize }));

  return (
    <>
      {/* The page's title for screen readers; on screen the nav bar names it, which leaves room for
          the whole photo below the Generate button */}
      <h1 className="visually-hidden">Outfit ideas</h1>
      <div className="layout">
        <ProfilePanel profile={profile} onChange={onProfileChange} presets={!!me?.user && me.admin} />

        <section className="generator" aria-label="Generate an outfit">
          {/* Sticks under the nav bar, so Generate stays in reach while looking at a photo; its
              height sizes the photo to fit the screen below it */}
          <div className="toolbar" ref={toolbarRef}>
            <div className="toolbar-pickers">
              <div className="occasion-picker" role="radiogroup" aria-label="Occasion">
                {OCCASIONS.map((o, i) => (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={profile.occasion === o.id}
                    className={`chip ${profile.occasion === o.id ? 'active' : ''}`}
                    onClick={() => onProfileChange({ ...profile, occasion: o.id })}
                    {...occasionRadio(i)}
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
                      onClick={() => onProfileChange({ ...profile, modelSize: id })}
                      {...sizeRadio(i)}
                    >
                      <SizeIcon size={id} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <button type="button" className="primary" onClick={handleGenerate}>
              Generate outfit
            </button>
          </div>

          {!outfits && (
            <div className="empty-state">
              <h2>Ready when you are</h2>
              <p>
                Pick an occasion and generate a look. Your style profile is optional, but each part you fill
                in makes the outfit more personal. It's shaped by your color season, Kibbe type and Kitchener essence.
              </p>
              <p className="muted">Images are AI-generated and can take up to a minute.</p>
            </div>
          )}

          {outfits?.outfits.map((o) => (
            <OutfitCard
              key={o.id}
              outfit={o}
              modelSize={profile.modelSize}
              onBuy={me?.payments ? () => onOpen('buy') : undefined}
              onSignUp={me?.accounts && !me.user ? () => onOpen('sign-up') : undefined}
              noImagesLeft={noImagesLeft(me)}
              onImageUsed={onImageUsed}
              onSave={me?.accounts && me.user ? saveLook : undefined}
              pieces={me?.accounts && me.user ? pieces : undefined}
              homeCaption={me?.homePhotos ? homeCaption(profile, o.occasion) : undefined}
            />
          ))}
        </section>
      </div>
    </>
  );
}
