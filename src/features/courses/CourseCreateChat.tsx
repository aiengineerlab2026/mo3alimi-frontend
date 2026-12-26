'use client';

import { ArrowRight, ImagePlus, Languages, Mic, SkipForward, Sparkles, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/brand/Logo';
import { ChatMessage } from '@/components/chat-message';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { Icon } from '@/features/shell/icons';
import type { Dictionary } from '@/i18n/get-dictionary';
import { LEVEL_KEYS, LevelSelect } from './AudienceFields';
import { bff, bffUpload } from './client-api';
import { PreviewPills } from '@/features/shell/PreviewPills';
import { applyCourseAnswer, EMPTY_COURSE, type CourseDraft, type CourseStep } from './course-create-flow';
import { errText } from './CourseForms';
import { COURSE_IMAGE_ACCEPT, courseImageAtSchema, courseSchema, isCourseImageFile, recommendationSchema, voiceSchema, type CourseImageSlot, type VoiceStatus } from './types';
import { VoiceSetup } from './VoiceSetup';

type T = Dictionary['courses'];
/** Questions that may be left unanswered. */
const OPTIONAL = new Set<CourseStep>(['description', 'grade', 'prerequisites', 'priorKnowledge']);
type ChatT = Dictionary['chat'];
interface Line {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  at: number;
  /** Inline controls under this question while it is the current step. */
  controls?: 'levels' | 'language' | 'logo' | 'banner' | 'voice';
}

/** Course creation as a conversation in the chat panel; ends on the new course with the lesson builder open. */
export function CourseCreateChat({ t, chat, lang }: { t: T; chat: ChatT; lang: 'ar' | 'en' }) {
  const router = useRouter();
  const c = t.cbuild;
  const [step, setStep] = useState<CourseStep>('title');
  const [draft, setDraft] = useState<CourseDraft>(EMPTY_COURSE);
  const [lines, setLines] = useState<Line[]>(() => [{ id: 1, role: 'assistant', text: c.askTitle, at: Date.now() }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(2);
  // Voice cloning: offered once, at the end, when the server can clone and the teacher has no voice yet.
  const [voice, setVoice] = useState<VoiceStatus | null>(null);
  const recorder = useRef<HTMLDialogElement>(null);
  // Logo and banner picked in the chat (a ref: answer() reads it in the same tick it is picked). None: AI draws one.
  const images = useRef<Partial<Record<CourseImageSlot, File>>>({});
  const imageInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    bff('/voice', voiceSchema).then(setVoice, () => setVoice(null));
  }, []);
  const offerVoice = !!voice?.available && !voice.voice;
  const composer = useRef<HTMLTextAreaElement>(null);
  const push = (role: Line['role'], text: string, controls?: Line['controls']) => setLines((m) => [...m, { id: nextId.current++, role, text, controls, at: Date.now() }]);
  const langName = (l: 'ar' | 'en') => (l === 'ar' ? t.arabic : t.english);
  const levelOpts = (k: (typeof LEVEL_KEYS)[number]) => t.aud.opts[k] as Record<string, string>;

  const scroller = useStickChatToEnd(`${lines.length}|${waiting ? 1 : 0}`);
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
      const picked = images.current;
      const course = await bff('/courses', courseSchema, {
        method: 'POST',
        body: { title: next.title, description: next.description, grade: next.grade, language: next.language, audience: next.audience, aiLogo: !picked.logo, aiBanner: !picked.banner },
      });
      // The course exists either way; a failed upload can be redone in the course settings.
      for (const slot of ['logo', 'banner'] as const) {
        const file = picked[slot];
        if (file) await bffUpload(`/courses/${course.id}/images/${slot}`, courseImageAtSchema, file, 'PUT').catch(() => undefined);
      }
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
    if (s === 'voice') return text || c.voiceNo;
    if (s === 'logo' || s === 'banner') return text || c.logoAi;
    return text || c.skipped;
  }

  async function answer(raw: string) {
    if (busy) return;
    if (step === 'done') {
      await create(draft); // retry after a failure
      return;
    }
    const text = raw.trim();
    const result = applyCourseAnswer(step, text, draft, offerVoice);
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
      case 'grade':
        push('assistant', c.askGrade);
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
      case 'logo':
        push('assistant', c.askLogo, 'logo');
        break;
      case 'banner':
        push('assistant', c.askBanner, 'banner');
        break;
      case 'voice':
        push('assistant', c.askVoice, 'voice');
        break;
      case 'done':
        await create(result.draft);
        break;
      default:
        break;
    }
  }

  const placeholder = { title: c.titlePh, description: c.descriptionPh, grade: c.gradePh, audience: c.audiencePh, levels: c.levelsPh, language: c.languagePh, prerequisites: c.prerequisitesPh, priorKnowledge: c.priorKnowledgePh, logo: c.logoPh, banner: c.logoPh, voice: c.voicePh, done: '' }[step];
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
              <ChatMessage key={m.id} from="user" at={m.at} className="whitespace-pre-wrap">
                <span dir="auto">{m.text}</span>
              </ChatMessage>
            ) : (
              <ChatMessage key={m.id} from="assistant" name={chat.assistant} at={m.at} bubble={false}>
                <div className="flex min-w-0 flex-col gap-2">
                  <p className="m3-prose w-full rounded-2xl rounded-se-sm border border-line bg-white px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap dark:bg-panel">{m.text}</p>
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
                  {m.id === lastId && (m.controls === 'logo' || m.controls === 'banner') && step === m.controls ? (
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" disabled={busy} onClick={() => imageInput.current?.click()} className="rounded-full">
                        <ImagePlus aria-hidden="true" />
                        {m.controls === 'logo' ? c.logoUpload : c.bannerUpload}
                      </Button>
                      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void answer('')} className="rounded-full">
                        <Sparkles aria-hidden="true" />
                        {c.logoAi}
                      </Button>
                    </div>
                  ) : null}
                  {m.id === lastId && m.controls === 'voice' && step === 'voice' ? (
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" disabled={busy} onClick={() => recorder.current?.showModal()} className="rounded-full">
                        <Mic aria-hidden="true" />
                        {c.voiceYes}
                      </Button>
                      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void answer('')} className="rounded-full">
                        <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
                        {c.voiceNo}
                      </Button>
                    </div>
                  ) : null}
                </div>
              </ChatMessage>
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

      {offerVoice || step === 'voice' ? (
        // Native modal dialog: focus trap, Escape and backdrop for free. Recorded in the course's language.
        <dialog ref={recorder} aria-labelledby="cc-voice-title" className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-2xl bg-page p-0 text-ink shadow-card backdrop:bg-black/40">
          <div className="flex max-h-[90vh] flex-col gap-3 overflow-y-auto p-5">
            <div className="flex items-center gap-2">
              <h3 id="cc-voice-title" className="flex-1 text-lg font-semibold">
                {t.voice.title}
              </h3>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={t.voice.close} onClick={() => recorder.current?.close()} className="rounded-lg">
                <X aria-hidden="true" />
              </Button>
            </div>
            {voice && step === 'voice' ? (
              <VoiceSetup
                t={t}
                lang={draft.language ?? lang}
                initial={voice}
                onChange={(s) => {
                  setVoice(s);
                  if (!s.voice) return;
                  // Voice ready: close and finish creating the course.
                  recorder.current?.close();
                  void answer(c.voiceDone);
                }}
              />
            ) : null}
          </div>
        </dialog>
      ) : null}

      {/* One file input for the logo or banner question that is open. */}
      <input
        ref={imageInput}
        type="file"
        accept={COURSE_IMAGE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file || (step !== 'logo' && step !== 'banner')) return;
          if (!isCourseImageFile(file)) {
            push('assistant', c.logoInvalid);
            return;
          }
          images.current = { ...images.current, [step]: file };
          void answer(file.name);
        }}
      />
      {/* Optional questions: one tap sends an empty answer. */}
      {OPTIONAL.has(step) ? <PreviewPills extras={[{ label: c.noAnswer, icon: SkipForward, mirror: true, disabled: busy, onClick: () => void answer('') }]} /> : null}
      {/* Suggested levels: one tap confirms them as shown. */}
      {step === 'levels' ? <PreviewPills extras={[{ label: c.continue, icon: ArrowRight, mirror: true, disabled: busy, onClick: () => void answer('') }]} /> : null}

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
