import { useEffect, useState } from 'react';
import { fetchHomePhotos, type Me } from '../client/account.js';
import { DEFAULT_HOME_PHOTOS, homePhotosWith, type HomePhoto } from '../shared/homePhotos.js';
import { formatPrice, IMAGE_PACKS, SIGNUP_FREE_IMAGES } from '../shared/packs.js';

/* The home page (/): what the site does, example looks, the style systems, image packs, and a
 * sign-up. It follows the site's live settings (from /api/me): sign-up only when accounts are on,
 * pricing only when packs are for sale, daily free images only when the site gives them. Signed-in
 * visitors get the same page with "Create an outfit" in place of sign-up. The six photos are the
 * ones the site owner picked (src/homePhotos.ts), built-in ones in spots not filled yet. */

const STEPS = [
  { title: 'Tell us your style', body: 'Add your color season, Kibbe type, essence or favorite aesthetic. All optional; each one you add makes the outfits more yours.' },
  { title: 'Generate a look', body: 'Pick an occasion and a model size. You get a complete outfit, every piece chosen to suit you, with an AI photo of it on.' },
  { title: 'Save it and shop it', body: 'Keep the looks and pieces you love. Every piece links to a shopping search for that exact item.' },
];

const SYSTEMS = [
  { name: 'Color season', body: 'Twelve seasons, from Bright Spring to Deep Winter. Your palette sets every color, down to shoes and bag.' },
  { name: 'Kibbe type', body: "Thirteen body types. Yours decides the fit, length and fabric of each piece, and the model's frame in the photo." },
  { name: 'Kitchener essence', body: 'Seven essences, like Romantic or Gamine. They set the finish: detail, edges, texture and accessories.' },
  { name: 'Aesthetic', body: 'Old money, dark academia, streetwear, cottagecore and more. The overall look the outfit is built around.' },
];

/** The small and full copies of a built-in photo for the browser to choose from; picked photos
 * have one size only. */
const srcSet = (p: HomePhoto) => (p.srcSmall ? `${p.srcSmall} 320w, ${p.src} 512w` : undefined);

