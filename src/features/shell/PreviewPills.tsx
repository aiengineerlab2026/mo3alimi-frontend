'use client';

import { ArrowLeft, Ellipsis, Plus, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { cn } from 'cn';
import { Button, buttonVariants } from '@/components/ui/button';

/** Extra actions above the chat composer (Add lesson, and lesson tools while creating or editing). */
/** Chips above the composer. `icon` defaults to a plus; `mirror` flips a directional icon in RTL. */
export function PreviewPills({ extras }: { extras?: { label: string; onClick: () => void; icon?: LucideIcon; mirror?: boolean; disabled?: boolean }[] }) {
  if (!extras?.length) return null;
  return (
    <div className="mx-3 mt-4 mb-2 flex flex-wrap gap-2">
      {extras.map((a) => (
        <Button variant="ghost"
          key={a.label}
          type="button"
          onClick={a.onClick}
          disabled={a.disabled}
          className="inline-flex h-auto max-w-full items-center gap-1.5 rounded-full border border-brand-line whitespace-normal bg-brand-soft px-3 py-1.5 text-sm font-medium text-brand-strong hover:bg-brand-soft/80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {a.icon ? <a.icon className={cn('size-3.5 flex-none', a.mirror && 'rtl:-scale-x-100')} aria-hidden="true" /> : <Plus className="size-3.5 flex-none" aria-hidden="true" />}
          <span className="truncate">{a.label}</span>
        </Button>
      ))}
    </div>
  );
}

export interface CardAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
}

export type LessonDraftBar = { unsaved: string; discard: string; more: string; busy: boolean; onDiscard: () => void };

export type LessonActions = { actions: CardAction[] };

/**
 * Chat header while a lesson is open (Chat header button design): course and lesson title, then an
 * "N unsaved" tag while a draft is open. Saving happens for the whole course (course save bar); Discard sits in the ··· menu.
 */
export function LessonChatHeader({ course, title, draft, back }: { course?: string; title: string; draft?: LessonDraftBar; /** Back to the course's lesson list. */ back?: { href: string; label: string } }) {
  const [menu, setMenu] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false);
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc);
    };
  }, [menu]);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      {back ? (
        <Link href={back.href} aria-label={back.label} title={back.label} className={buttonVariants({ variant: 'ghost', size: 'icon-sm', className: 'flex-none rounded-lg' })}>
          <ArrowLeft className="rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        {course ? (
          <span className="truncate text-xs text-ink-muted">
            <bdi>{course}</bdi>
          </span>
        ) : null}
        <strong className="truncate text-[15px] font-semibold">
          <bdi>{title}</bdi>
        </strong>
      </span>
      {draft ? (
        <span className="flex flex-none items-center gap-1.5">
          <span role="status" className="flex h-[30px] items-center gap-1.5 rounded-full bg-amber-soft px-2.5 text-[12.5px] font-medium whitespace-nowrap text-[#7A4E06]">
            <span className="size-2 flex-none rounded-full bg-amber" aria-hidden="true" />
            {draft.unsaved}
          </span>
          <span ref={box} className="relative">
            <Button type="button" variant="ghost" size="icon" aria-label={draft.more} title={draft.more} aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu((o) => !o)} className="size-[34px] rounded-[10px] text-ink-muted">
              <Ellipsis aria-hidden="true" />
            </Button>
            {menu ? (
              <span role="menu" className="absolute end-0 top-full z-30 mt-1 flex min-w-40 flex-col rounded-xl border border-line bg-white p-1 shadow-card dark:bg-panel">
                <Button
                  type="button"
                  role="menuitem"
                  variant="ghost"
                  size="sm"
                  disabled={draft.busy}
                  onClick={() => {
                    setMenu(false);
                    draft.onDiscard();
                  }}
                  className="justify-start rounded-lg text-danger hover:bg-danger-soft hover:text-danger"
                >
                  <X aria-hidden="true" />
                  {draft.discard}
                </Button>
              </span>
            ) : null}
          </span>
        </span>
      ) : null}
    </div>
  );
}

/** Lesson actions (Slash commands design): /command chips above the composer, filtered when its text starts with "/". */
export function LessonActionCard({ actions, empty }: LessonActions & { empty?: string }) {
  return (
    <div className="mx-3 mt-4 mb-2 flex flex-wrap gap-1.5">
        {actions.map((a) => (
          <Button variant="ghost"
            key={a.label}
            type="button"
            disabled={a.disabled}
            aria-pressed={a.pressed}
            onClick={a.onClick}
            className="inline-flex h-[30px] items-center gap-1.5 rounded-full border border-line bg-panel px-2.5 text-[12.5px] font-normal whitespace-nowrap text-ink hover:bg-field focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50 aria-pressed:border-brand-line aria-pressed:bg-brand-soft aria-pressed:text-brand-strong"
          >
            <a.icon className="size-[13px] flex-none" aria-hidden="true" />
            <span dir="auto">
              <span className="font-mono text-subtle" aria-hidden="true">
                /
              </span>
              {a.label}
            </span>
          </Button>
        ))}
        {empty ? <p className="px-1 py-1.5 text-[12.5px] text-subtle">{empty}</p> : null}
    </div>
  );
}
