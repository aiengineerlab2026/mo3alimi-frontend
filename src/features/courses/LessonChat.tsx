'use client';

import { CheckCircle2, ChevronRight, Lightbulb, Paperclip, Pause, Play, RotateCcw, Send, SkipForward, Sparkles, Volume2, VolumeX, X, XCircle } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { Dictionary } from '@/i18n/get-dictionary';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { collectsInput, fillSlots, isCollectPart, questionNeedsFiles, rememberAnswer } from './lesson-slots';
import { speakable, tokenize, wordEnd } from './lesson-text';
import { useNarrator, useVoices } from './narration';
import { previewStartIndex } from './preview-parts';
import { type Part } from './types';

type T = Dictionary['courses'];
type Tone = 'part' | 'correct' | 'incorrect' | 'expected' | 'done';
interface Msg {
  id: number;
  from: 'ai' | 'me';
  text: string;
  tone?: Tone;
  part?: number; // index of the part this bubble presents
  chip?: string;
  title?: string;
}
type Stage = 'idle' | 'reading' | 'answer' | 'next' | 'done';

const CHARS_PER_SECOND = 15; // reveal pace when the voice reports no word positions, or audio is off
const ACCEPT = '.pdf,.docx,.pptx,.txt';
const FILE_OK = /\.(pdf|docx|pptx|txt)$/i;
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 5;

/**
 * Preview of a section as the student will experience it: a chat in the assistant panel where the
 * AI reads each part aloud while its words appear. Runs entirely in the browser on the teacher's
 * own data and stores nothing, so it can't affect student progress or grades.
 * ponytail: answers are checked locally (MCQ) or compared by the teacher (open); the backend
 * teaching engine with AI evaluation replaces this for students in the next increment.
 */
export function LessonPreview({
  t,
  lang,
  sectionTitle,
  parts,
  startAt,
  playRef,
  onClose,
}: {
  t: T;
  lang: 'ar' | 'en';
  sectionTitle: string;
  parts: Part[];
  startAt?: number;
  playRef?: MutableRefObject<(() => void) | null>;
  onClose: () => void;
}) {
  // Opened by a click, so this initializer runs in the browser where the panel exists.
  const [stage] = useState(() => document.getElementById('lesson-stage'));
  useEffect(() => {
    window.dispatchEvent(new Event('m3:show-workspace'));
  }, []);
  const from = previewStartIndex(parts.length, startAt);
  const lesson = <Lesson t={t} lang={lang} sectionTitle={sectionTitle} parts={parts} startAt={from} playRef={playRef} onClose={onClose} />;
  if (!stage) return null;
  return createPortal(lesson, stage);
}

