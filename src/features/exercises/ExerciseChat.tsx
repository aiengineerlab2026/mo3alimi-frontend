'use client';

import { ArrowLeft, Check, CircleDot, SkipForward, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Logo } from '@/components/brand/Logo';
import { ChatMessage } from '@/components/chat-message';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { bff, ClientApiError } from '@/features/courses/client-api';
import { Icon } from '@/features/shell/icons';
import type { Dictionary } from '@/i18n/get-dictionary';
import { learnerExerciseSchema, percent, type LearnerExercise } from './schemas';

type T = Dictionary['exercises'];

// The chat panel owns the exercise; the main panel mirrors its latest state.
let shared: LearnerExercise | null = null;
const listeners = new Set<() => void>();
const publish = (v: LearnerExercise | null) => {
  shared = v;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
export const useExerciseView = () => useSyncExternalStore(subscribe, () => shared, () => null);

const isChoice = (q: { options: unknown[] | null }) => !!q.options?.length;

function Bubble({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <ChatMessage from="assistant" name={name} bubble={false}>
      <div className="m3-prose w-full rounded-2xl rounded-se-sm border border-line bg-white px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap dark:bg-panel">{children}</div>
    </ChatMessage>
  );
}

/** The learner's exercise as a chat: one question at a time, feedback after each answer, resumed where they stopped. */
export function ExerciseChat({ t, chat, lang, assignmentId }: { t: T; chat: Dictionary['chat']; lang: string; assignmentId: string }) {
  const router = useRouter();
  const [view, setView] = useState<LearnerExercise | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const show = (v: LearnerExercise) => (setView(v), publish(v));
  const fail = (e: unknown) => setError((e instanceof ClientApiError ? (t.errors as Record<string, string>)[e.code] : undefined) ?? t.failed);

  useEffect(() => {
    window.dispatchEvent(new Event('m3:show-chat'));
    bff(`/exercise-assignments/${assignmentId}/open`, learnerExerciseSchema).then(show, fail);
    return () => publish(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opens once per assignment (keyed by the layout)
  }, [assignmentId]);
  const scroller = useStickChatToEnd(`${view?.answered.length ?? 0}|${pending ? 1 : 0}`);
  useEffect(() => {
    if (!pending) composer.current?.focus();
  }, [pending, view?.currentIndex]);

  async function send(body: { answer?: string; skip?: boolean }, echo: string) {
    if (!view?.current || pending) return;
    setPending(echo);
    setError(null);
    setInput('');
    try {
      show(await bff(`/exercise-assignments/${assignmentId}/answers`, learnerExerciseSchema, { method: 'POST', body: { position: view.current.position, ...body } }));
    } catch (e) {
      fail(e);
      // Out of step (another tab answered): reload the real state.
      if (e instanceof ClientApiError && e.code === 'STALE_ANSWER') await bff(`/exercise-assignments/${assignmentId}/open`, learnerExerciseSchema).then(show, () => undefined);
    } finally {
      setPending(null);
    }
  }

  const q = view?.current ?? null;
  const total = view?.total ?? 0;
  const label = (n: number) => t.questionOf.replace('{n}', String(n + 1)).replace('{total}', String(total));
  const score = percent(view?.score ?? null);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none items-center gap-2 px-4 pt-3 pb-1">
        <Logo size="sm" iconOnly />
        <span className="min-w-0 flex-1 truncate text-sm font-medium" dir="auto">
          {view?.title}
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={() => router.push(`/${lang}/exercises`)}>
          <ArrowLeft className="rtl:-scale-x-100" aria-hidden="true" />
          {t.exit}
        </Button>
      </header>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-8" aria-live="polite">
        <div className="flex flex-col gap-4">
          {view ? <Bubble name={chat.assistant}>{t.hello.replace('{total}', String(total))}</Bubble> : <ThinkingStatus label={chat.assistant} />}
          {view?.answered.map((a) => {
            const chosen = a.options?.find((o) => o.id === a.answer)?.text;
            const right = isChoice(a) ? a.answer === a.correctOptionId : a.score >= 0.75;
            return (
              <div key={a.position} className="flex flex-col gap-4">
                <Bubble name={chat.assistant}>
                  <span className="block text-xs text-subtle">{label(a.position)}</span>
                  <span dir="auto">{a.prompt}</span>
                </Bubble>
                <ChatMessage from="user" className="whitespace-pre-wrap">
                  <span dir="auto">{a.skipped ? t.skipQuestion : (chosen ?? a.answer)}</span>
                </ChatMessage>
                <Bubble name={chat.assistant}>
                  <span className={`flex items-center gap-1.5 font-medium ${a.skipped ? 'text-subtle' : right ? 'text-success' : 'text-danger'}`}>
                    {a.skipped ? <SkipForward className="size-4 rtl:-scale-x-100" aria-hidden="true" /> : right ? <Check className="size-4" aria-hidden="true" /> : <X className="size-4" aria-hidden="true" />}
                    {a.skipped ? t.skippedNote : right ? t.right : t.wrong}
                    {!isChoice(a) && !a.skipped ? <span className="tabular-nums">({t.score.replace('{p}', String(Math.round(a.score * 100)))})</span> : null}
                  </span>
                  {isChoice(a) && !right && a.correctOptionId ? (
                    <span className="block" dir="auto">
                      {t.correct}: {a.options?.find((o) => o.id === a.correctOptionId)?.text}
                    </span>
                  ) : null}
                  {a.feedback ? (
                    <span className="block" dir="auto">
                      {a.feedback}
                    </span>
                  ) : null}
                </Bubble>
              </div>
            );
          })}
          {q ? (
            <Bubble name={chat.assistant}>
              <span className="block text-xs text-subtle">{label(q.position)}</span>
              <span dir="auto">{q.prompt}</span>
            </Bubble>
          ) : null}
          {q && isChoice(q) && !pending ? (
            <div className="flex flex-col items-start gap-2 ps-10">
              {q.options?.map((o) => (
                <Button key={o.id} type="button" variant="outline" className="h-auto min-h-9 max-w-full rounded-2xl text-start whitespace-normal" onClick={() => void send({ answer: o.id }, o.text)}>
                  <CircleDot aria-hidden="true" />
                  <span dir="auto">{o.text}</span>
                </Button>
              ))}
            </div>
          ) : null}
          {pending ? (
            <>
              <ChatMessage from="user" className="whitespace-pre-wrap">
                <span dir="auto">{pending}</span>
              </ChatMessage>
              <ThinkingStatus label={t.checking} />
            </>
          ) : null}
          {view?.status === 'completed' ? <Bubble name={chat.assistant}>{t.done.replace('{p}', String(score ?? 0))}</Bubble> : null}
        </div>
        {error ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
      {q && !pending ? (
        <div className="flex px-4">
          <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => void send({ skip: true }, t.skipQuestion)}>
            <SkipForward className="rtl:-scale-x-100" aria-hidden="true" />
            {t.skipQuestion}
          </Button>
        </div>
      ) : null}
      {q && !isChoice(q) ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim()) void send({ answer: input.trim() }, input.trim());
          }}
          className="m-3 mt-1 cursor-text rounded-[18px] border-[1.5px] border-input bg-panel p-2 shadow-brand transition-shadow focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/30"
        >
          <label className="sr-only" htmlFor="m3-exercise-answer">
            {t.answerPh}
          </label>
          <Textarea
            id="m3-exercise-answer"
            ref={composer}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => submitOnEnter(e, () => input.trim() && void send({ answer: input.trim() }, input.trim()))}
            enterKeyHint="send"
            rows={q.type === 'essay' ? 4 : 2}
            maxLength={4000}
            disabled={!!pending}
            placeholder={t.answerPh}
            className="max-h-[300px] min-h-0 resize-none overflow-y-auto border-0 bg-transparent px-2 py-1 text-[15px] shadow-none outline-none placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent"
          />
          <div className="flex items-center justify-end">
            <Button type="submit" size="icon-lg" disabled={!!pending || !input.trim()} aria-label={t.send} className="rounded-full disabled:opacity-40">
              <Icon name="send" size={18} />
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

