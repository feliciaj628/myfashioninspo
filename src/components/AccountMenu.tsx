import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { Me } from '../client/account.js';

/** The avatar at the right of the nav bar, for a signed-in account: who's signed in, what the
 * images left are made of (free today / extra), Profile details and Sign out. Pages, Buy and
 * Sign in are in the bar itself. Renders nothing while signed out or when the site has no accounts. */
export function AccountMenu({ me, onEditDetails, onSignOut }: { me: Me | null; onEditDetails: () => void; onSignOut: () => void }) {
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

  const user = me?.user;
  if (!me || !user) return null;
  const a = me.allowance;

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

  const initial = (user.name || user.email).trim().charAt(0).toUpperCase();

  return (
    <div className="account-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`account-trigger ${open ? 'open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Account menu for ${user.name || user.email}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onButtonKey}
      >
        <span className="avatar" aria-hidden="true">
          {initial}
        </span>
        <svg className="account-caret" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div id={menuId} ref={menuRef} className="account-dropdown" role="menu" aria-label="Account" onKeyDown={onMenuKey}>
          <div className="account-summary">
            <p className="account-who" title={user.email}>
              {user.name || user.email}
            </p>
            {user.name && <p className="account-email muted">{user.email}</p>}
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

          <div className="account-items">
            <button type="button" role="menuitem" tabIndex={-1} onClick={choose(onEditDetails)}>
              Profile details
            </button>
            <button type="button" role="menuitem" tabIndex={-1} onClick={choose(onSignOut)}>
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
