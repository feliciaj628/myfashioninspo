import { useEffect, useState } from 'react';
import { deletePreset, fetchPresets, savePreset } from '../client/account.js';
import { PRESET_NAME_MAX, type Preset } from '../client/presets.js';
import { migrateProfile } from '../lib/storage.js';
import type { Profile } from '../shared/types.js';
import { CollapsibleSection, NOT_USED } from './CollapsibleSection.js';

/** Style presets, for admins (ADMIN_EMAILS): save the current style profile under a name, and load
 * one back in a click to switch between test setups. The preset matching the current settings is
 * marked, and named in the collapsed header. Presets are stored with the account
 * (worker/routes/presets.ts); they load as soon as the panel shows, so the header is right while
 * collapsed. */
export function StylePresets({ profile, onLoad, isOpen, onToggle }: { profile: Profile; onLoad: (p: Profile) => void; isOpen: boolean; onToggle: () => void }) {
  const [presets, setPresets] = useState<Preset[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPresets().then(setPresets, (e: Error) => setError(e.message));
  }, []);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  // Migrated like any loaded profile, so a preset saved before a migration still matches
  const current = JSON.stringify(profile);
  const matches = (p: Preset) => JSON.stringify(migrateProfile(p.profile)) === current;

  const save = () => {
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (!trimmed) return;
    if (presets?.some((p) => p.name === trimmed) && !confirm(`Replace the preset "${trimmed}" with the current settings?`)) return;
    void run(async () => {
      const saved = await savePreset(trimmed, profile);
      setPresets((ps) => [...(ps ?? []).filter((p) => p.name !== saved.name), saved].sort((a, b) => a.name.localeCompare(b.name)));
      setName('');
    });
  };

  const remove = (preset: Preset) => {
    if (!confirm(`Delete the preset "${preset.name}"?`)) return;
    void run(async () => {
      await deletePreset(preset.name);
      setPresets((ps) => (ps ?? []).filter((p) => p.name !== preset.name));
    });
  };

  const status = presets?.find(matches)?.name ?? (presets?.length ? `${presets.length} saved` : NOT_USED);

  return (
    <CollapsibleSection
      title={
        <>
          Presets <span className="admin-badge">Admin</span>
        </>
      }
      status={status}
      isOpen={isOpen}
      onToggle={onToggle}
    >
      {presets === null && !error && <p className="hint">Loading presets…</p>}
      {presets?.length === 0 && <p className="hint">Save the settings below under a name, then come back to them in one click.</p>}
      {!!presets?.length && (
        <ul className="preset-list">
          {presets.map((p) => {
            const active = matches(p);
            return (
              <li key={p.name} className={`preset ${active ? 'active' : ''}`}>
                <button
                  type="button"
                  className="preset-load"
                  aria-pressed={active}
                  title={active ? 'These are the current settings' : 'Load these settings'}
                  disabled={busy}
                  onClick={() => onLoad(migrateProfile(p.profile))}
                >
                  {p.name}
                </button>
                <button type="button" className="preset-delete" aria-label={`Delete preset ${p.name}`} disabled={busy} onClick={() => remove(p)}>
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="preset-save"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          type="text"
          aria-label="Preset name"
          placeholder="Name these settings…"
          maxLength={PRESET_NAME_MAX}
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
        />
        <button type="submit" className="secondary" disabled={busy || !name.trim()}>
          Save
        </button>
      </form>
      {error && (
        <p className="report-error" role="alert">
          {error}
        </p>
      )}
    </CollapsibleSection>
  );
}
