import { useState } from 'react';
import { MODEL_SIZES, type Profile } from './types';
import { EMPTY_HISTORY, generateOutfits, remember, type GeneratedOutfits, type History } from './engine';
import { OCCASIONS } from './styleData';
import { loadProfile, saveProfile } from './storage';
import { ProfilePanel } from './components/ProfilePanel';
import { OutfitCard } from './components/OutfitCard';

export default function App() {
  const [profile, setProfile] = useState<Profile>(loadProfile);
  const [outfits, setOutfits] = useState<GeneratedOutfits | null>(null);
  // Looks shown this session, so the next Generate picks something different
  const [history, setHistory] = useState<History>(EMPTY_HISTORY);

  const handleGenerate = () => {
    const seed = Math.floor(Math.random() * 2 ** 31);
    const result = generateOutfits(profile, seed, 1, history);
    setOutfits(result);
    setHistory(result.outfits.reduce(remember, history));
  };

  const handleProfileChange = (newProfile: Profile) => {
    setProfile(newProfile);
    saveProfile(newProfile);
  };

  return (
    <div className="app">
      <header className="top">
        <h1>My Fashion Inspo</h1>
        <p className="tagline">Outfit ideas shaped by your color season, Kibbe type and Kitchener essence.</p>
      </header>

      <div className="layout">
        <ProfilePanel profile={profile} onChange={handleProfileChange} />

        <main>
          <div className="toolbar">
            <div className="toolbar-pickers">
              <div className="occasion-picker" role="radiogroup" aria-label="Occasion">
                {OCCASIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={profile.occasion === o.id}
                    className={`chip ${profile.occasion === o.id ? 'active' : ''}`}
                    onClick={() => handleProfileChange({ ...profile, occasion: o.id })}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {/* Only changes the photo, so it sits with the generate controls, not the style profile */}
              <div className="model-picker" role="radiogroup" aria-labelledby="model-size-label">
                <span id="model-size-label" className="picker-label">
                  Model size
                </span>
                <div className="segmented">
                  {MODEL_SIZES.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={profile.modelSize === id}
                      className={profile.modelSize === id ? 'active' : ''}
                      onClick={() => handleProfileChange({ ...profile, modelSize: id })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <button type="button" className="primary" onClick={handleGenerate}>
              {outfits ? 'Generate another' : 'Generate outfit'}
            </button>
          </div>

          {!outfits && (
            <div className="empty-state">
              <h2>Ready when you are</h2>
              <p>
                Pick an occasion and generate a look. Your profile on the left is optional, but each part you fill
                in makes the outfit more personal.
              </p>
              <p className="muted">Images are AI-generated and can take up to a minute.</p>
            </div>
          )}

          {outfits?.outfits.map((o) => (
            <OutfitCard key={o.id} outfit={o} modelSize={profile.modelSize} />
          ))}
        </main>
      </div>
    </div>
  );
}