/** Main panel beside the exercise chat: what it is about and how far the learner got. */
export function ExerciseProgress({ t }: { t: T }) {
  const view = useExerciseView();
  if (!view) return null;
  const done = view.answered.length;
  const score = percent(view.score);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight" dir="auto">
          {view.title}
        </h1>
        <p className="text-sm text-subtle" dir="auto">
          {view.courseTitle}
        </p>
      </div>
      <section aria-labelledby="ex-progress" className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card dark:bg-panel">
        <h2 id="ex-progress" className="font-semibold">
          {t.progressTitle}
        </h2>
        <div className="flex justify-between text-sm text-ink-muted">
          <span>{t.progressStatus[view.status]}</span>
          <span className="tabular-nums">{score === null ? t.answered.replace('{n}', String(done)).replace('{total}', String(view.total)) : t.score.replace('{p}', String(score))}</span>
        </div>
        <progress value={done} max={view.total || 1} className="h-1.5 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-line-soft [&::-webkit-progress-value]:bg-brand [&::-moz-progress-bar]:bg-brand">
          {done}/{view.total}
        </progress>
        <ol className="flex flex-wrap gap-1.5" aria-label={t.questions}>
          {Array.from({ length: view.total }, (_, i) => {
            const a = view.answered.find((x) => x.position === i);
            const tone = !a ? (i === view.currentIndex ? 'border-brand text-brand' : 'border-line text-subtle') : a.skipped ? 'border-line bg-field text-subtle' : a.score >= 0.75 ? 'border-success bg-success-soft text-success' : 'border-danger/40 bg-danger/10 text-danger';
            return (
              <li key={i} className={`flex size-8 items-center justify-center rounded-full border text-sm tabular-nums ${tone}`}>
                {i + 1}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