export function HomePage({ me, onSignUp }: { me: Me | null; onSignUp: () => void }) {
  // Before /api/me answers, the sign-up version shows (most visitors are new)
  const canSignUp = me ? me.accounts && !me.user : true;
  const freeDaily = me?.allowance?.freePerDay ?? 0;
  const payments = me?.payments ?? false;
  // The photos are known once /api/home-photos answers (cached for a minute, so usually at once):
  // until then the spots are plain placeholders, so a built-in photo is never shown and then
  // swapped for the owner's pick. If the request fails, the built-in photos show.
  const [photos, setPhotos] = useState<readonly HomePhoto[] | null>(null);
  useEffect(() => {
    let live = true;
    void fetchHomePhotos().then((saved) => live && setPhotos(homePhotosWith(saved)));
    return () => {
      live = false;
    };
  }, []);
  const spots = photos ?? DEFAULT_HOME_PHOTOS;

  // The number of free images is said where it sells (the hero button, the pricing card), not in
  // every line; the closing button just repeats the ask
  const primary = (label: string) =>
    canSignUp ? (
      <button type="button" className="primary home-cta" onClick={onSignUp}>
        {label}
      </button>
    ) : (
      <a className="primary home-cta" href="/create">
        Create an outfit
      </a>
    );

  return (
    <div className="home">
      <section className="home-hero">
        <div className="home-hero-text">
          <h1>Outfits picked for your colors and your shape.</h1>
          <p className="home-lede">
            MyFashionInspo builds complete outfits from your color season, Kibbe type and Kitchener essence, and shows each one on a model with
            an AI photo.
          </p>
          <div className="home-actions">
            {primary(`Sign up: ${SIGNUP_FREE_IMAGES} free images`)}
            {canSignUp && (
              <a className="home-secondary" href="/create">
                Try it first
              </a>
            )}
          </div>
          <p className="home-fineprint">
            {canSignUp ? 'No password, no card.' : me?.user ? 'Your profile, saved outfits and pieces are waiting.' : 'Fill in as much of your profile as you like, then generate.'}
            {freeDaily > 0 && ` Plus ${freeDaily} free images every day.`}
          </p>
        </div>
        <div className="home-hero-photos" aria-hidden="true">
          {spots.slice(0, 3).map((p, i) =>
            photos ? (
              // The first hero photo is the page's largest image: fetch it before anything else
              // Phones: the first is the collage's tall photo, about 60% of the width
              <img key={p.src} src={p.src} srcSet={srcSet(p)} sizes={i === 0 ? '(max-width: 760px) 62vw, 200px' : '(max-width: 760px) 31vw, 200px'} alt="" width={512} height={768} fetchPriority={i === 0 ? 'high' : 'auto'} />
            ) : (
              <span key={p.slot} className="home-photo-placeholder" />
            ),
          )}
        </div>
      </section>

      <section className="home-section band-white" aria-labelledby="how-title">
        <p className="eyebrow">Step by step</p>
        <h2 id="how-title">How it works</h2>
        <ol className="home-steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="home-step-num" aria-hidden="true">
                {i + 1}
              </span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="home-section" aria-labelledby="looks-title">
        <p className="eyebrow">Examples</p>
        <h2 id="looks-title">Made for different people</h2>
        <p className="home-section-lede">Six profiles, six outfits. Each photo is what the site made for that season and type.</p>
        <ul className="home-looks">
          {spots.map((p) => (
            <li key={p.slot}>
              <figure>
                {photos ? (
                  <img src={p.src} srcSet={srcSet(p)} sizes="(max-width: 760px) 62vw, (max-width: 1000px) 30vw, 180px" alt={p.alt} width={512} height={768} loading="lazy" decoding="async" />
                ) : (
                  <span className="home-photo-placeholder" />
                )}
                {/* Season, Kibbe type and occasion, one to a line (captions are saved as "a · b · c") */}
                <figcaption className="home-look-caption">
                  {p.caption.split(' · ').map((part) => (
                    <span key={part}>{part}</span>
                  ))}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-section band-white" aria-labelledby="systems-title">
        <p className="eyebrow">The style systems</p>
        <h2 id="systems-title">The style systems behind it</h2>
        <p className="home-section-lede">Know your type already? Use it. New to these? Pick what sounds like you and see what changes.</p>
        <dl className="home-systems">
          {SYSTEMS.map((s) => (
            <div key={s.name}>
              <dt>{s.name}</dt>
              <dd>{s.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      {payments && (
        <section className="home-section" aria-labelledby="pricing-title">
          <p className="eyebrow">Pricing</p>
          <h2 id="pricing-title">Simple, pay-as-you-go</h2>
          <p className="home-section-lede">
            Outfits, piece lists and shopping links are always free. Photos use images{freeDaily > 0 ? `, with ${freeDaily} free every day` : ''}, and packs never expire.
          </p>
          <ul className="home-packs">
            <li className="home-pack">
              <span className="home-pack-label">New account</span>
              <span className="home-pack-price">Free</span>
              <span className="home-pack-note">{SIGNUP_FREE_IMAGES} images to start</span>
            </li>
            {IMAGE_PACKS.map((p) => (
              <li key={p.id} className={`home-pack ${p.note ? 'featured' : ''}`}>
                <span className="home-pack-label">{p.label}</span>
                <span className="home-pack-price">{formatPrice(p.priceCents)}</span>
                <span className="home-pack-note">{p.note ?? `${formatPrice(Math.round(p.priceCents / p.images))} per image`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="home-closing">
        <h2>{canSignUp ? 'Your first outfits are on us' : 'Ready for a new look?'}</h2>
        <p>{canSignUp ? 'Sign up with your email. It takes a minute, and there’s no password.' : 'Pick an occasion and generate something new.'}</p>
        {primary('Sign up free')}
      </section>
    </div>
  );
}
