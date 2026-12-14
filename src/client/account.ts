// Browser side of accounts and image packs: the /api/me, /api/auth/*, /api/account/*, /api/profile,
// /api/presets*, /api/saved* and /api/checkout* routes. The session lives in an HttpOnly cookie the browser sends by itself;
// nothing here stores it.

import type { HomePhoto } from '../shared/homePhotos.js';
import type { Preset } from './presets.js';
import type { LookToSave, SavedLook, SavedPiece, SavedPieceEntry } from './saved.js';
import type { Profile } from '../shared/types.js';

export interface Allowance {
  freeLeft: number;
  freePerDay: number;
  credits: number;
  /** the account has no image limits (the site owner's testing account) */
  unlimited: boolean;
}

/** The signed-in account; `name` and `birthday` (YYYY-MM-DD) are '' until the user fills them in.
 * `birthdayGift`: images this very /api/me call added for the birthday (0 almost always). */
export interface AccountUser {
  email: string;
  name: string;
  birthday: string;
  birthdayGift: number;
}

export interface Me {
  user: AccountUser | null;
  /** null when the site can't check limits right now */
  allowance: Allowance | null;
  /** Whether the site takes sign-ins / sells packs; hidden from the page when it doesn't */
  accounts: boolean;
  payments: boolean;
  /** On RATER_EMAILS: may use the private /rate page */
  rater: boolean;
  /** On HOME_PHOTO_EMAILS: may pick the home page's photos */
  homePhotos: boolean;
  /** On ADMIN_EMAILS: style presets in the profile panel */
  admin: boolean;
}

const OFFLINE = "Couldn't reach the site. Check your connection and try again.";

/** /api/saved couldn't find the picture in Cloudflare's cache and wants the browser's copy */
class NeedsPicture extends Error {}

/** POSTs JSON; resolves to the parsed body, or throws an Error whose message is ready to show. */
async function post<T>(path: string, body: unknown = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error(OFFLINE);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; needsPicture?: boolean };
  if (data.needsPicture) throw new NeedsPicture(data.error);
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.');
  return data;
}

export async function fetchMe(): Promise<Me | null> {
  try {
    const res = await fetch('/api/me', { cache: 'no-store' });
    return res.ok ? ((await res.json()) as Me) : null;
  } catch {
    return null;
  }
}

export const sendCode = (email: string) => post<{ ok: true }>('/api/auth/send-code', { email });
export const verifyCode = (email: string, code: string) => post<{ user: { email: string } }>('/api/auth/verify', { email, code });
export const signOut = () => post<{ ok: true }>('/api/auth/sign-out');

export const saveAccountDetails = (details: { name: string; birthday: string }) => post<{ name: string; birthday: string }>('/api/account/details', details);

/** The account's saved style profile: null when it has none yet, undefined when it couldn't be
 * loaded (so the caller doesn't overwrite it). Unchecked; run it through migrateProfile. */
export async function fetchProfile(): Promise<unknown> {
  try {
    const res = await fetch('/api/profile', { cache: 'no-store' });
    if (!res.ok) return undefined;
    const body: unknown = await res.json();
    return body && typeof body === 'object' && 'profile' in body ? body.profile : undefined;
  } catch {
    return undefined;
  }
}

export const saveAccountProfile = (profile: Profile) => post<{ ok: true }>('/api/profile', { profile });

/** The admin's style presets, by name; throws an Error ready to show. */
export async function fetchPresets(): Promise<Preset[]> {
  let res: Response;
  try {
    res = await fetch('/api/presets', { cache: 'no-store' });
  } catch {
    throw new Error(OFFLINE);
  }
  const data = (await res.json().catch(() => ({}))) as { presets?: Preset[]; error?: string };
  if (!res.ok || !data.presets) throw new Error(data.error ?? "Couldn't load your presets. Please try again.");
  return data.presets;
}

export const savePreset = async (name: string, profile: Profile) => (await post<{ preset: Preset }>('/api/presets', { name, profile })).preset;

export const deletePreset = (name: string) => post<{ ok: true }>('/api/presets/delete', { name });

