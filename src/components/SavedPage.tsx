import { useEffect, useRef, useState } from 'react';
import { deleteSavedLook, fetchSaved, type Me } from '../client/account.js';
import type { SavedLook, SavedPieceEntry, SavedPieces } from '../client/saved.js';
import { OCCASIONS } from '../engine/styleData.js';
import { SLOT_ORDER } from '../shared/types.js';
import { OutfitPieces, PieceHeart, PieceRow } from './OutfitPieces.js';

/* The saved page (/saved), in two tabs (?tab=outfits | pieces). Outfits are a grid of their stored
 * pictures (served from the account's copy, so nothing is rendered and no image is used); a tile
 * opens the look as it was saved, pieces and styling rules, in a dialog at /saved?tab=outfits#<id>.
 * Pieces are a shopping list, grouped by type. */

type Tab = 'outfits' | 'pieces';
type State = { status: 'loading' } | { status: 'ready'; looks: SavedLook[] } | { status: 'error'; message: string };
/** history.state of a look opened from the grid: closing it goes back to the grid's entry */
type OpenedFromGrid = { fromGrid: true };

const SAVED_DATE = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

const tabFromUrl = (): Tab => (new URLSearchParams(location.search).get('tab') === 'pieces' ? 'pieces' : 'outfits');
/** The look open in the dialog: the hash, on the Outfits tab */
const openFromUrl = (): string | null => (tabFromUrl() === 'outfits' && location.hash.slice(1)) || null;
const GRID_URL = '/saved?tab=outfits';

