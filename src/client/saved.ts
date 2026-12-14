// Saved outfits ("Save" on a card, listed on /saved): what the card showed, kept on the signed-in
// account so the look can be revisited without generating anything. Its picture is copied into
// storage when it's saved, so the saved page never uses an image (see worker/routes/saved.ts).
// Saved pieces (the ♡ beside a piece) are a shopping list: text only, no picture.

import type { ItemSpec, ModelSize, Outfit } from '../shared/types.js';

/** One piece as the saved page lists it, with its shopping search. */
export type SavedPiece = Pick<ItemSpec, 'slot' | 'label' | 'query' | 'color' | 'ownColor' | 'fabric' | 'cut'>;

/** What the browser sends to save a look. */
export interface LookToSave {
  outfitId: string;
  /** the picture's model size: the same look in another size is a different picture */
  modelSize: ModelSize;
  name: string;
  description: string;
  occasion: string;
  /** styling rules used */
  notes: string[];
  items: SavedPiece[];
}

export interface SavedLook extends LookToSave {
  /** one per look and model size: saving the same one again replaces it */
  id: string;
  savedAt: string;
  /** false when it was saved before its picture loaded (or with none left to load); the pieces
   * still show */
  image: boolean;
}

/** Most looks one account can keep, and most pieces */
export const MAX_SAVED = 200;

/** A saved piece remembers at most this many outfits it was saved from (the earliest ones) */
export const MAX_PIECE_SOURCES = 10;

export interface SavedPieceEntry {
  /** what's on screen (see pieceKey): the same piece saved from another outfit is the same entry */
  key: string;
  piece: SavedPiece;
  savedAt: string;
  /** ids of the outfits it was saved from, earliest first; the saved page links the earliest one
   * that's also a saved look */
  from: string[];
}

/** The account's saved pieces as the page holds them, and the calls that change them. */
export interface SavedPieces {
  /** undefined while loading; null when they couldn't be loaded */
  entries: SavedPieceEntry[] | null | undefined;
  /** `savedAt` restores a piece unsaved by mistake to its old place */
  save(piece: SavedPiece, from: string[], savedAt?: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** "navy soft viscose wide boat neckline blouse with bell sleeves" */
export function describePiece(piece: SavedPiece): string {
  return [piece.fabric, ...piece.cut.filter((c) => !c.startsWith('with ')), piece.label, ...piece.cut.filter((c) => c.startsWith('with '))]
    .filter(Boolean)
    .join(' ');
}

/** A piece's identity: its type and what the list shows (the color only where it's shown). Two
 * pieces that read the same are one saved piece, even if their hidden color differs. */
export const pieceKey = (piece: SavedPiece) => [piece.slot, piece.ownColor ? '' : piece.color.name, describePiece(piece)].join('\n');

/** The card's look, as it's saved. */
export function lookToSave(outfit: Outfit, modelSize: ModelSize): LookToSave {
  return {
    outfitId: outfit.id,
    modelSize,
    name: outfit.name,
    description: outfit.description,
    occasion: outfit.occasion,
    notes: outfit.notes,
    items: outfit.items.map(({ slot, label, query, color, ownColor, fabric, cut }) => ({ slot, label, query, color: { name: color.name, hex: color.hex }, ownColor, fabric, cut })),
  };
}
