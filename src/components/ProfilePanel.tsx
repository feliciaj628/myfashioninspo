import { useState } from 'react';
import type { Profile } from '../types';
import { BODY_MATRIX_ENABLED, BODY_MATRIX_TYPES, ESSENCES, KIBBE, SEASONS, STYLES } from '../styleData';

function CollapsibleSection({
  title,
  status,
  isOpen,
  onToggle,
  children,
}: {
  title: string;
  /** short summary shown in the header, e.g. "Soft Autumn" or "Not used" */
  status: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className={`collapsible-section ${isOpen ? 'open' : ''}`}>
      <button type="button" className="section-toggle" aria-expanded={isOpen} onClick={onToggle}>
        <span className="section-title">
          <span className="chevron" aria-hidden="true" />
          {title}
        </span>
        <span className={`section-status ${status === NOT_USED ? 'off' : ''}`}>{status}</span>
      </button>
      {isOpen && <div className="section-content">{children}</div>}
    </section>
  );
}

const NOT_USED = 'Not used';

function Chip({ active, onClick, children, skip }: { active: boolean; onClick: () => void; children: React.ReactNode; skip?: boolean }) {
  return (
    <button type="button" className={`chip ${skip ? 'skip' : ''} ${active ? 'active' : ''}`} aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  );
}

/** "Skip" chip: active when the section has nothing selected, clears it when clicked. */
function SkipChip({ active, onClick }: { active: boolean; onClick: () => void }) {
  return (
    <Chip skip active={active} onClick={onClick}>
      Skip
    </Chip>
  );
}

/** Tag input: type a word or phrase and press Enter to add it as a tag, shown below the box;
 * × removes a tag. Duplicates (any case) are ignored. */
