import { useState, type ReactNode } from 'react';
import { describePiece, type SavedPiece, type SavedPieces } from '../client/saved.js';
import { savedEntryFor } from '../lib/useSavedPieces.js';

/** The ♡ beside a piece: filled when that piece is saved (from any outfit); a click saves or
 * unsaves it. `onSave` / `onRemove` do the work; errors show beside the heart. */
export function PieceHeart({ piece, saved, onSave, onRemove }: { piece: SavedPiece; saved: boolean; onSave: () => Promise<void>; onRemove: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = `${piece.ownColor ? '' : `${piece.color.name} `}${describePiece(piece)}`;

  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      await (saved ? onRemove() : onSave());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className={`piece-heart ${saved ? 'saved' : ''}`} aria-pressed={saved} aria-label={saved ? `Unsave ${name}` : `Save ${name}`} title={saved ? 'Saved · click to unsave' : 'Save this piece'} disabled={busy} onClick={() => void toggle()}>
        <span aria-hidden="true">{saved ? '♥' : '♡'}</span>
      </button>
      {error && (
        <span className="piece-error" role="alert">
          {error}
        </span>
      )}
    </>
  );
}

/** One piece row: type, color dot and its name linked to a shopping search, plus an optional
 * heart and a line under the name. `slot={false}` leaves out the type (a list grouped by type). */
export function PieceRow({ piece, heart, note, slot = true }: { piece: SavedPiece; heart?: ReactNode; note?: ReactNode; slot?: boolean }) {
  return (
    <li>
      {slot && <span className="piece-slot">{piece.slot}</span>}
      <span className="piece-name">
        <span className="dot" style={{ background: piece.color.hex }} aria-hidden="true" />
        <span className="piece-text">
          {/* Google Shopping for this exact piece. Lens can't be linked to: Google stopped
              loading images passed to it by URL, so it opened to an empty page. */}
          <a className="piece-shop" href={`https://www.google.com/search?udm=28&q=${encodeURIComponent(piece.query)}`} target="_blank" rel="noreferrer" title="Shop similar on Google">
            {!piece.ownColor && <span className="piece-color">{piece.color.name} </span>}
            {describePiece(piece)}
          </a>
          {note}
        </span>
        {heart}
      </span>
    </li>
  );
}

/** The piece list and the styling rules, as an outfit card and a saved outfit show them. With
 * `pieces` (signed in), each piece gets a ♡ that saves it to the shopping list, from `outfitId`. */
export function OutfitPieces({ items, rules, outfitId, pieces }: { items: SavedPiece[]; rules: string[]; outfitId: string; pieces?: SavedPieces }) {
  // Hearts show once the saved list has loaded, so a saved piece never flashes as unsaved
  const hearts = pieces && pieces.entries;
  return (
    <div className="pieces">
      <h3>The pieces</h3>
      <ul>
        {items.map((item) => {
          const entry = hearts ? savedEntryFor(pieces, item) : undefined;
          return (
            <PieceRow
              key={item.slot + item.label}
              piece={item}
              heart={hearts && <PieceHeart piece={item} saved={!!entry} onSave={() => pieces.save(item, [outfitId])} onRemove={() => pieces.remove(entry!.key)} />}
            />
          );
        })}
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
  );
}
