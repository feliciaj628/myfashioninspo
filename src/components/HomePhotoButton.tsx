import { useState } from 'react';
import { fetchHomePhotos, saveHomePhoto } from '../client/account.js';
import { BANNER_SLOTS, CAPTION_MAX, HOME_SLOTS, homePhotosWith, type HomePhoto } from '../shared/homePhotos.js';
import { drawShareBanner } from '../lib/shareBanner.js';

type State = { step: 'closed' | 'open' | 'saving' } | { step: 'saved'; slot: number } | { step: 'failed'; message: string };

/** "Use on home page" under an outfit's photo, for the site owner (HOME_PHOTO_EMAILS): puts the
 * picture the card is showing in one of the home page's six spots, with an editable caption. A
 * spot on the share banner (BANNER_SLOTS) redraws the banner too. */
export function HomePhotoButton({ src, caption: suggested, alt }: { src: string; caption: string; alt: string }) {
  const [state, setState] = useState<State>({ step: 'closed' });
  const [slot, setSlot] = useState<number>(HOME_SLOTS[0]);
  const [caption, setCaption] = useState(suggested);

  const save = async () => {
    setState({ step: 'saving' });
    try {
      const photo = { slot, caption: caption.trim(), alt };
      // On the banner: draw it with this picture in its spot and the current photos in the others
      let share: Blob | undefined;
      if ((BANNER_SLOTS as readonly number[]).includes(slot)) {
        const current = homePhotosWith(await fetchHomePhotos(true));
        share = await drawShareBanner(current.map((p): HomePhoto => (p.slot === slot ? { ...photo, src } : p)));
      }
      await saveHomePhoto(photo, src, share);
      setState({ step: 'saved', slot });
    } catch (e) {
      setState({ step: 'failed', message: e instanceof Error ? e.message : 'Something went wrong. Please try again.' });
    }
  };

  if (state.step === 'closed')
    return (
      <button type="button" className="link-button" onClick={() => setState({ step: 'open' })}>
        Use on home page
      </button>
    );

  if (state.step === 'saved')
    return (
      <p className="report-done" role="status">
        On the home page in spot {state.slot}. <a href="/">View</a>{' '}
        <button type="button" className="link-button" onClick={() => setState({ step: 'open' })}>
          Use again
        </button>
      </p>
    );

  const saving = state.step === 'saving';
  return (
    <form
      className="report-form home-photo-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset disabled={saving}>
        <legend>Use this photo on the home page</legend>
        <div className="home-photo-slots" role="radiogroup" aria-label="Spot">
          {HOME_SLOTS.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={slot === s} className={`chip ${slot === s ? 'active' : ''}`} onClick={() => setSlot(s)}>
              {s}
            </button>
          ))}
        </div>
        <p className="home-photo-hint">Spots 1–3 are also the large photos at the top; 1, 4 and 5 make the picture shown when the site's link is shared.</p>
        <label className="field">
          <span>Caption</span>
          <input value={caption} maxLength={CAPTION_MAX} required onChange={(e) => setCaption(e.target.value)} />
        </label>
      </fieldset>
      {state.step === 'failed' && (
        <p className="report-error" role="alert">
          {state.message}
        </p>
      )}
      <div className="report-actions">
        <button type="submit" className="primary" disabled={saving || !caption.trim()}>
          {saving ? 'Saving…' : `Put in spot ${slot}`}
        </button>
        <button type="button" className="link-button" disabled={saving} onClick={() => setState({ step: 'closed' })}>
          Cancel
        </button>
      </div>
    </form>
  );
}
