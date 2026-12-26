'use client';

import { LogIn, PanelLeftClose, PanelLeftOpen, UserPlus } from 'lucide-react';
import { NotesAllowedContext } from '@/lib/notes-allowed';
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
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Dictionary } from '@/i18n/get-dictionary';
import { logoutAction } from '@/features/auth/actions';
import { ChatHistory } from '@/features/chat/ChatHistory';
import { NavDotLink, NavSection } from './NavSection';
import { resetChat } from '@/features/chat/live-chat';
import { Icon } from './icons';
import type { NavGroup, NavItem } from './nav-items';

interface Props {
  lang: string;
  t: { shell: Dictionary['shell']; nav: Dictionary['nav']; signOut: string };
  user?: { displayName: string; role: string };
  roleLabel?: string;
  /** Signed-out visitors: sign-up call to action instead of the account block. */
  guest?: { signUpHref: string; signInHref: string; t: { signUpFree: string; signIn: string; createAccount: string; keepTitle: string; keepBody: string } };
  nav: { primary?: NavItem; groups: NavGroup[]; settings?: NavItem };
  homeHref: string;
  chat?: ReactNode;
  children: ReactNode;
}

// ponytail: panel width resets on reload; persist per user if teachers ask.
const clamp = (n: number) => Math.min(48, Math.max(24, n));
const CHATS = 'recent-chats';

