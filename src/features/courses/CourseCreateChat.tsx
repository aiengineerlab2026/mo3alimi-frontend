'use client';

import { Languages } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/brand/Logo';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { Icon } from '@/features/shell/icons';
import type { Dictionary } from '@/i18n/get-dictionary';
import { LEVEL_KEYS, LevelSelect } from './AudienceFields';
import { bff } from './client-api';
import { applyCourseAnswer, EMPTY_COURSE, type CourseDraft, type CourseStep } from './course-create-flow';
import { errText } from './CourseForms';
import { courseSchema, recommendationSchema } from './types';

type T = Dictionary['courses'];
type ChatT = Dictionary['chat'];
interface Line {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  /** Inline controls under this question while it is the current step. */
  controls?: 'levels' | 'language';
}

/** Course creation as a conversation in the chat panel; ends on the new course with the section builder open. */
export function CourseCreateChat({ t, chat, lang }: { t: T; chat: ChatT; lang: 'ar' | 'en' }) {
  const router = useRouter();
  const c = t.cbuild;
  const [step, setStep] = useState<CourseStep>('title');
  const [draft, setDraft] = useState<CourseDraft>(EMPTY_COURSE);
  const [lines, setLines] = useState<Line[]>([{ id: 1, role: 'assistant', text: c.askTitle }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(2);
  const composer = useRef<HTMLTextAreaElement>(null);
  const push = (role: Line['role'], text: string, controls?: Line['controls']) => setLines((m) => [...m, { id: nextId.current++, role, text, controls }]);
  const langName = (l: 'ar' | 'en') => (l === 'ar' ? t.arabic : t.english);
  const levelOpts = (k: (typeof LEVEL_KEYS)[number]) => t.aud.opts[k] as Record<string, string>;

  const scroller = useStickChatToEnd(lines.length + (waiting ? 1 : 0));
  useEffect(() => {
    if (!busy) composer.current?.focus();
  }, [busy, step]);

  async function suggest(next: CourseDraft) {
    setBusy(true);
    setWaiting(c.creating);
    try {
      const r = await bff('/courses/audience-recommendation', recommendationSchema, {
        method: 'POST',
        body: { title: next.title, description: next.description, targetAudience: next.audience.targetAudience },
      });
      setDraft({ ...next, audience: { ...next.audience, difficulty: r.difficulty, vocabulary: r.vocabulary, depth: r.depth, style: r.style }, language: r.language });
      push('assistant', c.levels, 'levels');
    } catch {
      push('assistant', c.levelsFailed, 'levels');
    } finally {
      setWaiting(null);
      setBusy(false);
    }
  }

  async function create(next: CourseDraft) {
    setBusy(true);
    setWaiting(c.creating);
    setError(null);
    try {
      const course = await bff('/courses', courseSchema, { method: 'POST', body: { title: next.title, description: next.description, language: next.language, audience: next.audience } });
      router.push(`/${lang}/teacher/courses/${course.id}?build=1`);
    } catch (e) {
      setError(errText(t, e));
      push('assistant', c.failed);
      setBusy(false);
    } finally {
      setWaiting(null);
    }
  }

  /** The user's bubble for an answer; skipped optional steps and confirmations get a readable label. */
  function echo(s: CourseStep, text: string, d: CourseDraft) {
    if (s === 'levels') return LEVEL_KEYS.map((k) => (d.audience[k] ? levelOpts(k)[d.audience[k]] : t.aud.aiDecides)).join(' · ');
    if (s === 'language') return d.language ? langName(d.language) : text;
    return text || c.skipped;
  }

  async function answer(raw: string) {
    if (busy) return;
    if (step === 'done') {
      await create(draft); // retry after a failure
      return;
    }
    const text = raw.trim();
    const result = applyCourseAnswer(step, text, draft);
    setInput('');
    if (!result.ok) {
      if (text) push('user', text);
      push('assistant', result.reason === 'title' ? c.needTitle : result.reason === 'audience' ? c.needAudience : c.needLanguage);
      return;
    }
    push('user', echo(step, text, result.draft));
    setDraft(result.draft);
    setStep(result.step);
    switch (result.step) {
      case 'description':
        push('assistant', c.askDescription);
        break;
      case 'audience':
        push('assistant', c.askAudience);
        break;
      case 'levels':
        await suggest(result.draft);
        break;
      case 'language':
        push('assistant', result.draft.language ? c.askLanguageClear.replace('{language}', langName(result.draft.language)) : c.askLanguageUnclear, 'language');
        break;
      case 'prerequisites':
        push('assistant', c.askPrerequisites);
        break;
      case 'priorKnowledge':
        push('assistant', c.askPriorKnowledge);
        break;
      case 'done':
        await create(result.draft);
        break;
      default:
        break;
    }
  }

  const placeholder = { title: c.titlePh, description: c.descriptionPh, audience: c.audiencePh, levels: c.levelsPh, language: c.languagePh, prerequisites: c.prerequisitesPh, priorKnowledge: c.priorKnowledgePh, done: '' }[step];
  // Optional steps and confirmations may be sent empty.
  const canSendEmpty = step !== 'title' && step !== 'audience' && !(step === 'language' && !draft.language);
  const lastId = lines.at(-1)?.id;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none items-center px-4 pt-3 pb-1">
        <Logo size="sm" iconOnly />
      </header>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-8" aria-live="polite">
        <div className="flex flex-col gap-4">
          {lines.map((m) =>
            m.role === 'user' ? (
              <p key={m.id} className="m3-prose max-w-[85%] self-end whitespace-pre-wrap rounded-[16px_16px_4px_16px] bg-line-soft px-3.5 py-2.5 text-[15px] rtl:rounded-[16px_16px_16px_4px]" dir="auto">
                {m.text}
              </p>
            ) : (
              <div key={m.id} className="flex gap-2">
                <Avatar className="mt-0.5 size-7 rounded-lg after:rounded-lg">
                  <AvatarFallback className="rounded-lg bg-brand text-white">
                    <Icon name="spark" size={15} />
                  </AvatarFallback>
                </Avatar>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <p className="text-sm font-semibold">{chat.assistant}</p>
                  <p className="m3-prose text-[15px] whitespace-pre-wrap">{m.text}</p>
                  {/* Controls only while their question is the latest message. */}
                  {m.id === lastId && m.controls === 'levels' && step === 'levels' ? (
                    <div className="grid gap-3 rounded-xl border border-line bg-panel p-3 sm:grid-cols-2">
                      {LEVEL_KEYS.map((k) => (
                        <LevelSelect key={k} t={t} k={k} id={`cc-${k}`} value={draft.audience[k]} disabled={busy} onChange={(v) => setDraft((d) => ({ ...d, audience: { ...d.audience, [k]: v ?? null } }))} />
                      ))}
                    </div>
                  ) : null}
                  {m.id === lastId && m.controls === 'language' && step === 'language' ? (
                    <div className="flex flex-wrap gap-2">
                      {(['ar', 'en'] as const).map((l) => (
                        <Button key={l} type="button" variant={draft.language === l ? 'default' : 'outline'} size="sm" disabled={busy} onClick={() => void answer(langName(l))} className="rounded-full">
                          <Languages aria-hidden="true" />
                          {langName(l)}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ),
          )}
          {waiting ? <ThinkingStatus label={waiting} /> : null}
        </div>
        {error ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void answer(input);
        }}
        className="m-3 mt-1 cursor-text rounded-[18px] border-[1.5px] border-input bg-panel p-2 shadow-brand transition-shadow focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/30"
      >
        <label className="sr-only" htmlFor="m3-course-composer">
          {placeholder}
        </label>
        <Textarea
          id="m3-course-composer"
          ref={composer}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) =>
            submitOnEnter(e, () => {
              void answer(input);
            })
          }
          enterKeyHint="send"
          rows={2}
          maxLength={2000}
          disabled={busy}
          placeholder={placeholder}
          className="max-h-[300px] min-h-0 resize-none overflow-y-auto border-0 bg-transparent px-2 py-1 text-[15px] shadow-none outline-none placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent"
        />
        <div className="flex items-center justify-end">
          <Button type="submit" size="icon-lg" disabled={busy || (!canSendEmpty && !input.trim())} aria-label={chat.send} className="rounded-full disabled:opacity-40">
            <Icon name="send" size={18} />
          </Button>
        </div>
      </form>
    </div>
  );
}
