import { useRef } from 'react';
import type { Me } from '../client/account.js';
import { useCssHeightVar } from '../lib/useCssHeightVar.js';
import type { DialogPurpose } from './AccountDialog.js';
import { AccountMenu } from './AccountMenu.js';

/** The site's pages, as the address bar names them: / (home), /create, /saved, /rate */
export type Page = 'home' | 'create' | 'saved' | 'rate';

/** "12 images left" for the bar; null when limits can't be read, or when a signed-out visitor has
 * nothing to spend (the Sign in button beside it says the rest). */
function imagesLeft(me: Me): string | null {
  const a = me.allowance;
  if (!a) return null;
  if (a.unlimited) return 'Unlimited images';
  // Free images (when the site gives any) plus bought ones: what the next render can draw on
  const left = (a.freePerDay > 0 ? a.freeLeft : 0) + a.credits;
  if (left === 0 && me.accounts && !me.user) return null;
  return `${left} image${left === 1 ? '' : 's'} left`;
}

/** Top bar on every page: the brand (the way home), the pages (Saved only once accounts are on,
 * Rate only for raters), images left, Buy and the account. The current page is marked for screen
 * readers too. */
export function NavBar({ me, page, onOpen, onSignOut }: { me: Me | null; page: Page; onOpen: (purpose: DialogPurpose) => void; onSignOut: () => void }) {
  // Sticky things below the bar (the generator's toolbar, the profile panel) sit under its height
  const ref = useRef<HTMLElement>(null);
  useCssHeightVar(ref, '--nav-h');
  const links: { page: Page; href: string; label: string }[] = [
    { page: 'create', href: '/create', label: 'Create' },
    ...(me?.accounts ? [{ page: 'saved' as const, href: '/saved', label: 'Saved' }] : []),
    ...(me?.user && me.rater ? [{ page: 'rate' as const, href: '/rate', label: 'Rate' }] : []),
  ];
  const left = me ? imagesLeft(me) : null;

  return (
    <header className="navbar" ref={ref}>
      <nav className="navbar-inner" aria-label="Main">
        <a className="brand" href="/" aria-label="MyFashionInspo home" aria-current={page === 'home' ? 'page' : undefined}>
          MyFashionInspo
        </a>
        <ul className="nav-links">
          {links.map((l) => (
            <li key={l.page}>
              <a href={l.href} className={page === l.page ? 'active' : undefined} aria-current={page === l.page ? 'page' : undefined}>
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="nav-actions">
          {left && (
            <span className="nav-allowance" title="Images you can generate now">
              {left}
            </span>
          )}
          {me?.payments && (
            <button type="button" className="secondary nav-buy" onClick={() => onOpen('buy')}>
              Buy images
            </button>
          )}
          {me?.accounts && !me.user ? (
            <button type="button" className="primary nav-sign-in" onClick={() => onOpen('sign-in')}>
              Sign in
            </button>
          ) : (
            <AccountMenu me={me} onEditDetails={() => onOpen('details')} onSignOut={onSignOut} />
          )}
        </div>
      </nav>
    </header>
  );
}
