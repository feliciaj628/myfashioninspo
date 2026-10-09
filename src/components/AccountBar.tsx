import type { Me } from '../account.js';
import type { DialogPurpose } from './AccountDialog';

/** Header strip: images left today, bought images, and sign in / buy / sign out. Shows only what
 * the site has set up (nothing at all when accounts are off and limits can't be read). */
export function AccountBar({ me, onOpen, onSignOut }: { me: Me | null; onOpen: (purpose: DialogPurpose) => void; onSignOut: () => void }) {
  if (!me) return null;
  const a = me.allowance;
  return (
    <div className="account-bar">
      {a && (
        <p className="allowance" aria-live="polite">
          {a.unlimited ? (
            <>
              <strong>Unlimited</strong> images
            </>
          ) : (
            <>
              <strong>{a.freeLeft}</strong> of {a.freePerDay} free images left today
              {a.credits > 0 && (
                <>
                  {' · '}
                  <strong>{a.credits}</strong> bought
                </>
              )}
            </>
          )}
        </p>
      )}
      {me.accounts && (
        <div className="account-actions">
          {me.payments && (
            <button type="button" className="secondary small" onClick={() => onOpen('buy')}>
              Buy images
            </button>
          )}
          {me.user ? (
            <>
              <span className="account-email" title={me.user.email}>
                {me.user.email}
              </span>
              <button type="button" className="link-button" onClick={onSignOut}>
                Sign out
              </button>
            </>
          ) : (
            <button type="button" className="link-button" onClick={() => onOpen('sign-in')}>
              Sign in
            </button>
          )}
        </div>
      )}
    </div>
  );
}
