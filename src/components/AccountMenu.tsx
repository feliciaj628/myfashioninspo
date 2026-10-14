import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { Me } from '../account.js';
import type { DialogPurpose } from './AccountDialog';

/** Top-right profile button that opens a menu: who's signed in, images left today, and
 * buy / rate / sign in / sign out. Shows only what the site has set up (nothing at all when
 * accounts are off and limits can't be read). */
export function AccountMenu({ me, onOpen, onSignOut }: { me: Me | null; onOpen: (purpose: DialogPurpose) => void; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const items = () => [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];

  // Opening moves focus to the first item; a click outside closes the menu
  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  if (!me) return null;
  const a = me.allowance;
  const user = me.user;
  const onRatePage = location.pathname.startsWith('/rate');
  if (!a && !me.accounts) return null;

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  };
  const choose = (action: () => void) => () => {
    close(false);
    action();
  };

  // Arrow keys move between items, Home/End jump, Escape closes and returns focus, Tab leaves
  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => {
      e.preventDefault();
      list[(i + list.length) % list.length]?.focus();
    };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    } else if (e.key === 'Tab') close(false);
  };

  const onButtonKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' && !open) {
      e.preventDefault();
      setOpen(true);
    }
  };

  const initial = user?.email.trim().charAt(0).toUpperCase();

  return (
    <div className="account-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`account-trigger ${open ? 'open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={user ? `Account menu for ${user.email}` : 'Account menu'}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onButtonKey}
      >
        <span className="avatar" aria-hidden="true">
          {initial ?? (
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="12" cy="8.5" r="3.8" />
              <path d="M4.8 20c1.1-3.6 3.9-5.5 7.2-5.5s6.1 1.9 7.2 5.5" />
            </svg>
          )}
        </span>
        <svg className="account-caret" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div id={menuId} ref={menuRef} className="account-dropdown" role="menu" aria-label="Account" onKeyDown={onMenuKey}>
          <div className="account-summary">
            {me.accounts && (
              <p className="account-who" title={user?.email}>
                {user ? user.email : 'Not signed in'}
              </p>
            )}
            {a && (
              <p className="allowance">
                {a.unlimited ? (
                  <>
                    <strong>Unlimited</strong> images
                  </>
                ) : a.freePerDay === 0 ? (
                  // The site gives no free images: only bought ones count
                  <>
                    <strong>{a.credits}</strong> images left
                  </>
                ) : (
                  <>
                    <strong>{a.freeLeft}</strong> of {a.freePerDay} free images left today
                    {a.credits > 0 && (
                      <>
                        <br />
                        <strong>{a.credits}</strong> extra images
                      </>
                    )}
                  </>
                )}
              </p>
            )}
          </div>

          {me.accounts && (
            <div className="account-items">
              {me.payments && (
                <button type="button" role="menuitem" tabIndex={-1} onClick={choose(() => onOpen('buy'))}>
                  Buy images
                </button>
              )}
              {/* Raters get a link to the private rating page, and back */}
              {user && me.rater && (
                <a role="menuitem" tabIndex={-1} href={onRatePage ? '/' : '/rate'} onClick={() => close(false)}>
                  {onRatePage ? 'Back to outfits' : 'Rate outfits'}
                </a>
              )}
              {user ? (
                <button type="button" role="menuitem" tabIndex={-1} onClick={choose(onSignOut)}>
                  Sign out
                </button>
              ) : (
                <button type="button" role="menuitem" tabIndex={-1} onClick={choose(() => onOpen('sign-in'))}>
                  Sign in
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