function Lesson({ t, lang, sectionTitle, parts, startAt, playRef, onClose }: { t: T; lang: 'ar' | 'en'; sectionTitle: string; parts: Part[]; startAt: number; playRef?: MutableRefObject<(() => void) | null>; onClose: () => void }) {
  const { get, supported } = useNarrator();
  const voices = useVoices(lang);
  const [voice, setVoice] = useState('');
  const [rate, setRate] = useState(1);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [reading, setReading] = useState<{ id: number; chars: number } | null>(null);
  const [stage, setStageState] = useState<Stage>('idle');
  const [current, setCurrent] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [answer, setAnswer] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);
  const slots = useRef<Record<string, string>>({});
  const [slotMap, setSlotMap] = useState<Record<string, string>>({});
  const token = useRef(0); // cancels an older reading when a new one starts
  const pausedRef = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const part = parts[current];
  const settings = useRef({ muted, voice, rate });
  useEffect(() => {
    settings.current = { muted, voice, rate };
  }, [muted, voice, rate]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, stage, reading?.chars]);
  useEffect(
    () => () => {
      token.current++;
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));

  /** Adds an AI bubble and reads it: speech where available, words revealed in step with it. */
  function say(msg: Omit<Msg, 'id' | 'from'>) {
    const id = nextId.current++;
    setMessages((m) => [...m, { ...msg, id, from: 'ai' }]);
    return read(id, msg.text);
  }

  function read(id: number, text: string) {
    const my = ++token.current;
    get()?.stop();
    let chars = 0;
    setReading({ id, chars: 0 });
    return new Promise<'ended' | 'cancelled'>((resolve) => {
      let ticker: ReturnType<typeof setInterval> | undefined = undefined;
      const finish = (r: 'ended' | 'cancelled') => {
        clearInterval(ticker);
        if (token.current !== my) return resolve('cancelled');
        if (r === 'ended') setReading(null);
        resolve(r);
      };
      const reveal = (n: number) => {
        chars = Math.min(text.length, Math.max(chars, n));
        setReading({ id, chars });
      };
      const revealLater = () => {
        ticker = setInterval(() => {
          if (token.current !== my) return finish('cancelled');
          if (pausedRef.current) return;
          reveal(chars + Math.max(1, Math.round((CHARS_PER_SECOND * settings.current.rate) / 12)));
          if (chars >= text.length) finish('ended');
        }, 83);
      };
      const { muted: m, voice: v, rate: r } = settings.current;
      const n = get();
      if (!m && n?.supported) {
        void n
          .speak(text, {
            lang,
            voiceURI: v || undefined,
            rate: r,
            onWord: (ci) => reveal(wordEnd(text, ci)),
          })
          .then((res) => {
            if (res === 'ended') {
              reveal(text.length);
              finish('ended');
            } else if (res === 'failed' && token.current === my) revealLater(); // no voice: still show the words
            else finish('cancelled');
          });
        return;
      }
      revealLater();
    });
  }

  async function present(i: number) {
    timers.current.forEach(clearTimeout);
    setAttempts(0);
    setAnswer('');
    setFiles([]);
    setFileError(null);
    const p = parts[i];
    if (!p) {
      setCurrent(parts.length);
      setStageState('reading');
      if ((await say({ text: t.completedBody, tone: 'done' })) === 'ended') setStageState('done');
      return;
    }
    setCurrent(i);
    setStageState('reading');
    const filled = (s: string) => fillSlots(s, slots.current);
    const isQ = collectsInput(p);
    const body = speakable(filled(p.narration.trim() || p.content));
    if (p.type === 'interactive_question') {
      if (body) {
        const intro = await say({ text: body, tone: 'part', part: i, chip: t.partType[p.type], title: filled(p.title) });
        if (intro !== 'ended') return;
      }
      const prompt = speakable(filled(p.question ?? p.title));
      const asked = await say({ text: prompt || filled(p.title), tone: 'part', part: i, chip: t.yourTurn, title: filled(p.title) });
      if (asked !== 'ended') return;
      setStageState('answer');
      return;
    }
    const text = isQ ? [body, speakable(filled(p.question ?? p.title))].filter(Boolean).join('\n\n') : body;
    const r = await say({ text: text || filled(p.title), tone: 'part', part: i, chip: t.partType[p.type], title: filled(p.title) });
    if (r !== 'ended') return;
    if (isQ) setStageState('answer');
    else if (p.interactionRequired) setStageState('next');
    else later(() => void present(i + 1), 700);
  }

  async function respond(text: string, correct: boolean | null) {
    if (!part) return;
    slots.current = rememberAnswer(slots.current, current, part.title, text);
    setSlotMap(slots.current);
    const filled = (s: string) => fillSlots(s, slots.current);
    setMessages((m) => [...m, { id: nextId.current++, from: 'me', text }]);
    setStageState('reading');
    if (isCollectPart(part)) {
      const ack = speakable(filled(part.correctFeedback || t.thanksInput));
      if ((await say({ text: ack, tone: 'correct' })) === 'ended') later(() => void present(current + 1), 500);
      return;
    }
    if (correct === null) {
      // Open answer: preview shows the expected answer for the teacher to compare.
      await say({ text: [part.expectedAnswer ?? '', part.rubric ?? ''].filter(Boolean).join('\n\n') || t.previewOpenNote, tone: 'expected', title: t.f.expectedAnswer });
      setStageState('next');
      return;
    }
    const n = attempts + 1;
    setAttempts(n);
    if (correct) {
      if ((await say({ text: speakable(filled(part.correctFeedback ?? t.correctMsg)), tone: 'correct' })) === 'ended') later(() => void present(current + 1), 900);
      return;
    }
    const out = n >= part.maxAttempts;
    const right = part.options?.find((o) => o.id === part.correctOptionId)?.text;
    const feedback = [speakable(filled(part.incorrectFeedback ?? t.incorrectMsg)), !out && part.hint ? `${t.hint}: ${speakable(filled(part.hint))}` : '', out && right ? `✓ ${right}` : ''].filter(Boolean).join('\n\n');
    if ((await say({ text: feedback, tone: 'incorrect' })) === 'ended') setStageState(out ? 'next' : 'answer');
  }

  const start = () => {
    slots.current = {};
    setSlotMap({});
    setMessages([]);
    setPaused(false);
    pausedRef.current = false;
    get()?.resume();
    void present(startAt);
  };
  useLayoutEffect(() => {
    if (!playRef) return;
    playRef.current = start;
    return () => {
      playRef.current = null;
    };
  });
  const togglePause = () => {
    const n = get();
    if (paused) n?.resume();
    else n?.pause();
    pausedRef.current = !paused;
    setPaused(!paused);
  };
  const replay = () => {
    const last = [...messages].reverse().find((m) => m.from === 'ai');
    if (!last) return;
    const back = stage;
    setStageState('reading');
    void read(last.id, last.text).then((r) => {
      if (r === 'ended') setStageState(back === 'reading' ? 'next' : back);
    });
  };
  const close = () => {
    token.current++;
    get()?.stop();
    onClose();
  };

  const isQuestion = !!part && collectsInput(part);
  const needsFiles = !!part && questionNeedsFiles(part);
  const done = Math.min(current, parts.length);

  const pickFiles = (list: FileList | null) => {
    if (!list?.length) return;
    setFileError(null);
    const next: File[] = [...files];
    for (const file of list) {
      if (next.length >= MAX_FILES) break;
      if (!FILE_OK.test(file.name) || file.size > MAX_BYTES) {
        setFileError(!FILE_OK.test(file.name) ? `${file.name} ${t.refs.badType}` : `${file.name} ${t.refs.tooLarge}`);
        continue;
      }
      next.push(file);
    }
    setFiles(next);
    if (fileRef.current) fileRef.current.value = '';
  };

  const submitAnswer = () => {
    const names = files.map((f) => f.name.replace(/[{}\n]/g, '')).join(', ');
    const text = [answer.trim(), names].filter(Boolean).join('\n');
    if (!text) return;
    void respond(text, null);
    setAnswer('');
    setFiles([]);
    setFileError(null);
  };
  const progress = parts.length ? Math.round((done / parts.length) * 100) : 0;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden" role="region" aria-label={`${t.preview}: ${sectionTitle}`}>
      <header className="flex flex-col gap-2 border-b border-line p-3">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 flex-none text-brand" aria-hidden="true" />
          <h2 className="min-w-0 flex-1 truncate font-semibold">{sectionTitle}</h2>
          <Button type="button" variant="ghost" size="icon-sm" onClick={close} aria-label={t.closePreview} title={t.closePreview}>
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-field" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
            <div className="h-full rounded-full bg-brand transition-[width]" ref={(el) => void (el && (el.style.width = `${progress}%`))} />
          </div>
          <span className="text-xs text-subtle">
            {t.partOf.replace('{n}', String(Math.min(done + 1, parts.length))).replace('{total}', String(parts.length))}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {stage === 'idle' || stage === 'done' ? (
            <Button type="button" size="sm" onClick={start} className="rounded-lg">
              {stage === 'idle' ? <Play aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}
              {stage === 'idle' ? t.start : t.restart}
            </Button>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={togglePause} className="rounded-lg" aria-pressed={paused}>
              {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              {paused ? t.resume : t.pause}
            </Button>
          )}
          <Button type="button" size="icon-sm" variant="ghost" disabled={!messages.length || paused} onClick={replay} aria-label={t.replay} title={t.replay}>
            <RotateCcw aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            onClick={() => {
              if (!muted) get()?.stop();
              setMuted((m) => !m);
            }}
            aria-label={muted ? t.unmute : t.mute}
            aria-pressed={muted}
            title={muted ? t.unmute : t.mute}
          >
            {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          </Button>
          {supported && voices.length ? (
            <NativeSelect aria-label={t.voice} value={voice} onChange={(e) => setVoice(e.target.value)} size="sm" className="max-w-36 rounded-lg">
              <NativeSelectOption value="">{t.defaultVoice}</NativeSelectOption>
              {voices.map((v) => (
                <NativeSelectOption key={v.uri} value={v.uri}>
                  {v.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : null}
          <NativeSelect aria-label={t.speed} value={String(rate)} onChange={(e) => setRate(Number(e.target.value))} size="sm" className="rounded-lg">
            {[0.75, 0.9, 1, 1.15].map((r) => (
              <NativeSelectOption key={r} value={String(r)}>
                {r}×
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        {!supported ? <p className="text-xs text-subtle">{t.ttsUnsupported}</p> : !voices.length ? <p className="text-xs text-subtle">{t.noVoice.replace('{lang}', lang === 'ar' ? t.arabic : t.english)}</p> : null}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-3" aria-live="polite">
        <p className="mb-3 rounded-lg bg-amber-soft px-3 py-2 text-xs text-[#7A4E06]">{t.previewNote}</p>
        {stage === 'idle' ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="font-medium">{parts[startAt]?.title ?? t.noParts}</p>
            {parts.length ? (
              <Button type="button" onClick={start} className="rounded-xl shadow-brand">
                <Play aria-hidden="true" />
                {t.start}
              </Button>
            ) : null}
          </div>
        ) : null}
        <ol className="flex flex-col gap-3">
          {messages.map((m) => (
            <Bubble key={m.id} msg={m} chars={reading?.id === m.id ? reading.chars : null} />
          ))}
        </ol>

        {stage === 'answer' && part?.type === 'multiple_choice' && part.options ? (
          <div className="mt-3 flex flex-col gap-2 ps-10">
            {part.options.map((o) => (
              <Button variant="ghost"
                key={o.id}
                type="button"
                onClick={() => void respond(o.text, o.id === part.correctOptionId)}
                className="h-auto justify-start rounded-xl border border-brand-line bg-white px-3 py-2.5 text-start text-[15px] font-normal whitespace-normal hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-brand"
              >
                {o.text}
              </Button>
            ))}
          </div>
        ) : null}
        <div ref={end} />
      </div>

      <footer className="border-t border-line p-3">
        {stage === 'answer' && isQuestion && part.type !== 'multiple_choice' ? (
          <form
            className="cursor-text rounded-[18px] border-[1.5px] border-input bg-panel p-2 shadow-brand transition-shadow focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/30"
            onSubmit={(e) => {
              e.preventDefault();
              submitAnswer();
            }}
          >
            {part.type === 'interactive_question' ? (
              <p className="px-2 pb-1 text-sm font-semibold">{fillSlots(part.question ?? part.title, slotMap)}</p>
            ) : null}
            <label htmlFor="lesson-answer" className="sr-only">
              {needsFiles ? t.build.attach : t.yourAnswer}
            </label>
            <Textarea
              id="lesson-answer"
              rows={2}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              onKeyDown={(e) => submitOnEnter(e, submitAnswer)}
              enterKeyHint="send"
              placeholder={needsFiles ? t.build.attach : t.yourAnswer}
              className="max-h-40 min-h-0 resize-none overflow-y-auto border-0 bg-transparent px-2 py-1 text-[15px] shadow-none outline-none placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none dark:bg-transparent"
            />
            {files.length ? (
              <ul className="flex flex-wrap gap-1.5 px-2 pb-1">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex max-w-full items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-xs text-brand">
                    <span className="truncate">{f.name}</span>
                    <Button variant="ghost"
                      type="button"
                      className="size-auto rounded-full p-0 hover:bg-white/60"
                      aria-label={t.refs.remove}
                      onClick={() => setFiles((all) => all.filter((_, j) => j !== i))}
                    >
                      <X className="size-3" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            {fileError ? <p className="px-2 pb-1 text-xs text-danger">{fileError}</p> : null}
            <div className="flex items-center justify-between gap-2 px-1">
              <input ref={fileRef} type="file" accept={ACCEPT} multiple className="sr-only" onChange={(e) => pickFiles(e.target.files)} />
              <Button type="button" variant="ghost" size="sm" onClick={() => fileRef.current?.click()} className="rounded-full">
                <Paperclip aria-hidden="true" />
                {t.build.attach}
              </Button>
              <Button type="submit" size="icon-lg" disabled={!answer.trim() && !files.length} aria-label={t.send} className="rounded-full disabled:opacity-40">
                <Send className="rtl:-scale-x-100" aria-hidden="true" />
              </Button>
            </div>
          </form>
        ) : stage === 'next' || (stage === 'answer' && part?.allowSkip) ? (
          <div className="flex justify-end gap-2">
            {stage === 'answer' ? (
              <Button type="button" variant="ghost" onClick={() => void present(current + 1)} className="rounded-xl">
                <SkipForward className="rtl:-scale-x-100" aria-hidden="true" />
                {t.skip}
              </Button>
            ) : (
              <Button type="button" onClick={() => void present(current + 1)} className="rounded-xl shadow-brand">
                {t.next}
                <ChevronRight className="rtl:-scale-x-100" aria-hidden="true" />
              </Button>
            )}
          </div>
        ) : (
          <p className="text-center text-xs text-subtle">{stage === 'reading' ? (paused ? t.resume : t.listening) : stage === 'done' ? t.completed : '\u00a0'}</p>
        )}
      </footer>
    </div>
  );
}

const TONE: Record<Tone, string> = {
  part: 'bg-white border-line',
  correct: 'bg-success-soft border-success/20 text-success',
  incorrect: 'bg-danger-soft border-danger/20 text-danger',
  expected: 'bg-amber-soft border-amber/40',
  done: 'bg-success-soft border-success/20 text-success',
};

/** A chat bubble whose text is revealed up to `chars` while it is being read; the current word is highlighted. */
function Bubble({ msg, chars }: { msg: Msg; chars: number | null }) {
  const tokens = useMemo(() => tokenize(msg.text), [msg.text]);
  if (msg.from === 'me')
    return (
      <li className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-ee-md bg-brand px-3.5 py-2 text-[15px] whitespace-pre-wrap text-white" dir="auto">
          {msg.text}
        </p>
      </li>
    );
  const visible = chars === null ? tokens : tokens.filter((tk) => tk.start < chars);
  const active = chars === null ? -1 : visible.findLastIndex((tk) => !tk.space);
  return (
    <li className="flex gap-2">
      <Avatar className="size-8 flex-none">
        <AvatarFallback className="bg-brand text-white">
          {msg.tone === 'correct' || msg.tone === 'done' ? <CheckCircle2 className="size-4" aria-hidden="true" /> : msg.tone === 'incorrect' ? <XCircle className="size-4" aria-hidden="true" /> : msg.tone === 'expected' ? <Lightbulb className="size-4" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />}
        </AvatarFallback>
      </Avatar>
      <div className={`min-w-0 flex-1 rounded-2xl rounded-ss-md border px-4 py-3 shadow-card ${TONE[msg.tone ?? 'part']}`}>
        {msg.chip || msg.title ? (
          <p className="mb-1.5 flex flex-wrap items-center gap-2">
            {msg.chip ? <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand">{msg.chip}</span> : null}
            {msg.title ? <span className="font-semibold">{msg.title}</span> : null}
          </p>
        ) : null}
        <p className="text-[17px] leading-8 whitespace-pre-wrap" dir="auto">
          {visible.map((tk, i) =>
            i === active && chars !== null ? (
              <mark key={tk.start} className="rounded bg-brand-soft px-0.5 text-brand-strong">
                {tk.text}
              </mark>
            ) : tk.space && tk.text.includes('\n\n') ? (
              <span key={tk.start} className="block h-2" aria-hidden="true" />
            ) : (
              <span key={tk.start} className="animate-in fade-in duration-300">
                {tk.text}
              </span>
            ),
          )}
        </p>
      </div>
    </li>
  );
}
