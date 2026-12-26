'use client';

import { FileText, Globe, Paperclip, SkipForward, Sparkles, X } from 'lucide-react';
import { z } from 'zod';
import { usePathname, useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { ChatMessage } from '@/components/chat-message';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Logo } from '@/components/brand/Logo';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { Icon } from '@/features/shell/icons';
import { PreviewPills } from '@/features/shell/PreviewPills';
import { teacherAssessmentHref, teacherLessonHref } from '@/features/shell/teacher-course-path';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff, bffUpload, ClientApiError } from './client-api';
import { errText } from './CourseForms';
import { ASK_LIMIT_DEFAULT, applyCreateAnswer, type CreateDraft, type CreateStep } from './lesson-create-flow';
import {
  assessmentSchema,
  documentListSchema,
  documentSchema,
  jobSchema,
  lessonDetailSchema,
  lessonSchema,
  type CourseDocument,
  refFileProblem,
  REF_ACCEPT,
  type LessonRef,
} from './types';

type T = Dictionary['courses'];
type ChatT = Dictionary['chat'];
interface Line {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  at: number;
  /** Documents this message sent: their show-during toggles render under it. */
  docs?: string[];
}

const MAX_PENDING = 10;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function LessonCreateChat({ t, chat, courseId, onLeave }: { t: T; chat: ChatT; courseId: string; onLeave?: () => void }) {
  const path = usePathname();
  const router = useRouter();
  const [step, setStep] = useState<CreateStep>('name');
  const [draft, setDraft] = useState<CreateDraft>({ title: '', description: '', sourceMode: 'general', hasRefs: false, story: '', askLimit: ASK_LIMIT_DEFAULT });
  const [refs, setRefs] = useState<LessonRef[]>([]);
  const [refNames, setRefNames] = useState<Readonly<Record<string, string>>>({});
  // Picked but not sent yet: the teacher can remove any before sending.
  const [pending, setPending] = useState<File[]>([]);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>(() => [{ id: 1, role: 'assistant', text: t.build.askName, at: Date.now() }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [assisting, setAssisting] = useState(false);
  const composer = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const nextId = useRef(2);
  const wantAssessment = useRef(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const scroller = useStickChatToEnd(`${lines.length}|${waiting ? 1 : 0}`);
  const push = (role: Line['role'], text: string, docs?: string[]) => setLines((m) => [...m, { id: nextId.current++, role, text, docs, at: Date.now() }]);
  async function finish(next: CreateDraft, nextRefs: LessonRef[]) {
    setBusy(true);
    setWaiting(true);
    try {
      const lesson = await bff(`/courses/${courseId}/lessons`, lessonSchema, {
        method: 'POST',
        body: {
          ...(next.title && { title: next.title }), // omitted: the AI names it
          targetAudience: '', // inherit the course audience
          description: next.description,
          teacherStory: next.story,
          askLimit: next.askLimit,
          references: nextRefs,
          ...(nextRefs.length && { sourceMode: next.sourceMode }),
        },
      });
      router.refresh();
      window.dispatchEvent(new Event('m3:show-workspace'));
      setCreatedId(lesson.id);
      await bff(`/lessons/${lesson.id}/generate`, jobSchema, {
        method: 'POST',
        headers: { 'idempotency-key': `gen-${lesson.id}` },
      });
      await waitForDraft(lesson.id);
      if (wantAssessment.current) {
        const assessment = await bff(`/lessons/${lesson.id}/assessments/generate`, assessmentSchema, {
          method: 'POST',
          body: { instructions: (next.description || next.title).slice(0, 4000) },
          headers: { 'idempotency-key': `asm-${lesson.id}` },
        });
        onLeave?.();
        router.push(teacherAssessmentHref(path, courseId, assessment.id));
        return;
      }
      // Open the new lesson straight away, with all its parts.
      onLeave?.();
      router.push(teacherLessonHref(path, courseId, lesson.id));
    } catch (e) {
      router.refresh();
      setError(errText(t, e));
      push('assistant', t.build.failed);
    } finally {
      setWaiting(false);
      setBusy(false);
    }
  }

  async function waitForDraft(lessonId: string) {
    for (let i = 0; i < 60; i++) {
      const detail = await bff(`/lessons/${lessonId}`, lessonDetailSchema);
      if (detail.lesson.status === 'review' || detail.lesson.status === 'ready') return detail;
      if (detail.lesson.status === 'failed') throw new ClientApiError(502, detail.lesson.lastError ?? 'UNKNOWN');
      await sleep(2000);
    }
    throw new ClientApiError(504, 'UNKNOWN');
  }

  async function answer(raw: string) {
    const text = raw.trim();
    if (busy) return;
    if (step === 'refs' && pending.length) {
      const files = pending;
      setPending([]);
      setFileNote(null);
      await onFiles(files);
      return;
    }
    // References are required: this step only takes attached files.
    if (step === 'refs') return;
    if (!text && step !== 'description' && step !== 'name' && step !== 'story' && step !== 'asks') return;
    setInput('');
    setError(null);
    const skip: Partial<Record<CreateStep, string>> = { name: t.build.skipName, description: t.build.skipDesc, story: t.build.skipStory, asks: t.build.skipAsks };
    const skipLabel = skip[step] ?? '';
    push('user', text || skipLabel);
    const result = applyCreateAnswer(step, text, draft);
    if (!result.ok) {
      const need = { description: t.build.needDesc, asks: t.build.needAsks, name: t.build.needName };
      push('assistant', need[result.reason]);
      return;
    }
    setDraft(result.draft);
    setStep(result.step);
    if (result.step === 'refs') push('assistant', t.build.askRefs);
    else if (result.step === 'mode') push('assistant', t.build.askMode);
    else if (result.step === 'description') push('assistant', result.draft.hasRefs ? t.build.askDesc : t.build.askDescRequired);
    else if (result.step === 'story') push('assistant', t.build.askStory);
    else if (result.step === 'asks') push('assistant', t.build.askAsks);
    else await finish(result.draft, refs);
  }

  async function generateAssist() {
    if (busy || step !== 'story') return;
    if (!draft.description.trim() && !refs.length) {
      setError(t.errors.LESSON_NEEDS_TOPIC);
      return;
    }
    setBusy(true);
    setAssisting(true);
    setError(null);
    try {
      const r = await bff(`/courses/${courseId}/lesson-assist`, z.object({ text: z.string() }), {
        method: 'POST',
        body: {
          task: step,
          description: draft.description,
          documentIds: refs.map((doc) => doc.documentId),
          sourceMode: draft.sourceMode,
        },
      });
      setInput(r.text);
      push('assistant', t.build.reviewAi);
      composer.current?.focus();
    } catch (e) {
      setError(errText(t, e));
    } finally {
      setAssisting(false);
      setBusy(false);
    }
  }

  /** Validates and stages picked files; uploading waits for send. */
  function pick(list: FileList | null) {
    const picked = Array.from(list ?? []); // copy first: the FileList empties when the input resets
    if (fileRef.current) fileRef.current.value = '';
    const bad = picked.map((f) => ({ f, problem: refFileProblem(f) })).filter((x) => x.problem);
    const ok = picked.filter((f) => !refFileProblem(f) && !pending.some((p) => p.name === f.name && p.size === f.size));
    setPending([...pending, ...ok].slice(0, MAX_PENDING));
    // Attached files are sent with the send button: select it, so Enter sends them.
    if (ok.length) requestAnimationFrame(() => sendRef.current?.focus());
    const first = bad[0];
    setFileNote(first?.problem ? `${first.f.name}: ${t.refs[first.problem]}` : pending.length + ok.length > MAX_PENDING ? t.build.tooManyFiles.replace('{n}', String(MAX_PENDING)) : null);
  }

  async function onFiles(list: File[]) {
    if (!list.length || busy || step !== 'refs') return;
    setBusy(true);
    setError(null);
    const added: LessonRef[] = [];
    const names: string[] = [];
    try {
      for (const file of list) {
        const problem = refFileProblem(file);
        if (problem) {
          push('assistant', `${file.name}: ${t.refs[problem]}`);
          continue;
        }
        try {
          const doc = await bffUpload(`/courses/${courseId}/documents`, documentSchema, file);
          const ready = await waitDoc(doc);
          added.push({ documentId: ready.id, fromUnit: 1, toUnit: Math.max(1, ready.unitCount), showDuringExplanation: false });
          names.push(ready.fileName);
          setRefNames((n) => ({ ...n, [ready.id]: ready.fileName }));
        } catch (e) {
          push('assistant', `${file.name}: ${errText(t, e)}`);
        }
      }
      if (!added.length) return;
      const nextRefs = [...refs, ...added];
      setRefs(nextRefs);
      const next = { ...draft, hasRefs: true };
      setDraft(next);
      push('user', names.join(', '), added.map((r) => r.documentId));
      setStep('mode');
      push('assistant', t.build.askMode);
    } catch (e) {
      setError(errText(t, e));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function waitDoc(doc: CourseDocument): Promise<CourseDocument> {
    let current = doc;
    for (let i = 0; i < 30 && current.status === 'processing'; i++) {
      await sleep(1000);
      const wrap = await bff(`/courses/${courseId}/documents`, documentListSchema);
      const found = wrap.items.find((d) => d.id === current.id);
      if (found) current = found;
    }
    if (current.status !== 'ready') throw new ClientApiError(422, current.errorCode ?? 'UNREADABLE_FILE');
    return current;
  }

  function restart() {
    wantAssessment.current = false;
    setCreatedId(null);
    setStep('name');
    setDraft({ title: '', description: '', sourceMode: 'general', hasRefs: false, story: '', askLimit: ASK_LIMIT_DEFAULT });
    setRefs([]);
    setLines([{ id: 1, role: 'assistant', text: t.build.askName, at: Date.now() }]);
    setWaiting(false);
    setAssisting(false);
    setError(null);
    setBusy(false);
    setInput('');
  }

  function editSettings() {
    if (createdId) {
      onLeave?.();
      router.push(teacherLessonHref(path, courseId, createdId));
      return;
    }
    setStep('name');
    push('assistant', t.build.askName);
  }

  async function addAssessment() {
    if (createdId) {
      setBusy(true);
      setError(null);
      try {
        const assessment = await bff(`/lessons/${createdId}/assessments/generate`, assessmentSchema, {
          method: 'POST',
          body: { instructions: (draft.description || draft.title).slice(0, 4000) },
          headers: { 'idempotency-key': `asm-${createdId}-${Date.now()}` },
        });
        onLeave?.();
        router.push(teacherAssessmentHref(path, courseId, assessment.id));
      } catch (e) {
        setError(errText(t, e));
      } finally {
        setBusy(false);
      }
      return;
    }
    wantAssessment.current = true;
    push('assistant', t.addAssessmentLater);
  }

  const placeholder =
    step === 'name'
      ? t.build.namePh
      : step === 'refs'
        ? t.build.refsPh
        : step === 'mode'
          ? t.build.modePh
          : step === 'story'
              ? t.build.storyPh
              : step === 'asks'
                ? t.build.asksPh
                : t.build.descPh;

  // Editable until the lesson is created, then a read-only record of the choice.
  const editable = step === 'mode' || step === 'description' || step === 'story';
  const optional = step === 'name' || (step === 'description' && draft.hasRefs) || step === 'story' || step === 'asks';
  function docToggles(ids: string[]) {
    return (
      <fieldset className="flex w-full flex-col gap-2 rounded-xl border border-line bg-panel p-3">
        <legend className="sr-only">{t.refs.showDuring}</legend>
        {refs
          .filter((r) => ids.includes(r.documentId))
          .map((r) => (
            <label key={r.documentId} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 flex-none accent-[var(--color-brand)]"
                checked={r.showDuringExplanation}
                disabled={!editable}
                onChange={(e) => setRefs((all) => all.map((x) => (x.documentId === r.documentId ? { ...x, showDuringExplanation: e.target.checked } : x)))}
              />
              <span className="min-w-0">
                <span className="block truncate font-medium" dir="auto">
                  {refNames[r.documentId] ?? ''}
                </span>
                <span className="block">{t.refs.showDuring}</span>
              </span>
            </label>
          ))}
        {editable ? <p className="text-xs text-subtle">{t.refs.showDuringHint}</p> : null}
      </fieldset>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none items-center px-4 pt-3 pb-1">
        <Logo size="sm" iconOnly />
      </header>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-8" aria-live="polite">
        <div className="flex flex-col gap-4">
          {lines.map((m) =>
            m.role === 'user' ? (
              <ChatMessage key={m.id} from="user" at={m.at} bubble={false}>
                <p className="m3-prose whitespace-pre-wrap rounded-2xl rounded-ss-sm bg-[#141A26] px-3.5 py-2.5 text-[14px] leading-relaxed text-white dark:bg-field dark:text-ink">{m.text}</p>
                {m.docs?.length ? docToggles(m.docs) : null}
              </ChatMessage>
            ) : (
              <ChatMessage key={m.id} from="assistant" name={chat.assistant} at={m.at} className="whitespace-pre-wrap">
                {m.text}
              </ChatMessage>
            ),
          )}
          {waiting ? <ThinkingStatus label={t.build.creating} /> : assisting ? <ThinkingStatus label={t.build.generatingAi} /> : null}
        </div>
        {error ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>

      <PreviewPills
        extras={[
          // Optional questions: one tap sends an empty answer (the AI names it, no references, default limit…).
          ...(optional ? [{ label: t.cbuild.noAnswer, icon: SkipForward, mirror: true, disabled: busy, onClick: () => void answer('') }] : []),
          // Source mode: one tap answers (the "only" label is what applyCreateAnswer reads as documents-only).
          ...(step === 'mode'
            ? [
                { label: t.build.modeOnly, icon: FileText, disabled: busy, onClick: () => void answer(t.build.modeOnly) },
                { label: t.build.modeGeneral, icon: Globe, disabled: busy, onClick: () => void answer(t.build.modeGeneral) },
              ]
            : []),
          { label: t.addLesson, onClick: restart },
          { label: t.addAssessment, onClick: () => void addAssessment() },
          { label: t.editSettings, onClick: editSettings },
        ]}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void answer((step === 'description' || step === 'story' || step === 'asks') && !input.trim() ? ' ' : input);
        }}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.composerPad !== undefined) {
            e.preventDefault();
            composer.current?.focus();
          }
        }}
        // The references step takes files only: dropped here or picked with Attach.
        onDragOver={(e) => {
          if (step === 'refs') e.preventDefault();
        }}
        onDrop={(e) => {
          if (step !== 'refs') return;
          e.preventDefault();
          pick(e.dataTransfer.files);
        }}
        className="m-3 mt-1 cursor-text rounded-[18px] border-[1.5px] border-input bg-panel p-2 shadow-brand transition-shadow focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/30"
      >
        {step === 'refs' ? (
          <p className="px-2 py-1 text-[15px] text-subtle">{placeholder}</p>
        ) : (
        <>
        <label className="sr-only" htmlFor="m3-lesson-composer">
          {placeholder}
        </label>
        <Textarea
          id="m3-lesson-composer"
          ref={composer}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) =>
            submitOnEnter(e, () => {
              void answer((step === 'description' || step === 'story' || step === 'asks') && !input.trim() ? ' ' : input);
            })
          }
          enterKeyHint="send"
          rows={step === 'story' ? 6 : 2}
          maxLength={step === 'asks' ? 8 : step === 'story' ? 4000 : 6000}
          disabled={busy}
          placeholder={placeholder}
          className="max-h-[400px] min-h-0 resize-none overflow-y-auto border-0 bg-transparent px-2 py-1 text-[15px] shadow-none outline-none placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent"
        />
        </>
        )}
        {step === 'refs' && pending.length ? (
          <ul className="flex flex-wrap gap-1.5 px-1 pb-1">
            {pending.map((f, i) => (
              <li key={`${f.name}-${f.size}`} className="flex h-7 max-w-full items-center gap-1 rounded-full bg-brand-soft ps-2.5 pe-1 text-xs text-brand">
                <Paperclip className="size-3 flex-none" aria-hidden="true" />
                <span className="min-w-0 truncate" dir="auto">
                  {f.name}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="size-5 rounded-full hover:bg-white/60 dark:hover:bg-white/10"
                  aria-label={chat.removeFile.replace('{name}', f.name)}
                  title={chat.removeFile.replace('{name}', f.name)}
                  onClick={() => {
                    setPending((all) => all.filter((_, j) => j !== i));
                    setFileNote(null);
                  }}
                >
                  <X className="size-3" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        {fileNote ? (
          <p role="status" className="px-1 pb-1 text-xs text-alert">
            {fileNote}
          </p>
        ) : null}
        <div data-composer-pad className="flex items-center justify-between gap-2">
          {step === 'story' ? (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void generateAssist()} className="rounded-full">
              <Sparkles aria-hidden="true" />
              {t.build.generateAi}
            </Button>
          ) : step === 'refs' ? (
            <>
              <input
                ref={fileRef}
                type="file"
                accept={REF_ACCEPT}
                multiple
                className="sr-only"
                onChange={(e) => pick(e.target.files)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
                className="rounded-full"
              >
                <Paperclip aria-hidden="true" />
                {t.build.attach}
              </Button>
            </>
          ) : (
            <span />
          )}
          <Button ref={sendRef} type="submit" size="icon-lg" disabled={busy || ((step === 'mode' || step === 'done') && !input.trim()) || (step === 'refs' && !pending.length)} aria-label={chat.send} className={`rounded-full disabled:opacity-40 ${step === 'refs' && pending.length ? 'ring-3 ring-ring/50' : ''}`}>
            <Icon name="send" size={18} />
          </Button>
        </div>
      </form>
    </div>
  );
}
