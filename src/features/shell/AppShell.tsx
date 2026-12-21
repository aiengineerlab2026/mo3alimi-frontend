'use client';

import { LogIn, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from 'cn';
import { GrowingBook, Logo } from '@/components/brand/Logo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Dictionary } from '@/i18n/get-dictionary';
import { logoutAction } from '@/features/auth/actions';
import { Icon } from './icons';
import type { NavItem } from './nav-items';

interface Props {
  lang: string;
  t: { shell: Dictionary['shell']; nav: Dictionary['nav']; signOut: string };
  user?: { displayName: string; role: string };
  roleLabel?: string;
  /** Signed-out visitors: sign-up call to action instead of the account block. */
  guest?: { signUpHref: string; signInHref: string; t: { signUpFree: string; signIn: string; createAccount: string; keepTitle: string; keepBody: string } };
  nav: { primary?: NavItem; items: NavItem[] };
  recent: { id: string; title: string }[];
  homeHref: string;
  chat?: ReactNode;
  children: ReactNode;
}

// ponytail: panel width resets on reload; persist per user if teachers ask.
const clamp = (n: number) => Math.min(48, Math.max(24, n));

/** Three-panel workspace: nav (16%) · assistant (32%, resizable) · workspace (flex). Guests see nav + workspace only. Tabs + drawer below lg. */
export function AppShell({ lang, t, user, roleLabel, guest, nav, recent, homeHref, chat, children }: Props) {
  const path = usePathname();
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [chatWidth, setChatWidth] = useState(32);
  const [drawer, setDrawer] = useState(false);
  const [tab, setTab] = useState<'chat' | 'workspace'>('workspace');
  const row = useRef<HTMLDivElement>(null);
  const chatEl = useRef<HTMLElement>(null);
  // Set via CSSOM, not a style attribute (blocked by the nonce style-src CSP).
  useEffect(() => {
    chatEl.current?.style.setProperty('flex-basis', `${chatWidth}%`);
  }, [chatWidth]);


  const startResize = (e: React.PointerEvent) => {
    const el = row.current;
    if (!el) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = el.getBoundingClientRect();
    const rtl = getComputedStyle(el).direction === 'rtl';
    const chatStart = (e.currentTarget.previousElementSibling as HTMLElement).getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const px = rtl ? chatStart.right - ev.clientX : ev.clientX - chatStart.left;
      setChatWidth(clamp((px / rect.width) * 100));
    };
    const up = () => window.removeEventListener('pointermove', move);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
  };
  const keyResize = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -2, ArrowRight: 2 }[e.key];
    if (!step) return;
    e.preventDefault();
    const rtl = document.dir === 'rtl';
    setChatWidth((w) => clamp(w + (rtl ? -step : step)));
  };

  const ghostIcon = 'text-subtle hover:bg-surface';
  const showChat = Boolean(chat) && !guest;

  const navPanel = (collapsed: boolean) => (
    <nav aria-label={t.nav.home} className="flex h-full flex-col gap-1 overflow-y-auto p-3">
      <div className={cn('mb-3 flex items-center px-1', collapsed ? 'justify-center' : 'justify-between')}>
        {collapsed ? (
          // Collapsed: the small logo is the expand control.
          <Button variant="ghost" onClick={() => setNavCollapsed(false)} aria-label={t.shell.expandNav} aria-expanded={false} className="h-auto p-0.5 hover:bg-surface">
            <GrowingBook size={40} className="size-10" />
          </Button>
        ) : (
          <Link href={homeHref} aria-label={t.nav.home}>
            <Logo size="md" />
          </Link>
        )}
        {collapsed ? null : (
          <Button variant="ghost" size="icon" onClick={() => setNavCollapsed(true)} aria-label={t.shell.collapseNav} aria-expanded className={cn(ghostIcon, 'hidden lg:inline-flex')}>
            <Icon name="collapse" size={18} className="rtl:-scale-x-100" />
          </Button>
        )}
      </div>
      {user ? (
        <div className={cn('mb-2 flex items-center gap-2.5 rounded-xl bg-field p-2', collapsed && 'justify-center')}>
          <Avatar className="size-8 rounded-lg after:rounded-lg">
            <AvatarFallback className="rounded-lg bg-brand text-sm font-semibold text-white">{user.displayName.slice(0, 1)}</AvatarFallback>
          </Avatar>
          {collapsed ? null : (
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-medium">{user.displayName}</span>
              <span className="block text-xs text-subtle">{roleLabel}</span>
            </span>
          )}
        </div>
      ) : guest ? (
        <Link href={guest.signUpHref} title={collapsed ? guest.t.signUpFree : undefined} className={cn(buttonVariants(), 'mb-2 h-11 flex-none rounded-xl text-[15px] shadow-brand')}>
          {collapsed ? (
            <>
              <UserPlus className="size-[18px]" aria-hidden="true" />
              <span className="sr-only">{guest.t.signUpFree}</span>
            </>
          ) : (
            <>
              <UserPlus className="size-[18px]" aria-hidden="true" />
              {guest.t.signUpFree}
            </>
          )}
        </Link>
      ) : null}
      {guest ? null : (
        <>
          {[{ href: `${homeHref}?c=new`, label: t.nav.newChat, icon: 'chat' as const }, ...(nav.primary ? [nav.primary] : [])].map((it) => (
            <NavLink key={it.href} item={it} collapsed={collapsed} active={false} strong />
          ))}
          <Separator className="my-2" />
        </>
      )}
      {nav.items.map((it) => (
        <NavLink key={it.href} item={it} collapsed={collapsed} active={path === it.href || (it.href !== homeHref && path.startsWith(it.href + '/'))} />
      ))}
      {collapsed || guest ? null : (
        <>
          <p className="mt-4 mb-1 px-2 text-xs font-medium text-subtle">{t.shell.recent}</p>
          {recent.length === 0 ? <p className="px-2 text-sm text-subtle">{t.shell.noRecent}</p> : null}
          {recent.map((c) => (
            <Link key={c.id} href={`${homeHref}?c=${c.id}`} className="truncate rounded-lg px-2 py-1.5 text-sm text-ink-muted hover:bg-surface">
              {c.title}
            </Link>
          ))}
        </>
      )}
      <div className="mt-auto flex flex-col gap-3 pt-3">
        <ThemeSwitcher compact={collapsed} />
        {guest && collapsed ? (
          <Link href={guest.signInHref} title={guest.t.signIn} className={cn(buttonVariants({ variant: 'ghost', size: 'icon-lg' }), 'self-center text-ink-muted')}>
            <Icon name="logout" size={18} className="-scale-x-100 rtl:scale-x-100" />
            <span className="sr-only">{guest.t.signIn}</span>
          </Link>
        ) : guest ? (
          <Card size="sm" className="rounded-2xl shadow-card ring-line">
            <CardContent className="flex flex-col gap-2.5">
              <strong className="text-sm font-semibold">{guest.t.keepTitle}</strong>
              <span className="text-[13px] leading-normal text-ink-muted">{guest.t.keepBody}</span>
              <Link href={guest.signUpHref} className={cn(buttonVariants(), 'h-[38px] rounded-[10px] bg-ink shadow-card hover:bg-ink/85')}>
                <UserPlus aria-hidden="true" />
                {guest.t.createAccount}
              </Link>
              <Link href={guest.signInHref} className={cn(buttonVariants({ variant: 'link' }), 'text-brand')}>
                <LogIn className="rtl:-scale-x-100" aria-hidden="true" />
                {guest.t.signIn}
              </Link>
            </CardContent>
          </Card>
        ) : (
          <form action={logoutAction}>
            <input type="hidden" name="lang" value={lang} />
            <Button type="submit" variant="ghost" className={cn('h-10 w-full gap-3 rounded-xl px-2.5 text-ink-muted hover:bg-surface', collapsed ? 'justify-center' : 'justify-start')}>
              <Icon name="logout" size={18} className="rtl:-scale-x-100" />
              {collapsed ? <span className="sr-only">{t.signOut}</span> : t.signOut}
            </Button>
          </form>
        )}
      </div>
    </nav>
  );

  const panel = 'rounded-[var(--radius-panel)] border border-line bg-white dark:bg-panel';
  const lgPanel = 'bg-white lg:rounded-[var(--radius-panel)] lg:border lg:border-line dark:bg-panel';

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-white lg:p-3 dark:bg-panel">
      {/* Mobile top bar */}
      <header className="relative z-50 flex items-center gap-2 border-b border-line bg-panel p-2 lg:hidden">
        <Button variant="ghost" size="icon-lg" onClick={() => setDrawer(true)} aria-label={t.shell.menu} className="hover:bg-surface">
          <Icon name="menu" />
        </Button>
        <Logo size="sm" />
        <div className="ms-auto flex min-w-0 items-center gap-1">
          <LanguageSwitcher lang={lang} pathname={path} label={t.shell.language} variant="icon" />
          {guest ? <SignInLink href={guest.signInHref} label={guest.t.signIn} compact /> : null}
          {showChat ? (
            <Tabs value={tab} onValueChange={(v) => setTab(v as 'chat' | 'workspace')}>
              <TabsList>
                <TabsTrigger value="chat">{t.shell.chatTab}</TabsTrigger>
                <TabsTrigger value="workspace">{t.shell.workspaceTab}</TabsTrigger>
              </TabsList>
            </Tabs>
          ) : null}
        </div>
      </header>

      <Sheet open={drawer} onOpenChange={setDrawer}>
        <SheetContent
          side={lang === 'ar' ? 'right' : 'left'}
          showCloseButton={false}
          className="w-72 gap-0 p-0 lg:hidden"
          onClick={(e) => {
            if ((e.target as Element).closest('a')) setDrawer(false);
          }}
        >
          <SheetTitle className="sr-only">{t.shell.menu}</SheetTitle>
          {navPanel(false)}
        </SheetContent>
      </Sheet>

      <div ref={row} className="flex min-h-0 flex-1 gap-2.5">
        <aside className={cn('hidden flex-none lg:block', panel, navCollapsed ? 'w-[68px]' : 'w-[18%] min-w-[248px]')}>{navPanel(navCollapsed)}</aside>

        {showChat ? (
          <>
            <section
              ref={chatEl}
              aria-label={t.shell.chatTab}
              className={cn(tab === 'chat' ? 'flex' : 'hidden', 'min-h-0 flex-1 flex-col lg:flex lg:min-w-[340px] lg:flex-none lg:basis-[32%]', lgPanel)}
            >
              {chat}
            </section>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={t.shell.resize}
              aria-valuenow={Math.round(chatWidth)}
              aria-valuemin={24}
              aria-valuemax={48}
              tabIndex={0}
              onPointerDown={startResize}
              onKeyDown={keyResize}
              className="hidden w-1 flex-none cursor-col-resize self-center rounded-full bg-line py-8 hover:bg-brand-line focus-visible:bg-brand lg:block"
            />
          </>
        ) : null}

        <main
          className={cn(
            !showChat || tab === 'workspace' ? 'flex' : 'hidden',
            'min-h-0 min-w-0 flex-1 flex-col lg:flex',
            guest ? 'overflow-hidden' : 'overflow-y-auto',
            lgPanel,
          )}
        >
          <div className="relative z-50 hidden items-center justify-end gap-2 px-6 pt-4 lg:flex">
            <LanguageSwitcher lang={lang} pathname={path} label={t.shell.language} />
            {guest ? <SignInLink href={guest.signInHref} label={guest.t.signIn} /> : null}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

function SignInLink({ href, label, compact }: { href: string; label: string; compact?: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        buttonVariants({ variant: 'outline' }),
        'h-10 rounded-xl border-[1.5px] border-input shadow-card',
        compact ? 'px-3 text-sm' : 'px-4 text-[15px]',
      )}
    >
      <LogIn className="rtl:-scale-x-100" aria-hidden="true" />
      {label}
    </Link>
  );
}

function NavLink({ item, collapsed, active, strong }: { item: NavItem; collapsed: boolean; active: boolean; strong?: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      className={cn(
        buttonVariants({ variant: 'ghost' }),
        'h-10 flex-none justify-start gap-3 rounded-xl px-2.5 text-sm font-normal',
        collapsed && 'justify-center',
        active ? 'bg-brand-soft font-medium text-brand-strong hover:bg-brand-soft hover:text-brand-strong' : 'text-ink-muted hover:bg-surface',
      )}
    >
      <span className={strong ? 'flex size-6 items-center justify-center rounded-md bg-brand text-white' : ''}>
        <Icon name={item.icon} size={strong ? 16 : 20} />
      </span>
      {collapsed ? <span className="sr-only">{item.label}</span> : <span className="truncate">{item.label}</span>}
    </Link>
  );
}
