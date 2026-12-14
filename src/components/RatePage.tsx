import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Me } from '../client/account.js';
import { imageRequestFor } from '../shared/outfitImage.js';
import { outfitImageLink } from '../client/imageClient.js';
import { nextItems, type QueueItem } from '../client/ratingQueue.js';
import { ESSENCES, KIBBE, OCCASIONS, SEASONS, STYLES } from '../engine/styleData.js';
import type { Profile } from '../shared/types.js';

/* The private rating page (/rate): one outfit at a time, as an AI photo plus its piece list, with
 * four answers. Ratings are saved to the rater's account (worker/routes/ratings.ts). Only accounts on
 * RATER_EMAILS get here; the server answers 404 to anyone else. */

type Answer = 'works' | 'okay' | 'no' | 'unsure';

const ANSWERS: { id: Answer; label: string; key: string }[] = [
  { id: 'works', label: 'Works', key: '1' },
  { id: 'okay', label: 'Okay', key: '2' },
  { id: 'no', label: "Doesn't work", key: '3' },
  { id: 'unsure', label: 'Not sure / skip', key: '4' },
];

/* Why an outfit doesn't work. "Photo is wrong" marks a rating as the image model's fault, so it can
 * be left out when tuning the outfit scorer. */
const REASONS: { id: string; label: string; question?: 'type-fit' | 'cohesion' }[] = [
  { id: 'shoes', label: 'Shoes' },
  { id: 'bag', label: 'Bag' },
  { id: 'colors', label: 'Colors clash' },
  { id: 'color-season', label: "Colors don't suit the season" },
  { id: 'pieces-clash', label: 'Pieces clash (style or shape)' },
  { id: 'too-dressy', label: 'Too dressy' },
  { id: 'too-casual', label: 'Too casual' },
  { id: 'season', label: 'Mixed seasons' },
  { id: 'proportions', label: 'Proportions' },
  { id: 'unflattering', label: 'Unflattering or awkward' },
  { id: 'too-busy', label: 'Too busy' },
  { id: 'not-aesthetic', label: "Doesn't read as the aesthetic", question: 'cohesion' },
  { id: 'not-my-type', label: "Doesn't fit my type", question: 'type-fit' },
  { id: 'photo-wrong', label: 'Photo is wrong' },
];

const GOAL = 200;
/** Outfits kept ready ahead of the current one, so the next photo has started rendering */
const LOOKAHEAD = 2;
/** Renders take 10-40s; give up after this long */
const IMAGE_TIMEOUT_MS = 60_000;

interface Counts {
  total: number;
  counts: Record<Answer, number>;
}

