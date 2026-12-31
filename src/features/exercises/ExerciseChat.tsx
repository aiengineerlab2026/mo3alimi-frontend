'use client';

import { ArrowLeft, BookOpenCheck, Check, CircleDot, CircleHelp, Lightbulb, MessageCircleQuestion, Send, Volume2, VolumeX, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Logo } from '@/components/brand/Logo';
import { ChatMessage } from '@/components/chat-message';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { bff, ClientApiError } from '@/features/courses/client-api';
import { useNarrator } from '@/features/courses/narration';
import { Icon } from '@/features/shell/icons';
import type { Dictionary } from '@/i18n/get-dictionary';
import { z } from 'zod';
import { learnerExerciseSchema, percent, type LearnerExercise } from './schemas';
import { Label } from '@/components/ui/label';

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
type Answered = LearnerExercise['answered'][number];
/** Right in the end (first try or with help): choices by the key, matching all pairs, written answers ≥ 75%. */
export const isRight = (a: Pick<Answered, 'type' | 'score' | 'skipped'>) => !a.skipped && (a.type === 'short_answer' || a.type === 'essay' ? a.score >= 0.75 : a.score >= 1);

function Bubble({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <ChatMessage from="assistant" name={name} bubble={false}>
      <div className="m3-prose w-full rounded-2xl rounded-se-sm border border-line bg-white px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap dark:bg-panel">{children}</div>
    </ChatMessage>
  );
}

/** What the learner answered, in words (matching: each left with the right they picked). */
function said(t: T, a: Answered) {
  if (a.skipped) return t.cantAnswer;
  if (a.type === 'matching') return (a.lefts ?? []).map((l, i) => `${l} → ${a.rights?.[a.matches?.[i] ?? -1] ?? '–'}`).join('\n');
  return a.options?.find((o) => o.id === a.answer)?.text ?? a.answer ?? '';
}