/** The account's saved outfits, newest first; throws an Error ready to show. */
export async function fetchSaved(): Promise<SavedLook[]> {
  let res: Response;
  try {
    res = await fetch('/api/saved', { cache: 'no-store' });
  } catch {
    throw new Error(OFFLINE);
  }
  const data = (await res.json().catch(() => ({}))) as { looks?: SavedLook[]; error?: string };
  if (!res.ok || !data.looks) throw new Error(data.error ?? "Couldn't load your saved outfits. Please try again.");
  return data.looks;
}

/** Base64 of an image the page has loaded, read from the browser's cache (no new render). */
async function cachedPicture(src: string): Promise<string | undefined> {
  try {
    const res = await fetch(src, { cache: 'only-if-cached', mode: 'same-origin' });
    if (!res.ok) return undefined;
    return toBase64(new Uint8Array(await res.arrayBuffer()));
  } catch {
    return undefined;
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Saves a look; `src` is the picture the card showed, if it loaded. The server copies it from
 * Cloudflare's cache; only if it's gone from there is the browser's copy sent. */
export async function saveLook(look: LookToSave, src?: string): Promise<SavedLook> {
  try {
    return (await post<{ look: SavedLook }>('/api/saved', { look, src })).look;
  } catch (e) {
    if (!(e instanceof NeedsPicture) || !src) throw e;
    const image = await cachedPicture(src);
    if (!image) throw new Error("The picture couldn't be saved. Reload it and try again.");
    return (await post<{ look: SavedLook }>('/api/saved', { look, src, image })).look;
  }
}

export const deleteSavedLook = (id: string) => post<{ ok: true }>('/api/saved/delete', { id });

/** The home page's filled spots (the rest show their built-in photos); empty when they can't be
 * loaded. The list is cached for a minute; `fresh` skips that (for redrawing the share banner). */
export async function fetchHomePhotos(fresh = false): Promise<HomePhoto[]> {
  try {
    const res = await fetch('/api/home-photos', fresh ? { cache: 'no-cache' } : undefined);
    const data = (await res.json()) as { photos?: HomePhoto[] };
    return res.ok && data.photos ? data.photos : [];
  } catch {
    return [];
  }
}

/** Puts the card's picture (`src`) in a home page spot. `share` is the new share banner (a JPEG),
 * when the spot is on it. Like saveLook, the browser's copy goes only if the server asks for it. */
export async function saveHomePhoto(photo: Omit<HomePhoto, 'src'>, src: string, share?: Blob): Promise<HomePhoto> {
  const body = { ...photo, src, share: share ? toBase64(new Uint8Array(await share.arrayBuffer())) : undefined };
  try {
    return (await post<{ photo: HomePhoto }>('/api/home-photos', body)).photo;
  } catch (e) {
    if (!(e instanceof NeedsPicture)) throw e;
    const image = await cachedPicture(src);
    if (!image) throw new Error("The picture couldn't be saved. Reload it and try again.");
    return (await post<{ photo: HomePhoto }>('/api/home-photos', { ...body, image })).photo;
  }
}

/** The account's saved pieces; null when they couldn't be loaded. */
export async function fetchSavedPieces(): Promise<SavedPieceEntry[] | null> {
  try {
    const res = await fetch('/api/saved/pieces', { cache: 'no-store' });
    const data = (await res.json()) as { pieces?: SavedPieceEntry[] };
    return res.ok && data.pieces ? data.pieces : null;
  } catch {
    return null;
  }
}

/** Saves a piece from the outfits in `from`; `savedAt` restores one unsaved by mistake. */
export const savePiece = async (piece: SavedPiece, from: string[], savedAt?: string) => (await post<{ entry: SavedPieceEntry }>('/api/saved/pieces', { piece, from, savedAt })).entry;

export const deleteSavedPiece = (key: string) => post<{ ok: true }>('/api/saved/pieces/delete', { key });

/** Sends the browser to Stripe's payment page for a pack. */
export async function startCheckout(packId: string): Promise<void> {
  const { url } = await post<{ url: string }>('/api/checkout', { packId });
  location.assign(url);
}

/** After Stripe sends the buyer back: adds the pack now if the payment went through. `pending`
 * means Stripe hasn't confirmed yet; the credits arrive shortly either way. */
export const confirmCheckout = (sessionId: string) => post<{ images: number } | { pending: true }>('/api/checkout/confirm', { sessionId });
