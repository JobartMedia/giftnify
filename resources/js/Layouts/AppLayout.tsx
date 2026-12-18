import { ThemeChooser, ThemeToggle } from '../Components/theme/ThemeToggle';
import { SocialLinks } from '../Components/social/SocialLinks';
import { NotificationBell, EmailConfirmBanner } from '../Components/notifications/NotificationBell';
import { webNotifications, resendEmailConfirmation } from '../lib/notifications';
import { jsonFetch } from '../lib/http';
import { claimPending } from '../Components/whisper/WhisperLink';
import React, { ReactNode, useEffect, useState } from 'react';
import { Glyph } from '../Components/icons/Glyph';
import { applyWhisperContent } from '../Components/whisper/whispers';
import { toast } from 'sonner';
import { InstallPrompt } from '../Components/InstallPrompt';
import { Link, router, usePage } from '@inertiajs/react';
import { Gift, Trophy, CalendarHeart, Plus, Activity, Home, Shield, LogOut, Wallet, ChevronLeft, LayoutGrid, X, HelpCircle, Link2, Inbox, LogIn, UserCog, Store } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface Props {
  children: ReactNode;
  title?: string;
}

/** The Giftnify logo (gift mark + name). `light` is for dark backgrounds. */
export { Wordmark } from '../Components/Wordmark';
import { Wordmark } from '../Components/Wordmark';

const DESKTOP_NAV = [
  { href: '/', label: 'Home' },
  { href: '/giftsense', label: 'GiftGenie' },
  { href: '/creator', label: 'Giftnify me link' },
  { href: '/whisper', label: 'Whisper' },
  { href: '/leaderboard', label: 'Leaderboard' },
  { href: '/occasions', label: 'Occasions' },
  { href: '/help', label: 'Help' },
];

function isActive(path: string, href: string) {
  return href === '/' ? path === '/' : path === href || path.startsWith(href + '/');
}