const labelOf = (list: { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? id;

/** The rated profile as labelled facts: Aesthetic Grunge, Occasion Date, Kibbe Romantic, … */
function profileFacts(item: QueueItem): [string, string][] {
  const p = item.profile;
  const facts: [string, string][] = [
    ['Aesthetic', p.styles.map((s) => labelOf(STYLES, s)).join(', ') || 'None'],
    ['Occasion', labelOf(OCCASIONS, item.outfit.occasion)],
    ['Kibbe', p.kibbe.map((k) => labelOf(KIBBE, k)).join(', ')],
    ['Essence', p.essences.map((e) => labelOf(ESSENCES, e)).join(', ')],
    ['Season', p.seasons.map((s) => labelOf(SEASONS, s)).join(', ')],
  ];
  return facts.filter(([, value]) => value);
}

/** The photo for one queue item, using the site's normal image route (cached, so revisiting is free) */
function RatePhoto({ item, modelSize }: { item: QueueItem; modelSize: Profile['modelSize'] }) {
  const request = useMemo(() => imageRequestFor(item.outfit, modelSize), [item, modelSize]);
  const [state, setState] = useState<{ status: 'loading' } | { status: 'rendering' | 'loaded'; src: string } | { status: 'error'; message: string }>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // Remounted per outfit (keyed by id), so it starts in "loading"; "Try again" resets it itself
  useEffect(() => {
    let live = true;
    outfitImageLink(request).then(
      (src) => live && setState({ status: 'rendering', src }),
      (e: unknown) => live && setState({ status: 'error', message: e instanceof Error ? e.message : 'The image generator returned an error.' }),
    );
    return () => {
      live = false;
    };
  }, [request, attempt]);

  const pending = state.status === 'loading' || state.status === 'rendering';
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setState({ status: 'error', message: 'The image generator took longer than a minute.' }), IMAGE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [pending, request, attempt]);

  return (
    <figure className="image-frame" aria-busy={pending}>
      {pending && (
        <div className="image-placeholder">
          <span className="spinner" aria-hidden="true" />
          <span>Generating image…</span>
          <span className="muted">You can rate from the pieces while it loads.</span>
        </div>
      )}
      {state.status === 'error' && (
        <div className="image-placeholder failed" role="alert">
          <strong>Image didn't load</strong>
          <span>{state.message}</span>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setState({ status: 'loading' });
              setAttempt((a) => a + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}
      {(state.status === 'rendering' || state.status === 'loaded') && (
        <img
          key={`${state.src}#${attempt}`}
          src={state.src}
          alt={`AI-generated photo of the outfit: ${item.outfit.items.map((i) => i.label).join(', ')}`}
          decoding="async"
          hidden={state.status !== 'loaded'}
          onLoad={() => setState((s) => (s.status === 'rendering' ? { status: 'loaded', src: s.src } : s))}
          onError={() => setState((s) => (s.status === 'rendering' ? { status: 'error', message: 'The image generator returned an error.' } : s))}
        />
      )}
    </figure>
  );
}

/** Starts the next outfits' photos rendering in the background, so they're ready when reached. A
 * hidden <img> is enough: the browser fetches it, and the server renders and caches it. */
function Prefetch({ items, modelSize }: { items: QueueItem[]; modelSize: Profile['modelSize'] }) {
  const [srcs, setSrcs] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    Promise.allSettled(items.map((it) => outfitImageLink(imageRequestFor(it.outfit, modelSize)))).then((rs) => {
      if (live) setSrcs(rs.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
    });
    return () => {
      live = false;
    };
  }, [items, modelSize]);
  return (
    <div hidden aria-hidden="true">
      {srcs.map((s) => (
        <img key={s} src={s} alt="" decoding="async" loading="eager" />
      ))}
    </div>
  );
}

export function RatePage({ me, profile }: { me: Me | null; profile: Profile }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'forbidden' | 'error'>('loading');
  const [counts, setCounts] = useState<Counts | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [reasons, setReasons] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const cursor = useRef(0);
  const done = useRef(new Set<string>());

  const fill = useCallback(
    (current: QueueItem[]) => {
      const need = LOOKAHEAD + 1 - current.length;
      if (need <= 0) return current;
      const skip = new Set([...done.current, ...current.map((i) => i.outfit.id)]);
      const next = nextItems(profile, skip, need, cursor.current);
      cursor.current = next.cursor;
      return [...current, ...next.items];
    },
    [profile],
  );

  // Load what's been rated already (on any device), then build the queue past it
  useEffect(() => {
    void (async () => {
      const res = await fetch('/api/ratings', { cache: 'no-store' }).catch(() => null);
      if (!res) return setStatus('error');
      if (res.status === 404) return setStatus('forbidden');
      if (!res.ok) return setStatus('error');
      const data = (await res.json()) as Counts & { done: string[] };
      done.current = new Set(data.done);
      setCounts({ total: data.total, counts: data.counts });
      // Build from the start of the stream each time: React runs this effect twice in development,
      // and a cursor left where the first run stopped would skip the first outfits
      cursor.current = 0;
      setQueue(fill([]));
      setStatus('ready');
    })();
  }, [fill]);

  const item = queue[0] ?? null;

  const submit = useCallback(
    async (chosen: Answer, why: string[]) => {
      if (!item || saving) return;
      setSaving(true);
      setMessage(null);
      try {
        const res = await fetch('/api/ratings', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ outfit: item.outfit, question: item.question, answer: chosen, reasons: why, profile: item.profile }),
        });
        const data = (await res.json().catch(() => ({}))) as { total?: number; error?: string };
        if (!res.ok) throw new Error(data.error ?? `Saving failed (${res.status})`);
        done.current.add(item.outfit.id);
        setCounts((c) => (c ? { total: data.total ?? c.total + 1, counts: { ...c.counts, [chosen]: c.counts[chosen] + 1 } } : c));
        setQueue((q) => fill(q.slice(1)));
        setAnswer(null);
        setReasons([]);
      } catch (e) {
        setMessage(e instanceof Error ? e.message : "Couldn't save the rating. Try again.");
      } finally {
        setSaving(false);
      }
    },
    [item, saving, fill],
  );

  const undo = useCallback(async () => {
    setMessage(null);
    const res = await fetch('/api/ratings/undo', { method: 'POST' }).catch(() => null);
    const data = res?.ok ? ((await res.json()) as { undone: string | null; total: number }) : null;
    if (!data?.undone) return setMessage('Nothing to undo.');
    done.current.delete(data.undone);
    // The undone outfit comes back to the front: rebuild the queue from the start, skipping rated ones
    cursor.current = 0;
    setQueue(fill([]));
    setCounts((c) => (c ? { ...c, total: data.total } : c));
    setMessage('Last rating removed.');
  }, [fill]);

  // Answer buttons: "Doesn't work" opens the reasons first; the others save straight away
  const choose = useCallback(
    (a: Answer) => {
      if (a === 'no') {
        setAnswer('no');
        setReasons([]);
      } else void submit(a, []);
    },
    [submit],
  );

  // Keyboard: 1-4 answer, Enter saves "Doesn't work" with the picked reasons, Escape closes them
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (status !== 'ready' || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      const hit = ANSWERS.find((a) => a.key === e.key);
      if (hit && answer !== 'no') {
        e.preventDefault();
        choose(hit.id);
      } else if (e.key === 'Enter' && answer === 'no') {
        e.preventDefault();
        void submit('no', reasons);
      } else if (e.key === 'Escape' && answer === 'no') {
        setAnswer(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status, answer, reasons, choose, submit]);

  if (status === 'loading') return <p className="rate-status">Loading…</p>;
  if (status === 'forbidden')
    return (
      <div className="empty-state">
        <h1>Not found</h1>
        <p>{me?.user ? 'This page is only for raters.' : 'Sign in with a rater account to use this page.'}</p>
        <p>
          <a href="/">Back to MyFashionInspo</a>
        </p>
      </div>
    );
  if (status === 'error')
    return (
      <div className="empty-state">
        <h1>Couldn't load ratings</h1>
        <p>Check your connection and reload the page.</p>
      </div>
    );

  const question = item?.question === 'type-fit' ? 'Does this fit your type?' : 'Does this outfit go together?';
  const total = counts?.total ?? 0;

  return (
    <div className="rate">
      <div className="rate-head">
        <div>
          <h1>Rate outfits</h1>
          <p className="desc">
            Judge each look as an outfit. Rate how it goes together, not whether you'd wear it, unless the question
            asks about your type.
          </p>
        </div>
        <div className="rate-progress">
          <span>
            <strong>{total}</strong> / {GOAL} rated
          </span>
          <div className="rate-bar" aria-hidden="true">
            <span style={{ width: `${Math.min(100, (100 * total) / GOAL)}%` }} />
          </div>
          {counts && (
            <span className="muted">
              {counts.counts.works} works · {counts.counts.okay} okay · {counts.counts.no} no · {counts.counts.unsure} skipped
            </span>
          )}
          <span className="rate-links">
            <button type="button" className="link-button" onClick={() => void undo()}>
              Undo last
            </button>
            {' · '}
            <a href="/api/ratings?export=1">Download ratings</a>
          </span>
        </div>
      </div>

      {!item ? (
        <div className="empty-state">
          <h2>All caught up</h2>
          <p>There are no more outfits in the queue.</p>
        </div>
      ) : (
        <article className="outfit">
          <header className="outfit-head">
            <div>
              <p className="eyebrow">{item.question === 'type-fit' ? 'Type check' : 'Cohesion check'}</p>
              <h2>{question}</h2>
              <ul className="rate-profile" aria-label="Rated profile">
                {profileFacts(item).map(([label, value]) => (
                  <li key={label}>
                    <span className="rate-profile-label">{label}</span> {value}
                  </li>
                ))}
              </ul>
            </div>
          </header>

          <div className="outfit-body">
            <RatePhoto key={item.outfit.id} item={item} modelSize={profile.modelSize} />

            <div className="pieces">
              <h3>The pieces</h3>
              <ul>
                {item.outfit.items.map((i) => (
                  <li key={i.slot + i.label}>
                    <span className="piece-slot">{i.slot}</span>
                    <span className="piece-name">
                      <span className="dot" style={{ background: i.color.hex }} aria-hidden="true" />
                      <span>
                        {!i.ownColor && <span className="piece-color">{i.color.name} </span>}
                        {[i.fabric, ...i.cut.filter((c) => !c.startsWith('with ')), i.label, ...i.cut.filter((c) => c.startsWith('with '))].filter(Boolean).join(' ')}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>

              <div className="rate-answers" role="group" aria-label={question}>
                {ANSWERS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className={`rate-answer rate-${a.id} ${answer === a.id ? 'active' : ''}`}
                    disabled={saving}
                    onClick={() => choose(a.id)}
                  >
                    <kbd>{a.key}</kbd> {a.label}
                  </button>
                ))}
              </div>

              {answer === 'no' && (
                <div className="rate-reasons">
                  <p className="hint">What's off? Pick any (optional), then save.</p>
                  <div className="rate-reason-list">
                    {REASONS.filter((r) => !r.question || r.question === item.question).map((r) => {
                      const on = reasons.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          className={`chip ${on ? 'active' : ''}`}
                          aria-pressed={on}
                          onClick={() => setReasons((rs) => (on ? rs.filter((x) => x !== r.id) : [...rs, r.id]))}
                        >
                          {r.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="rate-reason-actions">
                    <button type="button" className="primary" disabled={saving} onClick={() => void submit('no', reasons)}>
                      Save <kbd>Enter</kbd>
                    </button>
                    <button type="button" className="link-button" onClick={() => setAnswer(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {message && (
                <p className="rate-message" role="status">
                  {message}
                </p>
              )}
              <p className="hint rate-keys">
                Keys: <kbd>1</kbd> works · <kbd>2</kbd> okay · <kbd>3</kbd> doesn't work · <kbd>4</kbd> not sure
              </p>
            </div>
          </div>
        </article>
      )}

      <Prefetch items={queue.slice(1)} modelSize={profile.modelSize} />
    </div>
  );
}