export function SavedPage({ me, pieces, onSignIn }: { me: Me | null; pieces: SavedPieces; onSignIn: () => void }) {
  const email = me?.user?.email ?? null;
  const [tab, setTab] = useState<Tab>(tabFromUrl);
  const [openId, setOpenId] = useState<string | null>(openFromUrl);
  const [state, setState] = useState<State>({ status: 'loading' });

  // Keyed by account in App, so a different account starts again from "Loading…"
  useEffect(() => {
    if (!email) return;
    let live = true;
    fetchSaved().then(
      (looks) => {
        if (!live) return;
        setState({ status: 'ready', looks });
        // A link to a look that isn't saved (anymore): just the grid
        const id = openFromUrl();
        if (id && !looks.some((l) => l.id === id)) {
          window.history.replaceState(null, '', GRID_URL);
          setOpenId(null);
        }
      },
      (e: Error) => live && setState({ status: 'error', message: e.message }),
    );
    return () => {
      live = false;
    };
  }, [email]);

  // Back/forward between tabs, and into and out of an open look
  useEffect(() => {
    const onPop = () => {
      setTab(tabFromUrl());
      setOpenId(openFromUrl());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Closing the dialog returns to the tile of the last look shown (prev/next may have moved on
  // from the one opened): focused, scrolled into view and flashed
  const lastOpen = useRef<string | null>(null);
  useEffect(() => {
    if (openId) {
      lastOpen.current = openId;
      return;
    }
    const tile = lastOpen.current ? document.getElementById(`look-${lastOpen.current}`) : null;
    lastOpen.current = null;
    if (!tile) return;
    tile.focus({ preventScroll: true });
    tile.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
    tile.classList.add('flash');
    const timer = setTimeout(() => tile.classList.remove('flash'), 1800);
    return () => {
      clearTimeout(timer);
      tile.classList.remove('flash');
    };
  }, [openId]);

  const go = (next: Tab, hash = '') => {
    window.history.pushState(null, '', `/saved?tab=${next}${hash}`);
    setTab(next);
    setOpenId(openFromUrl());
  };

  const open = (id: string) => {
    window.history.pushState({ fromGrid: true } satisfies OpenedFromGrid, '', `${GRID_URL}#${id}`);
    setOpenId(id);
  };

  // Prev/next and removing replace the entry, so Back closes the dialog rather than stepping back
  // through every look seen
  const show = (id: string) => {
    window.history.replaceState(window.history.state, '', `${GRID_URL}#${id}`);
    setOpenId(id);
  };

  // Opened from the grid: back to the grid's entry, so the next Back leaves the page. Opened from a
  // link: the same entry becomes the grid.
  const close = () => {
    setOpenId(null);
    if ((window.history.state as OpenedFromGrid | null)?.fromGrid) window.history.back();
    else window.history.replaceState(null, '', GRID_URL);
  };

  // Deleted on the server: the dialog moves on to the next look (the previous one at the end of
  // the list), or closes when it was the last
  const removed = (look: SavedLook) => {
    if (state.status !== 'ready') return;
    const i = state.looks.findIndex((l) => l.id === look.id);
    const neighbor = state.looks[i + 1] ?? state.looks[i - 1];
    setState({ status: 'ready', looks: state.looks.filter((l) => l.id !== look.id) });
    if (neighbor) show(neighbor.id);
    else close();
  };

  if (!me) return <p className="rate-status">Loading…</p>;
  if (!email)
    return (
      <div className="empty-state">
        <h1>Your saved outfits and pieces</h1>
        <p>{me.accounts ? 'Sign in to see what you saved. Saved outfits, their pictures and saved pieces are free to revisit.' : 'Saving needs accounts, which aren’t set up on this site yet.'}</p>
        {me.accounts && (
          <p>
            <button type="button" className="primary" onClick={onSignIn}>
              Sign in
            </button>
          </p>
        )}
      </div>
    );

  const looks = state.status === 'ready' ? state.looks : null;
  const openIndex = looks && openId ? looks.findIndex((l) => l.id === openId) : -1;

  return (
    <div className="saved">
      <div className="saved-head">
        <h1>Saved</h1>
        <div className="saved-tabs" role="tablist" aria-label="Saved">
          {(['outfits', 'pieces'] as const).map((t) => (
            <button key={t} type="button" role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls={`panel-${t}`} className={`chip ${tab === t ? 'active' : ''}`} onClick={() => go(t)}>
              {t === 'outfits' ? 'Outfits' : 'Pieces'}
            </button>
          ))}
        </div>
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="saved">
        {tab === 'outfits' ? <OutfitsTab state={state} onOpen={open} /> : <PiecesTab pieces={pieces} looks={looks} onOpenLook={(id) => go('outfits', `#${id}`)} />}
      </div>

      {looks && openIndex >= 0 && (
        <LookDialog
          look={looks[openIndex]}
          index={openIndex}
          count={looks.length}
          pieces={pieces}
          onPrev={() => openIndex > 0 && show(looks[openIndex - 1].id)}
          onNext={() => openIndex < looks.length - 1 && show(looks[openIndex + 1].id)}
          onClose={close}
          onRemoved={removed}
        />
      )}
    </div>
  );
}

function OutfitsTab({ state, onOpen }: { state: State; onOpen: (id: string) => void }) {
  if (state.status === 'loading') return <p className="rate-status">Loading…</p>;
  if (state.status === 'error')
    return (
      <div className="empty-state">
        <h2>Couldn't load your saved outfits</h2>
        <p>{state.message}</p>
      </div>
    );
  if (!state.looks.length)
    return (
      <div className="empty-state">
        <h2>No saved outfits yet</h2>
        <p>Press Save on any outfit you like and it'll be kept here, picture included. Revisiting it is free.</p>
        <p>
          <a href="/create">Generate an outfit</a>
        </p>
      </div>
    );
  return (
    <ul className="saved-grid">
      {state.looks.map((look) => (
        <li key={look.id}>
          <button type="button" id={`look-${look.id}`} className="saved-tile" onClick={() => onOpen(look.id)}>
            {look.image ? (
              <img src={`/api/saved/image?id=${look.id}`} alt="" loading="lazy" decoding="async" />
            ) : (
              <span className="saved-tile-blank">No picture saved</span>
            )}
            <span className="saved-tile-text">
              <span className="eyebrow">{OCCASIONS.find((o) => o.id === look.occasion)?.label ?? look.occasion}</span>
              <span className="saved-tile-name">{look.name}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** One saved look in a native modal <dialog> (focus stays inside, the page behind can't be
 * clicked): a full-screen sheet on phones. Prev/next buttons and ←/→ step through the grid's
 * order; Escape and Close close it. */
function LookDialog({
  look,
  index,
  count,
  pieces,
  onPrev,
  onNext,
  onClose,
  onRemoved,
}: {
  look: SavedLook;
  index: number;
  count: number;
  pieces: SavedPieces;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onRemoved: (look: SavedLook) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  // Each look starts at its top, not where the previous one was scrolled to
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
  }, [look.id]);

  // On the window, not the dialog: a prev/next button disabled at the end of the list drops focus
  // to the body, and the arrows should keep working
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === 'ArrowLeft') onPrev();
      else if (e.key === 'ArrowRight') onNext();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPrev, onNext]);

  return (
    // Escape and Close both end in the native close event, so closing has one path
    <dialog ref={ref} className="look-dialog" aria-labelledby="look-dialog-title" onClose={onClose}>
      <div className="look-dialog-bar">
        <button type="button" className="secondary" onClick={onPrev} disabled={index === 0}>
          <span aria-hidden="true">‹ </span>Prev
        </button>
        <span className="look-dialog-count">
          {index + 1} of {count}
        </span>
        <button type="button" className="secondary" onClick={onNext} disabled={index === count - 1}>
          Next<span aria-hidden="true"> ›</span>
        </button>
        <button type="button" className="link-button look-dialog-close" onClick={() => ref.current?.close()}>
          Close
        </button>
      </div>
      <LookDetails key={look.id} look={look} pieces={pieces} onRemoved={onRemoved} />
    </dialog>
  );
}

/** The look as it was saved, laid out like an outfit card. Remove deletes it straight away. */
function LookDetails({ look, pieces, onRemoved }: { look: SavedLook; pieces: SavedPieces; onRemoved: (look: SavedLook) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // On success the dialog moves on to another look (or closes), which unmounts this one
  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteSavedLook(look.id);
      onRemoved(look);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };

  return (
    <article className="look-dialog-look">
      <header className="outfit-head">
        <div>
          <p className="eyebrow">
            {OCCASIONS.find((o) => o.id === look.occasion)?.label ?? look.occasion} · Saved {SAVED_DATE.format(new Date(look.savedAt))}
          </p>
          <h2 id="look-dialog-title">{look.name}</h2>
          {look.description && <p className="desc">{look.description}</p>}
        </div>
        <div className="look-remove">
          <button type="button" className="link-button" disabled={busy} onClick={() => void remove()}>
            {busy ? 'Removing…' : 'Remove'}
          </button>
          {error && (
            <p className="save-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </header>
      <div className="outfit-body">
        <figure className="image-frame">
          {look.image ? (
            <img src={`/api/saved/image?id=${look.id}`} alt={`AI-generated photo of the outfit: ${look.items.map((i) => i.label).join(', ')}`} decoding="async" />
          ) : (
            <div className="image-placeholder">
              <span>No picture saved</span>
              <span className="muted">It was saved before its picture loaded.</span>
            </div>
          )}
        </figure>
        <OutfitPieces items={look.items} rules={look.notes} outfitId={look.outfitId} pieces={pieces} />
      </div>
    </article>
  );
}

/** Saved pieces by type. A piece unsaved here keeps its row (with an empty ♡ to put it back) until
 * the page reloads, so a mis-click is one click to undo. */
function PiecesTab({ pieces, looks, onOpenLook }: { pieces: SavedPieces; looks: SavedLook[] | null; onOpenLook: (lookId: string) => void }) {
  // Rows shown this visit: the saved ones plus any unsaved here since the page loaded
  const [shown, setShown] = useState<SavedPieceEntry[]>([]);
  const entries = pieces.entries;
  const keys = new Set(shown.map((e) => e.key));
  const rows = [...shown, ...(entries ?? []).filter((e) => !keys.has(e.key))];

  if (entries === undefined) return <p className="rate-status">Loading…</p>;
  if (entries === null)
    return (
      <div className="empty-state">
        <h2>Couldn't load your saved pieces</h2>
        <p>Check your connection and reload the page.</p>
      </div>
    );
  if (!rows.length)
    return (
      <div className="empty-state">
        <h2>No saved pieces yet</h2>
        <p>Press the ♡ beside any piece of an outfit to keep it here, with its shopping link.</p>
        <p>
          <a href="/create">Generate an outfit</a>
        </p>
      </div>
    );

  // The earliest outfit it came from that's also saved, in any model size
  const savedLookFor = (entry: SavedPieceEntry) => {
    for (const outfitId of entry.from) {
      const look = looks?.find((l) => l.outfitId === outfitId);
      if (look) return look;
    }
    return undefined;
  };

  const savedKeys = new Set(entries.map((e) => e.key));
  const groups = SLOT_ORDER.map((slot) => ({
    slot,
    rows: rows.filter((e) => e.piece.slot === slot).sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
  })).filter((g) => g.rows.length);

  return (
    <div className="pieces saved-pieces">
      {groups.map((g) => (
        <section key={g.slot}>
          <h3>{g.slot}</h3>
          <ul>
            {g.rows.map((entry) => {
              const look = savedLookFor(entry);
              const saved = savedKeys.has(entry.key);
              return (
                <PieceRow
                  key={entry.key}
                  piece={entry.piece}
                  slot={false}
                  note={
                    look && (
                      <a
                        className="piece-from"
                        href={`/saved?tab=outfits#${look.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenLook(look.id);
                        }}
                      >
                        from: {look.name}
                      </a>
                    )
                  }
                  heart={
                    <PieceHeart
                      piece={entry.piece}
                      saved={saved}
                      // Put back as it was: same outfits, same place in the list
                      onSave={() => pieces.save(entry.piece, entry.from, entry.savedAt)}
                      onRemove={async () => {
                        await pieces.remove(entry.key);
                        setShown((s) => (s.some((e) => e.key === entry.key) ? s : [...s, entry]));
                      }}
                    />
                  }
                />
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
