'use client';

import { Check, ChevronDown, CircleCheck, GraduationCap, ListOrdered, LogOut, RefreshCw, RotateCcw, SkipForward } from 'lucide-react';
import { cn } from 'cn';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { Icon } from '@/features/shell/icons';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff } from './client-api';
import { playCompanion, setCompanion, setCompanionHighlight } from './companion-view';
import { readingOffset, spokenFromShown, wordEnd } from './lesson-text';
import { Markdown } from './Markdown';
import { useNarrator } from './narration';
import { learningSessionSchema, type LearningSession as Session } from './types';

type Msg = Session['messages'][number];
type Action = 'message' | 'understood' | 'again' | 'skip';

/**
 * Student-style lesson with the live tutor: one part at a time, free chat, narration and synced material.
 * Previews use the same engine as students; future parts and answer keys never reach the browser.
 * With `part`, only that part is previewed, from a clean session.
 */
export function LearningSession({
  t,
  sectionId,
  source,
  part,
  onExit,
  onWholeSection,
}: {
  t: Dictionary['learning'];
  sectionId: string;
  source: 'draft' | 'saved';
  part?: number;
  onExit: () => void;
  onWholeSection?: () => void;
}) {
  const [view, setView] = useState<Session | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [syllabusOpen, setSyllabusOpen] = useState(false);
  const [speaking, setSpeaking] = useState<{ id: string; chars: number; text: string } | null>(null);
  const { get } = useNarrator();
  // Latest request wins: an older response arriving late is ignored.
  const seq = useRef(0);
  const voice = useRef(0);
  const scroller = useStickChatToEnd((view?.messages.length ?? 0) + (pending ? 1 : 0) + (busy ? 1 : 0));

  const stopVoice = () => {
    voice.current += 1;
    get()?.stop();
    setSpeaking(null);
  };

  const narrate = async (msgs: Msg[], lang: 'ar' | 'en') => {
    const my = ++voice.current;
    const n = get();
    if (!n?.supported) return;
    for (const m of msgs) {
      if (voice.current !== my) return;
      const spoken = spokenFromShown(m.text);
      setSpeaking({ id: m.id, chars: 0, text: spoken });
      if (m.highlights) setCompanionHighlight({ nodes: m.highlights.nodes, edges: m.highlights.edges });
      await n.speak(spoken, { lang, rate: 1, onWord: (ci) => voice.current === my && setSpeaking({ id: m.id, chars: wordEnd(spoken, ci), text: spoken }) });
    }
    if (voice.current === my) setSpeaking(null);
  };

  /** New state from the server: show it, sync the material panel, and read out what the tutor just said. */
  const apply = (next: Session, before: Session | null) => {
    const known = new Set(before?.messages.map((m) => m.id));
    const fresh = next.messages.filter((m) => m.role === 'tutor' && !known.has(m.id));
    setView(next);
    const p = next.part;
    const samePart = before?.part && p && before.section.id === next.section.id && before.part.index === p.index;
    if (p && !samePart) {
      playCompanion({
        diagrams: next.diagrams,
        focus: p.diagramFocus?.diagramId ? { diagramId: p.diagramFocus.diagramId, nodes: p.diagramFocus.nodes, edges: p.diagramFocus.edges, cues: [] } : null,
        visuals: p.visuals,
        highlight: { nodes: p.diagramFocus?.nodes ?? [], edges: p.diagramFocus?.edges ?? [] },
      });
    }
    // On open, read the tutor's latest turn in full (e.g. the part and its check question), not the older history.
    const lastLearner = next.messages.findLastIndex((m) => m.role === 'learner');
    void narrate(before ? fresh : next.messages.slice(lastLearner + 1).filter((m) => m.role === 'tutor'), next.language);
  };

  useEffect(() => {
    let alive = true;
    const my = ++seq.current;
    bff('/learning-sessions', learningSessionSchema, { method: 'POST', body: { sectionId, source, ...(part === undefined ? {} : { part }) } }).then(
      (v) => {
        if (alive && seq.current === my) apply(v, null);
      },
      () => {
        if (alive && seq.current === my) setError(t.failed);
      },
    ).finally(() => {
      if (alive && seq.current === my) setBusy(false);
    });
    return () => {
      alive = false;
      voice.current += 1;
      get()?.stop();
      setCompanion(null);
    };
    // apply/narrate read refs and setters only; the session restarts when the section or source changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId, source, part]);

  const restart = async () => {
    if (!confirm(t.restartConfirm)) return;
    stopVoice();
    const my = ++seq.current;
    setBusy(true);
    setError(null);
    try {
      const v = await bff('/learning-sessions', learningSessionSchema, { method: 'POST', body: { sectionId, source, restart: true, ...(part === undefined ? {} : { part }) } });
      if (seq.current === my) apply(v, null);
    } catch {
      if (seq.current === my) setError(t.failed);
    } finally {
      if (seq.current === my) setBusy(false);
    }
  };

  const send = async (action: Action, text?: string) => {
    if (!view || busy || view.status !== 'active') return;
    // The learner is talking: the tutor stops.
    stopVoice();
    const my = ++seq.current;
    const before = view;
    setBusy(true);
    setError(null);
    setPending(text ?? null);
    try {
      const v = await bff(`/learning-sessions/${view.id}/turns`, learningSessionSchema, {
        method: 'POST',
        body: { turnId: crypto.randomUUID(), version: view.version, action, ...(text ? { text } : {}) },
      });
      if (seq.current === my) apply(v, before);
    } catch {
      if (seq.current !== my) return;
      setError(t.failed);
      if (action === 'message' && text) setInput(text);
      // A failed or stale turn may still have moved the session: resync.
      const v = await bff(`/learning-sessions/${before.id}`, learningSessionSchema).catch(() => null);
      if (v && seq.current === my) setView(v);
    } finally {
      if (seq.current === my) {
        setBusy(false);
        setPending(null);
      }
    }
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput('');
    void send('message', text.slice(0, 2000));
  };

  const exit = () => {
    stopVoice();
    setCompanion(null);
    onExit();
  };

  const p = view?.part;
  const progress =
    view && p
      ? t.progress
          .replace('{s}', String(view.section.index + 1))
          .replace('{sc}', String(view.section.count))
          .replace('{p}', String(p.index + 1))
          .replace('{pc}', String(p.total))
      : '';
  const active = view?.status === 'active';
  const here = view ? view.syllabus.findIndex((s) => s.id === view.section.id) : -1;
  /** Done = before the current part (whole-section sessions only; a single-part preview covers just its part). */
  const doneAt = (si: number, pi: number) =>
    view?.scope === 'section' && (si < here || (si === here && (!active || (p ? pi < p.index : false))));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none flex-col gap-2 px-4 pt-3 pb-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 flex-none items-center gap-1.5 rounded-full bg-violet-soft px-2.5 text-xs font-semibold text-violet">
            <GraduationCap className="size-3.5" aria-hidden="true" />
            {view?.scope === 'part' ? t.partBadge : t.badge}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold" dir="auto">
            {view?.section.title}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!view}
            aria-expanded={syllabusOpen}
            aria-controls="learning-syllabus"
            aria-label={t.syllabus}
            title={t.syllabus}
            onClick={() => setSyllabusOpen((o) => !o)}
            className={cn('rounded-lg', syllabusOpen && 'bg-brand-soft text-brand-strong')}
          >
            <ListOrdered aria-hidden="true" />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={t.restart} title={t.restart} onClick={() => void restart()} className="rounded-lg">
            <RotateCcw aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={exit} className="rounded-lg">
            <LogOut className="rtl:-scale-x-100" aria-hidden="true" />
            {t.exit}
          </Button>
        </div>
        {view && p ? (
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <progress
              value={p.index + 1}
              max={p.total}
              aria-label={progress}
              className="h-1.5 flex-1 appearance-none overflow-hidden rounded-full bg-line-soft [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-line-soft [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-brand"
            />
            <span className="flex-none">{progress}</span>
          </div>
        ) : null}
        {p && active ? (
          <p className="truncate text-xs font-medium text-ink-muted" dir="auto">
            {t.now.replace('{title}', p.title)}
          </p>
        ) : null}
        <p className="text-xs text-subtle">{t.previewNote}</p>
      </header>

      {syllabusOpen && view ? (
        // Own scroll area, capped, so the panel itself never scrolls.
        <nav id="learning-syllabus" aria-label={t.syllabus} className="mx-4 mb-2 max-h-[40%] flex-none overflow-y-auto rounded-xl border border-line bg-surface p-2">
          <ol className="flex flex-col gap-2">
            {view.syllabus.map((s, si) => (
              <li key={s.id}>
                <p className={cn('px-1 text-[13px] font-semibold', si === here ? 'text-ink' : 'text-ink-muted')} dir="auto">
                  {si + 1}. {s.title || t.untitled}
                </p>
                <ol className="mt-1 flex flex-col gap-0.5">
                  {s.parts.map((title, pi) => {
                    const current = si === here && active && p?.index === pi;
                    const done = doneAt(si, pi);
                    return (
                      <li
                        key={`${s.id}:${pi}`}
                        aria-current={current ? 'step' : undefined}
                        className={cn('flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px]', current ? 'bg-brand-soft font-semibold text-brand-strong' : done ? 'text-ink-muted' : 'text-subtle')}
                      >
                        {done ? (
                          <CircleCheck className="size-3.5 flex-none text-success" aria-label={t.done} />
                        ) : current ? (
                          <ChevronDown className="size-3.5 flex-none -rotate-90 rtl:rotate-90" aria-label={t.current} />
                        ) : (
                          <span className="w-3.5 flex-none" aria-hidden="true" />
                        )}
                        <span className="min-w-0 flex-1 truncate" dir="auto">
                          {title}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-6" aria-live="polite">
        <div className="flex flex-col gap-4">
          {view?.messages.map((m) =>
            m.role === 'learner' ? (
              <p key={m.id} className="m3-prose max-w-[85%] self-end rounded-[16px_16px_4px_16px] bg-line-soft px-3.5 py-2.5 text-[15px] whitespace-pre-wrap rtl:rounded-[16px_16px_16px_4px]" dir="auto">
                {m.text}
              </p>
            ) : (
              <div key={m.id} className="flex gap-2">
                <Avatar className="mt-0.5 size-7 rounded-lg after:rounded-lg">
                  <AvatarFallback className="rounded-lg bg-brand text-white">
                    <Icon name="spark" size={15} />
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1" dir="auto">
                  <Markdown readingAt={speaking?.id === m.id ? readingOffset(speaking.text, speaking.chars, m.text) : undefined}>{m.text}</Markdown>
                </div>
              </div>
            ),
          )}
          {pending ? (
            <p className="m3-prose max-w-[85%] self-end rounded-[16px_16px_4px_16px] bg-line-soft px-3.5 py-2.5 text-[15px] whitespace-pre-wrap opacity-70 rtl:rounded-[16px_16px_16px_4px]" dir="auto">
              {pending}
            </p>
          ) : null}
          {busy ? <ThinkingStatus label={t.thinking} /> : null}
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </div>

      {view ? (
        <div className="flex flex-none flex-col gap-2 px-3 pb-3">
          {active ? (
            <div className="flex flex-wrap gap-2">
              {p?.options?.map((o, j) => (
                <Button key={o.id} type="button" variant="outline" size="sm" disabled={busy} onClick={() => void send('message', `${String.fromCharCode(65 + j)}) ${o.text}`)} className="h-auto max-w-full rounded-full py-1.5 whitespace-normal">
                  <Check aria-hidden="true" />
                  <span className="min-w-0 text-start" dir="auto">
                    {String.fromCharCode(65 + j)} · {o.text}
                  </span>
                </Button>
              ))}
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void send('understood', t.understood)} className="rounded-full border border-brand-line bg-brand-soft text-brand-strong">
                <Check aria-hidden="true" />
                {t.understood}
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void send('again', t.again)} className="rounded-full border border-brand-line bg-brand-soft text-brand-strong">
                <RefreshCw aria-hidden="true" />
                {t.again}
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void send('skip', t.skip)} className="rounded-full border border-line text-ink-muted">
                <SkipForward className="rtl:-scale-x-100" aria-hidden="true" />
                {t.skip}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => void restart()} disabled={busy} className="rounded-xl">
                <RotateCcw aria-hidden="true" />
                {view.scope === 'part' ? t.partAgain : t.again2}
              </Button>
              {view.scope === 'part' && onWholeSection ? (
                <Button type="button" variant="outline" onClick={onWholeSection} disabled={busy} className="rounded-xl">
                  <GraduationCap aria-hidden="true" />
                  {t.wholeSection}
                </Button>
              ) : null}
            </div>
          )}
          <form onSubmit={submit} className="flex items-end gap-2 rounded-2xl border border-line bg-white p-2 shadow-card dark:bg-panel">
            <Textarea
              value={input}
              rows={1}
              maxLength={2000}
              disabled={!active}
              placeholder={t.inputPh}
              aria-label={t.inputPh}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => submitOnEnter(e, () => submit())}
              className="max-h-[200px] min-h-0 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-2 py-1 text-[15px] shadow-none outline-none placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent"
            />
            <Button type="submit" size="icon-lg" disabled={busy || !active || !input.trim()} aria-label={t.send} className="rounded-full disabled:opacity-40">
              <Icon name="send" size={18} />
            </Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
