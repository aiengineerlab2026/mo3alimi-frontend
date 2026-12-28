'use client';

import { BarChart3, BookmarkPlus, FileText, Image as ImageIcon, Layers, Plus, StickyNote, Trash2, Workflow, X, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import type { Dictionary } from '@/i18n/get-dictionary';
import type { NoteItem } from './types';
import { isSafeSvg } from './download-material';
import { Markdown } from './Markdown';
import { addTypedLessonNote, closeLessonNotes, clearLessonNoteNotice, openLessonNotes, removeLessonNoteItem, setLessonNoteText, useLessonNotes } from './lesson-notes';
import { useNotesAllowed } from '@/lib/notes-allowed';

type T = Dictionary['courses']['notes'];

/** Sticky-note colour per clip kind: yellow for typed notes, blue for parts, purple for visuals. */
const STICKY: Record<NoteItem['kind'], { paper: string; pill: string; icon: LucideIcon }> = {
  note: { paper: 'border-[#F3DFA6] bg-[#FFF4D6] dark:border-amber/30 dark:bg-amber/10', pill: 'bg-amber', icon: StickyNote },
  part: { paper: 'border-[#C9D8F6] bg-[#E9F0FD] dark:border-brand/30 dark:bg-brand/10', pill: 'bg-brand', icon: Layers },
  diagram: { paper: 'border-[#DCD0F5] bg-[#F3EEFC] dark:border-violet/40 dark:bg-violet/15', pill: 'bg-[#7C5CD6]', icon: Workflow },
  chart: { paper: 'border-[#DCD0F5] bg-[#F3EEFC] dark:border-violet/40 dark:bg-violet/15', pill: 'bg-[#7C5CD6]', icon: BarChart3 },
  image: { paper: 'border-[#C6E6D5] bg-success-soft dark:border-success/30 dark:bg-success/10', pill: 'bg-success', icon: ImageIcon },
  page: { paper: 'border-[#C6E6D5] bg-success-soft dark:border-success/30 dark:bg-success/10', pill: 'bg-success', icon: FileText },
};
const TILT = ['-rotate-[1.2deg]', 'rotate-1', 'rotate-[0.8deg]', '-rotate-[0.8deg]'];

/** Floating notes control for the lesson workspace: opens a private notebook for this lesson. */
export function LessonNotes({ t }: { t: T }) {
  return useNotesAllowed() ? <Notes t={t} /> : null;
}

function Notes({ t }: { t: T }) {
  const { notes, notice, open } = useLessonNotes();
  const [draft, setDraft] = useState<string | null>(null);
  const titleId = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const text = draft ?? notes.text;
  const add = () => {
    addTypedLessonNote(text, t.added);
    setDraft('');
  };
  const close = useCallback(() => {
    if (text !== notes.text) setLessonNoteText(text);
    setDraft(null);
    closeLessonNotes();
  }, [text, notes.text]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);
  useEffect(() => {
    if (!notice) return;
    const h = window.setTimeout(() => clearLessonNoteNotice(), 2000);
    return () => window.clearTimeout(h);
  }, [notice]);

  return (
    <>
      {notice ? (
        <p role="status" className="sr-only">
          {notice}
        </p>
      ) : null}
      {/* The design system's full-screen overlay; a click on it closes the notes. */}
      {open ? <div aria-hidden="true" onClick={close} className="fixed inset-0 z-40 bg-overlay" /> : null}
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="absolute inset-3 z-50 flex min-h-0 flex-col gap-3.5 rounded-3xl border border-[#EFE6D4] bg-[#FFFDF8] p-5 shadow-card dark:border-line dark:bg-panel"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-soft text-amber dark:bg-amber/15">
              <StickyNote className="size-[18px]" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <h2 id={titleId} className="text-lg font-semibold">
                {t.title}
              </h2>
              <span className="text-xs text-ink-muted">{notes.items.length === 1 ? t.countOne : t.count.replace('{count}', String(notes.items.length))}</span>
            </div>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={t.close} title={t.close} onClick={close} className="rounded-lg">
              <X aria-hidden="true" />
            </Button>
          </div>
          <div className="flex flex-col gap-2.5 rounded-2xl border-[1.5px] border-line bg-white px-3.5 py-3 dark:bg-surface">
            <Textarea
              ref={inputRef}
              autoFocus
              name="lesson-note"
              autoComplete="off"
              value={text}
              maxLength={20_000}
              rows={2}
              placeholder={t.textPh}
              aria-label={t.textPh}
              aria-describedby={hintId}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => submitOnEnter(e, add)}
              onBlur={() => {
                if (text !== notes.text) setLessonNoteText(text);
                setDraft(null);
              }}
              className="min-h-12 resize-none border-0 bg-transparent p-0 shadow-none focus-visible:ring-0 dark:bg-transparent"
            />
            <div className="flex items-center gap-2">
              <p id={hintId} className="min-w-0 flex-1 text-xs text-subtle">
                {t.hint}
              </p>
              <Button type="button" size="sm" disabled={!text.trim()} onMouseDown={(e) => e.preventDefault()} onClick={add} className="shrink-0 rounded-xl">
                <Plus aria-hidden="true" />
                {t.submit}
              </Button>
            </div>
          </div>
          <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-1 items-start gap-x-4 gap-y-5 overflow-y-auto px-1 pt-3 pb-2 sm:grid-cols-2">
            {notes.items.map((item, i) => {
              const look = STICKY[item.kind];
              const Icon = look.icon;
              return (
                <li
                  key={item.id}
                  className={cn(
                    'relative flex min-w-0 flex-col gap-2 rounded-[6px_6px_18px_6px] border px-3.5 pt-[18px] pb-3 shadow-[0_14px_22px_-16px_rgba(20,26,38,.45)] transition-transform hover:rotate-0 focus-within:rotate-0',
                    look.paper,
                    TILT[i % TILT.length],
                  )}
                >
                  <span aria-hidden="true" className={cn('absolute start-1/2 -top-2 h-4 w-14 -translate-x-1/2 border border-ink/10 bg-white/70 rtl:translate-x-1/2 dark:bg-white/20', i % 2 ? '-rotate-2' : 'rotate-2')} />
                  <div className="flex items-center gap-1.5">
                    <span className={cn('inline-flex h-[22px] items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium text-white', look.pill)}>
                      <Icon className="size-3" aria-hidden="true" />
                      {t.kind[item.kind]}
                    </span>
                    <span className="flex-1" />
                    <Button type="button" variant="ghost" size="icon-xs" aria-label={t.remove} title={t.remove} onClick={() => removeLessonNoteItem(item.id)} className="rounded-md text-danger hover:bg-white/60">
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                  {item.kind === 'note' && item.text === item.title ? null : (
                    <p className="text-sm font-semibold break-words" dir="auto">
                      {item.title}
                    </p>
                  )}
                  {item.svg && isSafeSvg(item.svg) ? (
                    // eslint-disable-next-line @next/next/no-img-element -- stored SVG shown as an image so scripts never run
                    <img
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.svg)}`}
                      alt=""
                      className="max-h-48 w-full rounded-lg bg-white object-contain"
                    />
                  ) : (
                    <div className="min-w-0 text-ink [&_.m3-prose]:text-[13px] [&_.m3-prose]:leading-relaxed" dir="auto">
                      <Markdown>{item.text}</Markdown>
                    </div>
                  )}
                </li>
              );
            })}
            <li className={notes.items.length ? '' : 'sm:col-span-2'}>
              <Button
                type="button"
                variant="ghost"
                onClick={() => inputRef.current?.focus()}
                className="flex h-auto min-h-30 w-full whitespace-normal font-normal hover:bg-transparent flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line text-sm text-ink-muted transition-colors hover:border-brand-line hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
              >
                <Plus className="size-[22px]" aria-hidden="true" />
                {notes.items.length ? t.newNote : t.empty}
              </Button>
            </li>
          </ul>
        </div>
      ) : (
        <Button
          type="button"
          aria-label={notes.items.length ? `${t.open} (${notes.items.length})` : t.open}
          title={t.open}
          aria-expanded={false}
          onClick={() => {
            setDraft(null);
            openLessonNotes();
          }}
          className="absolute end-3.5 bottom-3.5 z-30 h-[42px] gap-2 rounded-full bg-[#3A2E1E] px-3.5 text-[13.5px] font-normal text-white shadow-[0_14px_28px_-14px_rgba(10,20,50,.7)] hover:bg-[#4A3B27] dark:bg-[#0B0F17] dark:ring-1 dark:ring-white/10"
        >
          <StickyNote aria-hidden="true" />
          {t.open}
          {notes.items.length ? (
            <span aria-hidden="true" className="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber px-1.5 text-[11.5px] font-semibold text-ink">
              {notes.items.length}
            </span>
          ) : null}
        </Button>
      )}
    </>
  );
}

export function AddToNotesButton({ t, onClick, className }: { t: Pick<T, 'add'>; onClick: () => void; className?: string }) {
  if (!useNotesAllowed()) return null;
  return (
    <Button type="button" variant="ghost" size="icon-sm" aria-label={t.add} title={t.add} onClick={onClick} className={className}>
      <BookmarkPlus aria-hidden="true" />
    </Button>
  );
}
