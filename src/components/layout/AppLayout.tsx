import {
  createContext,
  Suspense,
  useContext,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, CornerDownLeft, LogOut, Menu, Search, UserRound, X } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { RequirePermission } from '../../auth/guards';
import { titleCase } from '../../lib/format';
import type { Permission } from '../../lib/types';
import { Avatar, Skeleton } from '../ui/Misc';
import { cx } from '../ui/tones';
import { BRAND_ICON } from './nav';
import { activeNavItem, searchHref, SEARCH_TARGETS, visibleNav, type SearchTarget } from './navUtils';
import { ErrorBoundary } from './ErrorBoundary';
import { useDocumentTitle, useWorkshop, WorkshopProvider } from './workshop';

/* ───────────────────────── page meta (title shown in the top bar and the tab) */

interface PageMeta {
  title: string;
  setTitle(title: string): void;
}
const PageMetaContext = createContext<PageMeta | null>(null);

/** Route wrapper: permission guard + page title ("Customers · Workshop"). */
export function Page({ title, perm, children }: { title: string; perm?: Permission | Permission[]; children: ReactNode }) {
  const meta = useContext(PageMetaContext);
  const { name } = useWorkshop();
  const setTitle = meta?.setTitle;
  useEffect(() => {
    setTitle?.(title);
  }, [setTitle, title]);
  useDocumentTitle(title, name);
  return perm ? <RequirePermission perm={perm}>{children}</RequirePermission> : <>{children}</>;
}

/* ───────────────────────── shell */

export function AppLayout() {
  return (
    <WorkshopProvider>
      <Shell />
    </WorkshopProvider>
  );
}

function Shell() {
  const [drawer, setDrawer] = useState(false);
  const [title, setTitle] = useState('');
  const location = useLocation();

  useEffect(() => {
    setDrawer(false);
  }, [location.pathname]);

  return (
    <PageMetaContext.Provider value={{ title, setTitle }}>
      <a
        href="#main"
        className="no-print sr-only z-[70] rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-900 shadow focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-64 lg:flex-col">
        <Sidebar />
      </aside>
      <MobileDrawer open={drawer} onClose={() => setDrawer(false)} />
      <div className="flex min-h-screen flex-col lg:pl-64 print:pl-0">
        <Topbar title={title} onMenu={() => setDrawer(true)} menuOpen={drawer} />
        {/* Pages apply their own p-4 sm:p-6 lg:p-8 padding (see docs/FRONTEND_FOUNDATION.md). */}
        <main id="main" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-[1600px] flex-1 focus:outline-none print:max-w-none">
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </PageMetaContext.Provider>
  );
}

export function PageSkeleton() {
  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8" aria-busy="true" aria-label="Loading page">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  );
}

/* ───────────────────────── sidebar */

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { can } = useAuth();
  const { name, tagline } = useWorkshop();
  const { pathname } = useLocation();
  const groups = visibleNav(can);
  const active = activeNavItem(pathname, groups);
  const BrandIcon = BRAND_ICON;

  return (
    <div className="flex h-full flex-col bg-ink-950 text-slate-300">
      <Link to="/" onClick={onNavigate} className="flex items-center gap-3 px-5 pb-5 pt-6 focus-visible:outline-offset-[-4px]">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-white shadow-lg shadow-brand-500/30">
          <BrandIcon size={21} aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold tracking-tight text-white">{name}</span>
          <span className="block truncate text-xs text-slate-400">{tagline || 'Service center'}</span>
        </span>
      </Link>
      <nav aria-label="Main" className="scrollbar-thin flex-1 space-y-6 overflow-y-auto px-3 pb-6">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = active?.item.to === item.to;
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      onClick={onNavigate}
                      aria-current={isActive ? 'page' : undefined}
                      className={cx(
                        'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-offset-[-2px]',
                        isActive ? 'bg-white/[0.08] text-white' : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
                      )}
                    >
                      {isActive && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-brand-500" aria-hidden />}
                      <Icon
                        size={18}
                        className={cx('shrink-0', isActive ? 'text-brand-400' : 'text-slate-500 group-hover:text-slate-300')}
                        aria-hidden
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

function MobileDrawer({ open, onClose }: { open: boolean; onClose(): void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => closeRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      } else if (e.key === 'Tab' && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])');
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
      <div className="absolute inset-0 animate-fade-in bg-slate-950/60 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div ref={panelRef} className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] animate-slide-in-right flex-col shadow-2xl">
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="absolute right-3 top-5 z-10 rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X size={18} aria-hidden />
        </button>
        <Sidebar onNavigate={onClose} />
      </div>
    </div>
  );
}

/* ───────────────────────── top bar */