/** One select per left item; sent when the learner presses Check. */
function MatchingForm({ t, lefts, rights, onSend }: { t: T; lefts: string[]; rights: string[]; onSend: (m: number[], echo: string) => void }) {
  const [m, setM] = useState<number[]>(() => lefts.map(() => -1));
  return (
    <form
      className="ms-10 flex flex-col gap-2 rounded-2xl border border-line bg-white p-3 text-[14px] dark:bg-panel"
      onSubmit={(e) => {
        e.preventDefault();
        onSend(m, lefts.map((l, i) => `${l} → ${rights[m[i] ?? -1] ?? '–'}`).join('\n'));
      }}
    >
      {lefts.map((l, i) => (
        <Label key={i} className="font-normal leading-[inherit] text-[length:inherit] select-auto flex flex-wrap items-center gap-2">
          <span className="min-w-20 flex-1" dir="auto">
            {l}
          </span>
          <NativeSelect value={String(m[i] ?? -1)} onChange={(e) => setM((x) => x.map((v, j) => (j === i ? Number(e.target.value) : v)))} className="h-9 min-w-36 rounded-xl">
            <NativeSelectOption value="-1">{t.choose}</NativeSelectOption>
            {rights.map((r, k) => (
              <NativeSelectOption key={k} value={String(k)}>
                {r}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Label>
      ))}
      <Button type="submit" size="sm" className="self-start rounded-full" disabled={m.some((v) => v < 0)}>
        <Check aria-hidden="true" />
        {t.check}
      </Button>
    </form>
  );
}

/**
 * The learner's exercise as a chat: one question at a time. A wrong try gets a hint and another go; "I can't answer"
 * shows the answer explained. Questions, hints and feedback are read aloud (lesson voice or the device's), and the
 * exercise resumes where the learner stopped.
 */
/** `onExit`: played inside another chat (the finished lesson's), Exit goes back there instead of to the exercises list. */
export function ExerciseChat({ t, chat, lang, assignmentId, onExit }: { t: T; chat: Dictionary['chat']; lang: string; assignmentId: string; onExit?: () => void }) {
  const router = useRouter();
  const [view, setView] = useState<LearnerExercise | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aloud, setAloud] = useState(true);
  // ponytail: the side talk with the tutor lives in this tab only; the exercise progress itself is saved.
  const [talk, setTalk] = useState<{ position: number; from: 'user' | 'assistant'; text: string }[]>([]);
  const [asking, setAsking] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [askOpen, setAskOpen] = useState(false);
  const composer = useRef<HTMLTextAreaElement>(null);
  const lessonId = useRef<string | null>(null);
  const speechUrl = useCallback(() => `/api/v1/lessons/${lessonId.current ?? ''}/speech`, []);
  const { get } = useNarrator(speechUrl);
  const aloudRef = useRef(aloud);
  useEffect(() => {
    aloudRef.current = aloud;
  }, [aloud]);

  const [voicing, setVoicing] = useState(false);
  /**
   * Speaks `text` and resolves once the voice actually starts (its first word), so a message appears together with its
   * audio. Resolves at once when reading aloud is off, and on failure, the end of speech or after 10 s, so nothing hangs.
   */
  const voiced = (text: string, lang: 'ar' | 'en', server: boolean) =>
    new Promise<void>((resolve) => {
      const n = get();
      if (!text || !aloudRef.current || !n?.supported) {
        resolve();
        return;
      }
      setVoicing(true);
      let settled = false;
      const go = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        setVoicing(false);
        resolve();
      };
      const timer = setTimeout(go, 10_000);
      void n.speak(text, { lang, rate: 1, server, onWord: go }).finally(go);
    });

  /** Reads what changed: the result of the question just finished, a new hint, then the question now asked. */
  const speak = (prev: LearnerExercise | null, next: LearnerExercise) => {
    const done = next.answered.find((a) => !prev?.answered.some((p) => p.position === a.position));
    const parts = [
      done ? `${done.skipped ? t.revealedNote : isRight(done) ? t.right : t.wrong} ${done.feedback}` : '',
      next.current?.hint && next.current.tries !== prev?.current?.tries ? next.current.hint : '',
      next.current && next.current.position !== prev?.current?.position ? [next.current.intro ?? '', next.current.prompt, ...(next.current.options?.map((o) => o.text) ?? [])].join('. ') : '',
      next.status === 'completed' && prev?.status !== 'completed' ? t.done.replace('{p}', String(percent(next.score) ?? 0)) : '',
    ].filter(Boolean);
    return voiced(parts.join('\n'), next.language, next.voice === 'gemini' && Boolean(next.lessonId));
  };
  const viewRef = useRef<LearnerExercise | null>(null);
  /** Shows the new state once its voice starts (see `voiced`); until then the thinking status stays up. */
  const show = async (v: LearnerExercise) => {
    lessonId.current = v.lessonId;
    const prev = viewRef.current;
    viewRef.current = v;
    await speak(prev, v);
    setView(v);
    publish(v);
  };
  const fail = (e: unknown) => setError((e instanceof ClientApiError ? (t.errors as Record<string, string>)[e.code] : undefined) ?? t.failed);

  useEffect(() => {
    window.dispatchEvent(new Event('m3:show-chat'));
    bff(`/exercise-assignments/${assignmentId}/open`, learnerExerciseSchema, { method: 'POST' }).then(show, fail);
    return () => {
      get()?.stop();
      publish(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opens once per assignment (keyed by the layout)
  }, [assignmentId]);
  const scroller = useStickChatToEnd(`${view?.answered.length ?? 0}|${view?.current?.tries ?? 0}|${pending ? 1 : 0}|${talk.length}`);
  useEffect(() => {
    if (!pending) composer.current?.focus();
  }, [pending, view?.currentIndex, view?.current?.tries]);

  async function send(body: { answer?: string; matches?: number[]; skip?: boolean }, echo: string) {
    if (!view?.current || pending) return;
    get()?.stop();
    setPending(echo);
    setError(null);
    setInput('');
    try {
      await show(await bff(`/exercise-assignments/${assignmentId}/answers`, learnerExerciseSchema, { method: 'POST', body: { position: view.current.position, ...body } }));
    } catch (e) {
      fail(e);
      // Out of step (another tab answered): reload the real state.
      if (e instanceof ClientApiError && e.code === 'STALE_ANSWER') await bff(`/exercise-assignments/${assignmentId}/open`, learnerExerciseSchema, { method: 'POST' }).then(show, () => undefined);
    } finally {
      setPending(null);
    }
  }

  async function ask(text: string) {
    if (!view?.current || asking) return;
    const position = view.current.position;
    setAsking(text);
    setQuestion('');
    setError(null);
    setTalk((x) => [...x, { position, from: 'user', text }]);
    try {
      const { reply } = await bff(`/exercise-assignments/${assignmentId}/ask`, z.object({ reply: z.string() }), { method: 'POST', body: { position, text } });
      await voiced(reply, view.language, view.voice === 'gemini' && Boolean(view.lessonId));
      setTalk((x) => [...x, { position, from: 'assistant', text: reply }]);
    } catch (e) {
      fail(e);
    } finally {
      setAsking(null);
    }
  }

  const q = view?.current ?? null;
  const total = view?.total ?? 0;
  const label = (n: number) => t.questionOf.replace('{n}', String(n + 1)).replace('{total}', String(total));
  const score = percent(view?.score ?? null);
  const first = percent(view?.firstScore ?? null);
  const written = q && !isChoice(q) && q.type !== 'matching';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none items-center gap-2 px-4 pt-3 pb-1">
        <Logo size="sm" iconOnly />
        <span className="min-w-0 flex-1 truncate text-sm font-medium" dir="auto">
          {view?.title}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-pressed={aloud}
          aria-label={aloud ? t.muteVoice : t.readAloud}
          onClick={() => {
            if (aloud) get()?.stop();
            setAloud((x) => !x);
          }}
        >
          {aloud ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => (onExit ? onExit() : router.push(`/${lang}/exercises`))}>
          <ArrowLeft className="rtl:-scale-x-100" aria-hidden="true" />
          {t.exit}
        </Button>
      </header>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-8" aria-live="polite">
        <div className="flex flex-col gap-4">
          {view ? <Bubble name={chat.assistant}>{t.hello.replace('{total}', String(total))}</Bubble> : <ThinkingStatus label={chat.thinking} />}
          {view?.answered.map((a) => {
            const right = isRight(a);
            return (
              <div key={a.position} className="flex flex-col gap-4">
                <Bubble name={chat.assistant}>
                  <span className="block text-xs text-subtle">{label(a.position)}</span>
                  <span dir="auto">{a.prompt}</span>
                </Bubble>
                <ChatMessage from="user" className="whitespace-pre-wrap">
                  <span dir="auto">{said(t, a)}</span>
                </ChatMessage>
                <Bubble name={chat.assistant}>
                  <span className={`flex flex-wrap items-center gap-1.5 font-medium ${a.skipped ? 'text-subtle' : right ? 'text-success' : 'text-danger'}`}>
                    {a.skipped ? <BookOpenCheck className="size-4" aria-hidden="true" /> : right ? <Check className="size-4" aria-hidden="true" /> : <X className="size-4" aria-hidden="true" />}
                    {a.skipped ? t.revealedNote : right ? t.right : t.wrong}
                    {right && !a.firstCorrect ? <span className="text-xs font-normal text-subtle">({t.withHelp.replace('{n}', String(a.attempts))})</span> : null}
                    {a.type === 'short_answer' || a.type === 'essay' ? (!a.skipped ? <span className="tabular-nums">({t.score.replace('{p}', String(Math.round(a.score * 100)))})</span> : null) : null}
                  </span>
                  {a.type === 'matching' && !right && a.correctRights ? (
                    <span className="block" dir="auto">
                      {t.correct}: {(a.lefts ?? []).map((l, i) => `${l} → ${a.rights?.[a.correctRights?.[i] ?? -1] ?? ''}`).join('; ')}
                    </span>
                  ) : null}
                  {isChoice(a) && !right && !a.skipped && a.correctOptionId ? (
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
              {q.intro ? (
                <span className="mb-1.5 block" dir="auto">
                  {q.intro}
                </span>
              ) : null}
              <span className="block text-xs text-subtle">{label(q.position)}</span>
              <span className="font-medium" dir="auto">
                {q.prompt}
              </span>
            </Bubble>
          ) : null}
          {q
            ? talk
                .filter((m) => m.position === q.position)
                .map((m, i) =>
                  m.from === 'user' ? (
                    <ChatMessage key={i} from="user" className="whitespace-pre-wrap">
                      <span dir="auto">{m.text}</span>
                    </ChatMessage>
                  ) : (
                    <Bubble key={i} name={chat.assistant}>
                      <span dir="auto">{m.text}</span>
                    </Bubble>
                  ),
                )
            : null}
          {asking ? <ThinkingStatus label={chat.thinking} /> : null}
          {q?.hint ? (
            <Bubble name={chat.assistant}>
              <span className="flex items-start gap-1.5" dir="auto">
                <Lightbulb className="mt-0.5 size-4 flex-none text-amber" aria-hidden="true" />
                <span>{q.hint}</span>
              </span>
              <span className="block text-xs text-subtle">{t.triesLeft.replace('{n}', String(q.triesLeft))}</span>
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
          {q?.type === 'matching' && q.lefts && q.rights && !pending ? <MatchingForm key={`${q.position}-${q.tries}`} t={t} lefts={q.lefts} rights={q.rights} onSend={(m, echo) => void send({ matches: m }, echo)} /> : null}
          {pending ? (
            <>
              <ChatMessage from="user" className="whitespace-pre-wrap">
                <span dir="auto">{pending}</span>
              </ChatMessage>
              <ThinkingStatus label={voicing ? chat.thinking : t.checking} />
            </>
          ) : null}
          {view?.status === 'completed' ? (
            <Bubble name={chat.assistant}>
              {t.done.replace('{p}', String(score ?? 0))}
              {first !== null ? <span className="block text-xs text-subtle">{t.firstTryScore.replace('{p}', String(first))}</span> : null}
            </Bubble>
          ) : null}
        </div>
        {error ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
      {q && !pending ? (
        <div className="flex flex-col gap-2 px-4">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => void send({ skip: true }, t.cantAnswer)}>
              <CircleHelp aria-hidden="true" />
              {t.cantAnswer}
            </Button>
            <Button type="button" variant="outline" size="sm" className="rounded-full" aria-expanded={askOpen} onClick={() => setAskOpen((x) => !x)}>
              <MessageCircleQuestion aria-hidden="true" />
              {t.askTutor}
            </Button>
          </div>
          {askOpen ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (question.trim()) void ask(question.trim());
              }}
            >
              <Label className="font-normal leading-[inherit] text-[length:inherit] select-auto sr-only" htmlFor="m3-exercise-ask">
                {t.askPh}
              </Label>
              <Input id="m3-exercise-ask" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={1000} placeholder={t.askPh} disabled={!!asking} className="h-9 flex-1 rounded-full" />
              <Button type="submit" size="icon-sm" className="rounded-full" disabled={!!asking || !question.trim()} aria-label={t.send}>
                <Send className="rtl:-scale-x-100" aria-hidden="true" />
              </Button>
            </form>
          ) : null}
        </div>
      ) : null}
      {written ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim()) void send({ answer: input.trim() }, input.trim());
          }}
          className="m-3 mt-1 cursor-text rounded-[18px] border-[1.5px] border-input bg-panel p-2 shadow-brand transition-shadow focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/30"
        >
          <Label className="font-normal leading-[inherit] text-[length:inherit] select-auto sr-only" htmlFor="m3-exercise-answer">
            {t.answerPh}
          </Label>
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
            const tone = !a ? (i === view.currentIndex ? 'border-brand text-brand' : 'border-line text-subtle') : a.skipped ? 'border-line bg-field text-subtle' : isRight(a) ? 'border-success bg-success-soft text-success' : 'border-danger/40 bg-danger/10 text-danger';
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