/** Three-panel workspace: nav (16%) · assistant (32%, resizable) · workspace (flex). Guests see nav + workspace only. Tabs + drawer below lg. */
export function AppShell({ lang, t, user, roleLabel, guest, nav, homeHref, chat, children }: Props) {
  const path = usePathname();
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [chatWidth, setChatWidth] = useState(32);
  const [drawer, setDrawer] = useState(false);
  const [tab, setTab] = useState<'chat' | 'workspace'>('workspace');
  const isActive = (href: string) => path === href || (href !== homeHref && path.startsWith(href + '/'));
  // Sidebar sections all start expanded; each folds on its own.
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const isOpen = (s: string) => !closed.has(s);
  const toggleSection = (s: string) => {
    setClosed((c) => {
      const next = new Set(c);
      if (!next.delete(s)) next.add(s);
      return next;
    });
  };
  useEffect(() => {
    const showChat = () => {
      setTab('chat');
    };
    const showWorkspace = () => {
      setTab('workspace');
    };
    window.addEventListener('m3:show-chat', showChat);
    window.addEventListener('m3:show-workspace', showWorkspace);
    return () => {
      window.removeEventListener('m3:show-chat', showChat);
      window.removeEventListener('m3:show-workspace', showWorkspace);
    };
  }, []);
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

  // Timeline menu: deep accent ground (hero), white text, saffron for the main action.
  const onNav = 'focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none';
  const showChat = Boolean(chat) && !guest;

  const navPanel = (collapsed: boolean) => (
    <nav aria-label={t.nav.home} className={cn('flex h-full min-h-0 flex-col gap-3.5 overflow-hidden bg-hero text-white', collapsed ? 'px-2.5 py-4' : 'px-4 py-[18px]')}>
      <div className={cn('flex items-center px-1', collapsed ? 'justify-center' : 'justify-between')}>
        {collapsed ? (
          // Collapsed: the small logo is the expand control.
          <Button variant="ghost" onClick={() => setNavCollapsed(false)} aria-label={t.shell.expandNav} title={t.shell.expandNav} aria-expanded={false} className={cn('group relative h-auto p-0.5 text-white hover:bg-white/10', onNav)}>
            <GrowingBook size={40} className="size-10 transition-opacity group-hover:opacity-0 group-focus-visible:opacity-0" />
            <PanelLeftOpen className="absolute inset-0 m-auto size-5 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 rtl:-scale-x-100" aria-hidden="true" />
          </Button>
        ) : (
          <Link href={homeHref} aria-label={t.nav.home} className={cn('rounded-lg', onNav)}>
            <Logo size="lg" inverse />
          </Link>
        )}
        {collapsed ? null : (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setNavCollapsed(true)}
            aria-label={t.shell.collapseNav}
            title={t.shell.collapseNav}
            aria-expanded
            className={cn('hidden size-9 rounded-[10px] bg-white/10 text-white hover:bg-white/20 hover:text-white dark:hover:bg-white/20 lg:inline-flex [&_svg]:text-white', onNav)}
          >
            <PanelLeftClose className="size-[18px] text-white rtl:-scale-x-100" aria-hidden="true" />
          </Button>
        )}
      </div>
      {user ? (
        <div className={cn('flex items-center gap-2.5 rounded-[14px] bg-white/10 p-2.5', collapsed && 'justify-center p-1.5')}>
          <Avatar className="size-[38px] rounded-xl after:rounded-xl">
            <AvatarFallback className="rounded-xl bg-amber font-semibold text-ink">{user.displayName.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
          {collapsed ? null : (
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[15px] font-semibold text-white">{user.displayName}</span>
              <span className="block text-xs text-white/65">{roleLabel}</span>
            </span>
          )}
        </div>
      ) : guest ? (
        <Link href={guest.signUpHref} title={collapsed ? guest.t.signUpFree : undefined} className={cn('flex h-[42px] flex-none items-center justify-center gap-2 rounded-xl bg-amber text-[15px] font-medium text-ink hover:bg-amber/90', onNav)}>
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
          {/* Main action as the saffron button, then New chat as a plain row. */}
          {nav.primary ? (
            <Link
              href={nav.primary.href}
              title={collapsed ? nav.primary.label : undefined}
              className={cn('flex h-[42px] flex-none items-center justify-center gap-2 rounded-xl bg-amber text-[15px] font-medium text-ink hover:bg-amber/90', onNav)}
            >
              <Icon name={nav.primary.icon} size={18} />
              {collapsed ? <span className="sr-only">{nav.primary.label}</span> : nav.primary.label}
            </Link>
          ) : null}
          {/* New chat keeps the page you're on: only the chat panel starts over. */}
          <NavLink item={{ href: `${path}?c=new`, label: t.nav.newChat, icon: 'chat' }} collapsed={collapsed} active={false} />
        </>
      )}
      <div className="-me-2 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pe-2 [scrollbar-color:rgb(255_255_255/.25)_transparent] [scrollbar-width:thin]">
        {guest || collapsed ? null : <ChatHistory t={t.nav} lang={lang} open={isOpen(CHATS)} onToggle={() => toggleSection(CHATS)} />}
        {nav.groups.map((group) => {
          const key = group.label ?? group.items.map((it) => it.href).join();
          // Expanded nav: foldable sections, their pages as dotted rows. The icon rail shows every page.
          return collapsed || !group.label ? (
            <div key={key} role={group.label ? 'group' : undefined} aria-label={group.label} className="flex flex-col gap-0.5">
              {group.items.map((it) => (
                <NavLink key={it.href} item={it} collapsed={collapsed} active={isActive(it.href)} />
              ))}
            </div>
          ) : (
            <NavSection key={key} label={group.label} icon={<Icon name={group.icon ?? group.items[0]?.icon ?? 'grid'} size={20} />} open={isOpen(group.label)} onToggle={() => toggleSection(group.label ?? '')}>
              {group.items.map((it) => (
                <NavDotLink key={it.href} href={it.href} label={it.label} active={isActive(it.href)} />
              ))}
            </NavSection>
          );
        })}
      </div>
      <div className="mt-auto flex flex-none flex-col gap-2.5 border-t border-white/15 pt-3">
        <ThemeSwitcher compact={collapsed} inverse />
        {guest && collapsed ? (
          <Link href={guest.signInHref} title={guest.t.signIn} className={cn('flex size-10 items-center justify-center self-center rounded-xl text-white/70 hover:bg-white/10 hover:text-white', onNav)}>
            <Icon name="logout" size={18} className="-scale-x-100 rtl:scale-x-100" />
            <span className="sr-only">{guest.t.signIn}</span>
          </Link>
        ) : guest ? (
          <Card size="sm" className="rounded-2xl bg-white/10 text-white shadow-none ring-0">
            <CardContent className="flex flex-col gap-2.5">
              <strong className="text-sm font-semibold">{guest.t.keepTitle}</strong>
              <span className="text-[13px] leading-normal text-white/75">{guest.t.keepBody}</span>
              <Link href={guest.signUpHref} className={cn('flex h-[38px] items-center justify-center gap-2 rounded-[10px] bg-white text-sm font-medium text-hero hover:bg-white/90 [&_svg]:size-4', onNav)}>
                <UserPlus aria-hidden="true" />
                {guest.t.createAccount}
              </Link>
              <Link href={guest.signInHref} className={cn(buttonVariants({ variant: 'link' }), 'text-white', onNav)}>
                <LogIn className="rtl:-scale-x-100" aria-hidden="true" />
                {guest.t.signIn}
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className={cn('flex gap-1', collapsed && 'flex-col')}>
          {/* Settings shares the Sign out row so the nav above keeps its height. */}
          {nav.settings ? (
            <Link
              href={nav.settings.href}
              aria-current={path === nav.settings.href ? 'page' : undefined}
              aria-label={nav.settings.label}
              title={nav.settings.label}
              className={cn(
                'flex size-9 flex-none items-center justify-center rounded-xl focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none',
                collapsed && 'self-center',
                path === nav.settings.href ? 'bg-white/15 text-white' : 'text-white/65 hover:bg-white/10 hover:text-white',
                onNav,
              )}
            >
              <Icon name={nav.settings.icon} size={18} />
            </Link>
          ) : null}
          <form action={logoutAction} onSubmit={resetChat} className="min-w-0 flex-1 -order-1">
            <input type="hidden" name="lang" value={lang} />
            <Button type="submit" variant="ghost" className={cn('h-9 w-full gap-2.5 rounded-xl px-3 text-sm font-normal text-white/65 hover:bg-white/10 hover:text-white', onNav, collapsed ? 'justify-center' : 'justify-start')}>
              <Icon name="logout" size={18} className="rtl:-scale-x-100" />
              {collapsed ? <span className="sr-only">{t.signOut}</span> : t.signOut}
            </Button>
          </form>
          </div>
        )}
      </div>
    </nav>
  );

  // Warm paper design: a cream workspace with a warm border.
  const lgPanel = 'bg-[#FBF8F2] lg:rounded-[var(--radius-panel)] lg:border lg:border-[#EFE6D4] dark:border-panel-line dark:bg-panel';

  return (
    // Guests and students may keep lesson notes; staff never see them.
    <NotesAllowedContext.Provider value={!user || user.role === 'student'}>
    <div className="flex h-dvh flex-col overflow-hidden bg-page lg:p-3.5">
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
          className="w-72 gap-0 border-0 bg-hero p-0 lg:hidden"
          onClick={(e) => {
            if ((e.target as Element).closest('a')) setDrawer(false);
          }}
        >
          <SheetTitle className="sr-only">{t.shell.menu}</SheetTitle>
          {navPanel(false)}
        </SheetContent>
      </Sheet>

      <div ref={row} className="flex min-h-0 flex-1 gap-3.5">
        <aside className={cn('hidden flex-none overflow-hidden rounded-[var(--radius-panel)] lg:block', navCollapsed ? 'w-[68px]' : 'w-[18%] min-w-[252px]')}>{navPanel(navCollapsed)}</aside>

        {showChat ? (
          <>
            <section
              ref={chatEl}
              aria-label={t.shell.chatTab}
              className={cn(tab === 'chat' ? 'flex' : 'hidden', 'relative min-h-0 flex-1 flex-col overflow-hidden bg-chat lg:flex lg:min-w-[340px] lg:flex-none lg:basis-[32%] lg:rounded-[var(--radius-panel)] lg:shadow-chat')}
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
            'relative min-h-0 min-w-0 flex-1 flex-col overflow-hidden break-words lg:flex',
            lgPanel,
          )}
        >
          <div className="relative z-50 hidden shrink-0 items-center justify-end gap-2 px-6 pt-4 lg:flex">
            <LanguageSwitcher lang={lang} pathname={path} label={t.shell.language} />
            {guest ? <SignInLink href={guest.signInHref} label={guest.t.signIn} /> : null}
          </div>
          <div className={cn('min-h-0 min-w-0 flex-1', guest ? 'overflow-hidden' : 'overflow-x-hidden overflow-y-auto')}>{children}</div>
          {/* Covers the workspace (parts included), not the assistant. Height follows this panel. */}
          <div
            id="lesson-stage"
            className="absolute inset-0 z-[60] flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#FBF8F2] empty:hidden [&>*]:h-full [&>*]:min-h-0 dark:bg-panel"
          />
        </main>
      </div>
    </div>
    </NotesAllowedContext.Provider>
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

function NavLink({ item, collapsed, active }: { item: NavItem; collapsed: boolean; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      className={cn(
        'flex h-10 flex-none items-center justify-start gap-3 rounded-xl px-3 text-[15px] focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none',
        collapsed && 'justify-center px-0',
        active ? 'bg-white/15 font-medium text-white' : 'text-white/85 hover:bg-white/10 hover:text-white',
      )}
    >
      <Icon name={item.icon} size={20} />
      {collapsed ? <span className="sr-only">{item.label}</span> : <span className="truncate">{item.label}</span>}
    </Link>
  );
}