export const AppLayout: React.FC<Props> = ({ children }) => {
  const { auth, url, cms } = usePage().props as any;
  applyWhisperContent(cms?.site?.whisper);
  const page = usePage();
  const path = String(page.url || url || '/').split('?')[0];
  const user = auth?.user;
  const flash = (page.props as any).flash ?? {};

  // Server messages (payment errors, confirmations) show as toasts on every page.
  useEffect(() => {
    if (flash.error) toast.error(flash.error);
    if (flash.success) toast.success(flash.success);
    if (flash.info) toast(flash.info);
  }, [flash.error, flash.success, flash.info]);

  // Whispered as a guest, then signed up: those whispers are theirs now.
  useEffect(() => {
    if (!user) return;
    claimPending((tokens) => jsonFetch('/whispers/claim', { body: { tokens } }).then((r) => { if (!r.ok) throw new Error('claim'); })).then((names) => {
      if (names.length) toast.success(`Your whisper to @${names[0]} is linked to you. We'll tell you when they react.`);
    });
  }, [user?.id]);

  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => { setMenuOpen(false); }, [path]);
  const goBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) window.history.back();
    else router.visit('/');
  };

  // Mobile + installed app: the main places are one tap away; everything else sits under "More".
  const mobileNav: { href: string; label: string; icon?: any; glyph?: 'whisper' | 'sparkle'; primary?: boolean; match?: string }[] = [
    { href: '/', label: 'Home', icon: Home },
    { href: user ? '/inbox' : '/whisper', label: 'Whisper', glyph: 'whisper', match: user ? '/inbox' : '/whisper' },
    { href: '/create', label: 'Create', icon: Plus, primary: true },
    { href: '/giftsense', label: 'GiftGenie', glyph: 'sparkle' },
  ];
  const moreLinks = [
    { href: user ? '/inbox' : '/login?redirect=%2Finbox', label: 'My whisper link', icon: Inbox },
    { href: '/whisper', label: 'Send a whisper', glyph: 'whisper' as const },
    { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
    { href: '/occasions', label: 'Occasions', icon: CalendarHeart },
    { href: '/creator', label: 'Giftnify me link', icon: Link2 },
    ...(user ? [{ href: '/profile', label: 'Profile settings', icon: UserCog }] : []),
    { href: user ? '/activity' : '/login', label: 'Activity', icon: Activity },
    { href: '/wallet', label: 'Wallet', icon: Wallet },
    { href: '/help', label: 'Help', icon: HelpCircle },
    { href: '/vendor', label: 'Sell on Giftnify', icon: Store },
    ...(user?.is_staff ? [{ href: '/admin', label: 'Staff console', icon: Shield }] : []),
  ];

  // Signed-in: the wallet chip sits in the header, Help and the sample move to the footer.
  const navItems = user
    ? [...DESKTOP_NAV.slice(0, 6), { href: '/activity', label: 'Activity' }]
    : DESKTOP_NAV;

  const mainBalance = (user?.wallets ?? []).find((w: any) => w.balance > 0);
  const balanceLabel = mainBalance
    ? (() => {
        try {
          return new Intl.NumberFormat(undefined, { style: 'currency', currency: mainBalance.currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(mainBalance.balance);
        } catch {
          return `${mainBalance.currency} ${mainBalance.balance}`;
        }
      })()
    : null;

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-clip bg-white font-sans text-ink">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-line/70 bg-white/85 backdrop-blur-xl supports-[backdrop-filter]:bg-white/75">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 md:h-[72px] lg:px-8">
          <div className="flex min-w-0 items-center gap-1">
            {path !== '/' && (
              <button type="button" onClick={goBack} aria-label="Go back"
                className="-ml-2 grid size-10 shrink-0 place-items-center rounded-full text-ink transition hover:bg-petal active:scale-95 md:hidden">
                <ChevronLeft className="size-6" aria-hidden />
              </button>
            )}
            <Link href="/" aria-label="Giftnify home" className="shrink-0 rounded-xl">
              <Wordmark />
            </Link>
          </div>

          <nav aria-label="Main" className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 lg:flex 2xl:gap-1">
            {navItems.map((item, idx) => {
              const active = isActive(path, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-2 text-[14px] font-semibold leading-none transition-colors xl:px-3 2xl:px-3.5 ${idx >= 5 ? 'hidden xl:inline-flex' : 'inline-flex'} ${
                    active ? 'text-ink' : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {item.href === '/whisper' && <Glyph name="whisper" size={16} />}
                    {item.href === '/giftsense' && <Glyph name="sparkle" size={16} />}
                    {item.label}
                  </span>
                  {active && <span aria-hidden className="absolute inset-x-3.5 -bottom-[17px] h-[2px] rounded-full bg-magenta" />}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                {user.is_staff && (
                  <Link
                    href="/admin"
                    className="hidden items-center gap-1.5 rounded-full border border-line px-3 py-2 text-xs font-bold text-ink-soft transition hover:border-ink/20 hover:text-ink sm:inline-flex lg:px-2.5 2xl:px-3"
                    aria-label="Staff console"
                  >
                    <Shield className="size-3.5" aria-hidden />
                    <span className="lg:hidden 2xl:inline">Staff</span>
                  </Link>
                )}
                <Link
                  href="/wallet"
                  className="hidden h-10 items-center gap-1.5 rounded-full bg-petal px-3.5 text-sm font-extrabold tabular-nums text-magenta-deep transition hover:bg-petal-deep sm:inline-flex lg:px-2.5 2xl:px-3.5"
                  aria-label={balanceLabel ? `Wallet balance ${balanceLabel}` : 'Wallet'}
                >
                  <Wallet className="size-4" aria-hidden />
                  <span className="lg:hidden 2xl:inline">{balanceLabel ?? 'Wallet'}</span>
                </Link>
                <ThemeToggle className="hidden sm:grid" />
                <NotificationBell api={webNotifications} initialUnread={user.notifications_unread ?? 0} sounds={cms?.site?.sounds} />
                <Link
                  href="/profile"
                  aria-label="Profile settings"
                  className="flex items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3 transition hover:border-ink/20 lg:pr-1 2xl:pr-3"
                >
                  <span className="grid size-8 place-items-center rounded-full bg-petal font-display text-sm font-extrabold text-magenta-deep">
                    {String(user.name || '?').charAt(0).toUpperCase()}
                  </span>
                  <span className="max-w-[7rem] truncate text-sm font-bold lg:hidden 2xl:inline">{String(user.name || '').split(' ')[0]}</span>
                </Link>
                <Link
                  href="/logout"
                  method="post"
                  as="button"
                  aria-label="Sign out"
                  className="grid size-10 place-items-center rounded-full text-ink-soft transition hover:bg-petal hover:text-magenta"
                >
                  <LogOut className="size-4" aria-hidden />
                </Link>
              </>
            ) : (
              <>
              <ThemeToggle />
              <Link href="/login" className="rounded-full px-3 py-2 text-sm font-bold text-ink transition hover:text-magenta sm:px-4">
                Sign in
              </Link>
              </>
            )}
            <Link
              href="/create"
              className="hidden h-11 items-center gap-2 rounded-full bg-gradient-primary px-5 text-sm font-extrabold text-white shadow-glow transition active:scale-[0.98] md:inline-flex"
            >
              <Gift className="size-4" aria-hidden />
              Send a gift
            </Link>
          </div>
        </div>

        {/* Tablet nav row (md only) */}
        <nav aria-label="Sections" className="no-scrollbar hidden gap-1 overflow-x-auto border-t border-line/60 px-4 py-2 md:flex lg:hidden">
          {navItems.map((item) => {
            const active = isActive(path, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ${active ? 'bg-petal text-magenta-deep' : 'text-ink-soft'}`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
      {user && user.email_verified === false && <EmailConfirmBanner email={user.email} resend={resendEmailConfirmation} />}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 md:py-10 lg:px-8">{children}</main>

      {/* Footer */}
      <footer className="mt-16 border-t border-line bg-[#FFF8FB] pb-safe-nav text-sm text-ink-soft">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 grid-cols-2 md:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
          <div className="col-span-2 max-w-sm space-y-4 md:col-span-1">
            <Wordmark />
            <p className="leading-relaxed">
              Mystery gifts with a personal video, voice note or letter. Cash or a real gift delivered to their door, revealed only when the message plays.
            </p>
            {(cms?.currencies ?? []).length > 0 && (
              <p className="text-[13px]">
                Pay in your own currency: {['NGN', 'USD', 'GBP', 'EUR'].map((code) => (cms.currencies as any[]).find((c) => c.code === code)?.symbol).filter(Boolean).join(' ')}
                {(cms.currencies as any[]).length > 4 ? ` and ${(cms.currencies as any[]).length - 4} more.` : '.'}
              </p>
            )}
            <SocialLinks links={cms?.site?.socials} className="pt-1" />
          </div>

          <div>
            <h4 className="mb-3 font-sans text-sm font-extrabold text-ink">Gifting</h4>
            <ul className="space-y-1">
              {[
                ['/create', 'Send a mystery gift'],
                ['/create?type=physical', 'Send a cake, perfume or hamper'],
                ['/creator', 'Get your Giftnify me link'],
                ['/leaderboard', 'Birthday leaderboard'],
                ['/whisper', 'Send an anonymous whisper'],
                ['/whisper/sorry', 'Send an apology whisper'],
                ['/giftsense', 'GiftGenie AI ideas'],
                ['/occasions', 'Occasions & reminders'],
              ].map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="inline-block py-1.5 transition hover:text-magenta">{label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="mb-3 font-sans text-sm font-extrabold text-ink">Support</h4>
            <ul className="space-y-1">
              {[
                ['/help', 'Help & FAQs'],
                ['/vendor', 'Sell your gifts on Giftnify'],
                ['/privacy', 'Privacy policy'],
                ['/terms', 'Terms of service'],
              ].map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="inline-block py-1.5 transition hover:text-magenta">{label}</Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mx-auto flex max-w-7xl flex-col gap-2 border-t border-line px-4 py-6 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} Giftnify. All rights reserved.</p>
          <p>More than a gift. It's a feeling.</p>
        </div>
      </footer>

      <InstallPrompt />

      {/* Mobile bottom navigation — same shell as the app */}
      <nav
        aria-label="App"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-white/90 backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-1.5">
          {mobileNav.map(({ href, label, icon: Icon, glyph, primary, match }) => {
            const active = !menuOpen && isActive(path, match || href);
            if (primary) {
              return (
                <Link key={label} href={href} className="flex flex-col items-center gap-1 text-[11px] font-bold text-magenta">
                  <span className="-mt-6 grid size-[52px] place-items-center rounded-[1.1rem] bg-gradient-primary shadow-glow ring-4 ring-white transition active:scale-95">
                    <Icon className="size-6 text-white" strokeWidth={2.5} aria-hidden />
                  </span>
                  {label}
                </Link>
              );
            }
            return (
              <Link
                key={label}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-bold transition-colors ${
                  active ? 'text-magenta' : 'text-ink-soft'
                }`}
              >
                {glyph ? (
                  <span className={`transition ${active ? '' : 'opacity-70 grayscale-[35%]'}`}><Glyph name={glyph} size={24} /></span>
                ) : (
                  <Icon className="size-[22px]" strokeWidth={active ? 2.5 : 2} aria-hidden />
                )}
                <span className="truncate">{label}</span>
                {active && <span aria-hidden className="absolute top-0 h-[3px] w-6 rounded-full bg-magenta" />}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-controls="gn-more"
            className={`flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-bold transition-colors ${menuOpen ? 'text-magenta' : 'text-ink-soft'}`}
          >
            {menuOpen ? <X className="size-[22px]" strokeWidth={2.5} aria-hidden /> : <LayoutGrid className="size-[22px]" aria-hidden />}
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* "More": every other page, as big tap targets */}
      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-30 bg-[#2A0B1F]/40 backdrop-blur-[2px] md:hidden" />
            <motion.div id="gn-more" role="dialog" aria-label="All pages"
              initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="fixed inset-x-3 bottom-[calc(max(env(safe-area-inset-bottom),8px)+68px)] z-[35] max-h-[70dvh] overflow-y-auto rounded-[1.75rem] border border-line bg-white p-4 shadow-[0_24px_60px_rgba(42,11,31,0.25)] md:hidden">
              {user && (
                <Link href="/profile" className="mb-3 flex items-center gap-3 rounded-2xl bg-petal p-3">
                  <span className="grid size-10 place-items-center rounded-full bg-white font-display font-extrabold text-magenta-deep">{String(user.name || '?').charAt(0).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold text-ink">{user.name}</span>
                    <span className="block text-xs font-bold text-magenta-deep">Edit profile{balanceLabel ? ` · Wallet ${balanceLabel}` : ''}</span>
                  </span>
                </Link>
              )}
              <div className="grid grid-cols-3 gap-2">
                {moreLinks.map((l) => {
                  const active = isActive(path, l.href.split('?')[0]);
                  return (
                    <Link key={l.label} href={l.href}
                      className={`flex min-h-[86px] flex-col items-center justify-center gap-1.5 rounded-2xl px-2 text-center text-xs font-bold transition active:scale-95 ${active ? 'bg-ink text-white' : 'bg-[#FFF5FA] text-ink hover:bg-petal'}`}>
                      {'glyph' in l && l.glyph ? <Glyph name={l.glyph} size={26} /> : l.icon ? <l.icon className={`size-6 ${active ? 'text-white' : 'text-magenta'}`} aria-hidden /> : null}
                      <span className="leading-tight">{l.label}</span>
                    </Link>
                  );
                })}
              </div>
              <div className="mt-3">
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-ink-soft">Appearance</p>
                <ThemeChooser />
              </div>
              {user ? (
                <Link href="/logout" method="post" as="button" className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line text-sm font-bold text-ink-soft">
                  <LogOut className="size-4" aria-hidden /> Sign out
                </Link>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Link href="/login" className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-line text-sm font-extrabold text-ink"><LogIn className="size-4" aria-hidden /> Sign in</Link>
                  <Link href="/register" className="flex h-12 items-center justify-center rounded-2xl bg-gradient-primary text-sm font-extrabold text-white">Create account</Link>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