function TagInput({
  id,
  label,
  placeholder,
  values,
  tone,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  values: string[];
  tone: 'like' | 'dislike';
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const tag = draft.trim().replace(/\s+/g, ' ');
    if (tag && !values.some((v) => v.toLowerCase() === tag.toLowerCase())) onChange([...values, tag]);
    setDraft('');
  };
  const remove = (tag: string) => onChange(values.filter((v) => v !== tag));
  return (
    <div className={`tag-input ${tone}`}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        enterKeyHint="done"
        placeholder={values.length ? 'Add another…' : placeholder}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add();
          }
        }}
        onBlur={add}
      />
      {values.length > 0 && (
        <ul className="tag-list" aria-label={label}>
          {values.map((v) => (
            <li key={v} className="tag">
              {v}
              <button type="button" className="tag-remove" aria-label={`Remove ${v}`} onClick={() => remove(v)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Header summary for a multi-select section. */
function summary(labels: string[]): string {
  if (!labels.length) return NOT_USED;
  return labels.length > 2 ? `${labels.slice(0, 2).join(', ')} +${labels.length - 2}` : labels.join(', ');
}

const labelsFor = (list: { id: string; label: string }[], ids: string[]) =>
  ids.map((id) => list.find((o) => o.id === id)?.label).filter((l): l is string => !!l);

const toggle = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

const MATRIX_AXES = [
  ['Width', ['narrow', 'medium', 'wide']],
  ['Length', ['short', 'medium', 'long']],
  ['Shape', ['straight', 'medium', 'round']],
] as const;

const BODY_SIZES = [
  ['thin', 'Thin'],
  ['midsize', 'Midsize'],
  ['plus', 'Plus size'],
] as const;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type SectionKey = 'colorSeason' | 'kibbe' | 'essences' | 'bodyMatrix' | 'bodySize' | 'styles' | 'preferences';

export function ProfilePanel({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  // Collapsed by default: each header already shows its current value
  const [open, setOpen] = useState<Partial<Record<SectionKey, boolean>>>({});
  const section = (key: SectionKey) => ({ isOpen: !!open[key], onToggle: () => setOpen((o) => ({ ...o, [key]: !o[key] })) });

  const matrix = BODY_MATRIX_TYPES.find((b) => b.id === profile.bodyMatrix);
  const setAxis = (idx: number, value: string) => {
    const parts = (profile.bodyMatrix || 'medium-medium-medium').split('-');
    parts[idx] = value;
    onChange({ ...profile, bodyMatrix: parts.join('-') });
  };

  return (
    <aside className="profile-panel" aria-label="Your style profile">
      <div className="panel-head">
        <h2>Your style profile</h2>
        <p>Everything here is optional and saved on this device.</p>
      </div>

      <CollapsibleSection title="Color season" status={summary(labelsFor(SEASONS, profile.seasons))} {...section('colorSeason')}>
        <p className="hint">Colors that flatter your skin, hair and eyes. Skipped: classic neutrals with a muted accent.</p>
        <div className="chip-group">
          <SkipChip active={!profile.seasons.length} onClick={() => onChange({ ...profile, seasons: [] })} />
          {SEASONS.map((s) => (
            <Chip
              key={s.id}
              active={profile.seasons.includes(s.id)}
              onClick={() => onChange({ ...profile, seasons: profile.seasons.includes(s.id) ? [] : [s.id] })}
            >
              {s.label}
            </Chip>
          ))}
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Kibbe type" status={summary(labelsFor(KIBBE, profile.kibbe))} {...section('kibbe')}>
        <p className="hint">Guides silhouette, fabric weight and detail. You can pick more than one.</p>
        <div className="chip-group">
          <SkipChip active={!profile.kibbe.length} onClick={() => onChange({ ...profile, kibbe: [] })} />
          {KIBBE.map((k) => (
            <Chip key={k.id} active={profile.kibbe.includes(k.id)} onClick={() => onChange({ ...profile, kibbe: toggle(profile.kibbe, k.id) })}>
              {k.label}
            </Chip>
          ))}
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Style essence" status={summary(labelsFor(ESSENCES, profile.essences))} {...section('essences')}>
        <p className="hint">Kitchener essence: the overall mood of your look. You can pick more than one.</p>
        <div className="chip-group">
          <SkipChip active={!profile.essences.length} onClick={() => onChange({ ...profile, essences: [] })} />
          {ESSENCES.map((e) => (
            <Chip
              key={e.id}
              active={profile.essences.includes(e.id)}
              onClick={() => onChange({ ...profile, essences: toggle(profile.essences, e.id) })}
            >
              {e.label}
            </Chip>
          ))}
        </div>
      </CollapsibleSection>

      {BODY_MATRIX_ENABLED && (
      <CollapsibleSection title="Body Matrix" status={matrix?.label ?? NOT_USED} {...section('bodyMatrix')}>
        <p className="hint">Ellie-Jean's frame width, length and shape. Sets necklines, hems and proportions.</p>
        <div className="chip-group">
          <SkipChip active={!profile.bodyMatrix} onClick={() => onChange({ ...profile, bodyMatrix: '' })} />
        </div>
        {MATRIX_AXES.map(([axis, values], idx) => (
          <div className="matrix-axis" key={axis}>
            <span className="axis-label">{axis}</span>
            <div className="chip-group">
              {values.map((v) => (
                <Chip key={v} active={profile.bodyMatrix.split('-')[idx] === v} onClick={() => setAxis(idx, v)}>
                  {capitalize(v)}
                </Chip>
              ))}
            </div>
          </div>
        ))}
        {matrix && <p className="matrix-note">{matrix.note}</p>}
      </CollapsibleSection>
      )}

      <CollapsibleSection
        title="Body size"
        status={BODY_SIZES.find(([id]) => id === profile.bodySize)?.[1] ?? 'Midsize'}
        {...section('bodySize')}
      >
        <p className="hint">The body size of the model in generated images.</p>
        <div className="chip-group">
          {BODY_SIZES.map(([id, label]) => (
            <Chip key={id} active={profile.bodySize === id} onClick={() => onChange({ ...profile, bodySize: id })}>
              {label}
            </Chip>
          ))}
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Style" status={summary(labelsFor(STYLES, profile.styles))} {...section('styles')}>
        <p className="hint">
          Pick the aesthetics you like. With more than one, each new look focuses on the next one in turn. Skipped: a mix
          of everything.
        </p>
        <div className="aesthetic-grid">
          {STYLES.map((s) => {
            const active = profile.styles.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                className={`aesthetic ${active ? 'active' : ''}`}
                aria-pressed={active}
                onClick={() => onChange({ ...profile, styles: toggle(profile.styles, s.id) })}
              >
                <span className="aesthetic-name">{s.label}</span>
                <span className="aesthetic-blurb">{s.blurb}</span>
              </button>
            );
          })}
        </div>
        {profile.styles.length > 0 && (
          <button type="button" className="link-button" onClick={() => onChange({ ...profile, styles: [] })}>
            Clear style picks
          </button>
        )}
      </CollapsibleSection>

      <CollapsibleSection
        title="Likes & dislikes"
        status={profile.likes.length || profile.dislikes.length ? `${profile.likes.length} liked · ${profile.dislikes.length} excluded` : NOT_USED}
        {...section('preferences')}
      >
        <p className="hint">Press Enter to add.</p>
        <TagInput
          id="likes"
          tone="like"
          label="Pieces you love"
          placeholder="e.g. silk blouse"
          values={profile.likes}
          onChange={(likes) => onChange({ ...profile, likes })}
        />
        <TagInput
          id="dislikes"
          tone="dislike"
          label="Never show"
          placeholder="e.g. neon"
          values={profile.dislikes}
          onChange={(dislikes) => onChange({ ...profile, dislikes })}
        />
      </CollapsibleSection>
    </aside>
  );
}