function Topbar({ title, onMenu, menuOpen }: { title: string; onMenu(): void; menuOpen: boolean }) {
  const { can } = useAuth();
  const { pathname } = useLocation();
  const [mobileSearch, setMobileSearch] = useState(false);
  const section = activeNavItem(pathname)?.group.label;
  const targets = SEARCH_TARGETS.filter((t) => can(t.perm));

  useEffect(() => setMobileSearch(false), [pathname]);

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur supports-[backdrop-filter]:bg-white/75">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open navigation"
          aria-expanded={menuOpen}
          className="-ml-1 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
        >
          <Menu size={20} aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          {section && <p className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">{section}</p>}
          <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
        </div>
        {targets.length > 0 && (
          <>
            <QuickSearch targets={targets} className="hidden w-80 md:block xl:w-96" />
            <button
              type="button"
              onClick={() => setMobileSearch((v) => !v)}
              aria-label="Search"
              aria-expanded={mobileSearch}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 md:hidden"
            >
              <Search size={19} aria-hidden />
            </button>
          </>
        )}
        {can('notifications.read') && (
          <Link
            to="/notifications"
            aria-label="Notifications"
            title="Notifications"
            className={cx(
              'rounded-lg p-2 transition-colors hover:bg-slate-100 hover:text-slate-900',
              pathname.startsWith('/notifications') ? 'text-brand-600' : 'text-slate-500',
            )}
          >
            <Bell size={19} aria-hidden />
          </Link>
        )}
        <UserMenu />
      </div>
      {mobileSearch && targets.length > 0 && (
        <div className="border-t border-slate-100 px-4 py-3 md:hidden">
          <QuickSearch targets={targets} autoFocus />
        </div>
      )}
    </header>
  );
}

function QuickSearch({ targets, className, autoFocus }: { targets: SearchTarget[]; className?: string; autoFocus?: boolean }) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = `quick-search-${targets.map((t) => t.id).join('-')}`;
  const hasQuery = query.trim().length > 0;

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  // "/" or Ctrl/Cmd+K focuses the search from anywhere outside a text field.
  useEffect(() => {
    if (autoFocus) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
        if (!inputRef.current || inputRef.current.offsetParent === null) return;
        e.preventDefault();
        inputRef.current.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [autoFocus]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const go = (target: SearchTarget) => {
    if (!hasQuery) return;
    navigate(searchHref(target, query));
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, targets.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(targets[active] ?? targets[0]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  return (
    <div ref={rootRef} className={cx('relative', className)}>
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-expanded={open && hasQuery}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && hasQuery ? `${listId}-${active}` : undefined}
        aria-label={`Search ${targets.map((t) => t.label.toLowerCase()).join(', ')}`}
        placeholder={`Search ${targets.map((t) => t.label.toLowerCase()).join(', ')}…`}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/80 pl-9 pr-12 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/15 [&::-webkit-search-cancel-button]:hidden"
      />
      {!autoFocus && (
        <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-slate-200 bg-white px-1.5 text-[11px] font-medium text-slate-400 lg:block">
          /
        </kbd>
      )}
      {open && hasQuery && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-40 mt-2 animate-scale-in overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl shadow-slate-900/10"
        >
          {targets.map((t, i) => (
            <li
              key={t.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => go(t)}
              className={cx('flex cursor-pointer items-center gap-3 px-3.5 py-2.5 text-sm', i === active ? 'bg-brand-50' : '')}
            >
              <Search size={15} className="shrink-0 text-slate-400" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-slate-800">
                  {t.label}: <span className="font-semibold">“{query.trim()}”</span>
                </span>
                <span className="block truncate text-xs text-slate-500">{t.hint}</span>
              </span>
              {i === active && <CornerDownLeft size={14} className="shrink-0 text-slate-400" aria-hidden />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus());
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && menuRef.current) {
        e.preventDefault();
        const items = [...menuRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]')];
        const index = items.indexOf(document.activeElement as HTMLElement);
        const next = e.key === 'ArrowDown' ? (index + 1) % items.length : (index - 1 + items.length) % items.length;
        items[next]?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) return null;

  const signOut = async () => {
    setOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${user.name}`}
        className="flex items-center gap-2.5 rounded-xl py-1 pl-1 pr-2 transition hover:bg-slate-100"
      >
        <Avatar name={user.name} size="sm" />
        <span className="hidden min-w-0 text-left sm:block">
          <span className="block max-w-[10rem] truncate text-sm font-medium text-slate-900">{user.name}</span>
          <span className="block text-[11px] text-slate-500">{titleCase(user.role)}</span>
        </span>
        <ChevronDown size={15} className="hidden text-slate-400 sm:block" aria-hidden />
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Account"
          className="absolute right-0 top-full z-40 mt-2 w-64 animate-scale-in overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10"
        >
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          <div className="py-1">
            <Link
              to="/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
            >
              <UserRound size={16} className="text-slate-400" aria-hidden /> My profile
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => void signOut()}
              className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
            >
              <LogOut size={16} className="text-slate-400" aria-hidden /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
