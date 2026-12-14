import { useCallback, useEffect, useMemo, useState } from 'react';
import { deleteSavedPiece, fetchSavedPieces, savePiece } from '../client/account.js';
import { pieceKey, type SavedPiece, type SavedPieceEntry, type SavedPieces } from '../client/saved.js';

/** The signed-in account's saved pieces, loaded once per page view so every ♡ shows whether its
 * piece is saved. Signed out (`email` null) there's nothing to load and the hearts are hidden. */
export function useSavedPieces(email: string | null): SavedPieces {
  // Keyed by account, so another account's pieces never show while the new ones load
  const [loaded, setLoaded] = useState<{ email: string; entries: SavedPieceEntry[] | null } | null>(null);

  useEffect(() => {
    if (!email) return;
    let live = true;
    void fetchSavedPieces().then((entries) => live && setLoaded({ email, entries }));
    return () => {
      live = false;
    };
  }, [email]);

  const entries = email && loaded?.email === email ? loaded.entries : undefined;

  const save = useCallback(
    async (piece: SavedPiece, from: string[], savedAt?: string) => {
      const entry = await savePiece(piece, from, savedAt);
      setLoaded((l) => (l?.entries ? { ...l, entries: [...l.entries.filter((e) => e.key !== entry.key), entry] } : l));
    },
    [],
  );

  const remove = useCallback(async (key: string) => {
    await deleteSavedPiece(key);
    setLoaded((l) => (l?.entries ? { ...l, entries: l.entries.filter((e) => e.key !== key) } : l));
  }, []);

  return useMemo(() => ({ entries, save, remove }), [entries, save, remove]);
}

/** The saved entry for this piece, if it's saved. */
export const savedEntryFor = (pieces: SavedPieces, piece: SavedPiece) => {
  const key = pieceKey(piece);
  return pieces.entries?.find((e) => e.key === key);
};
