'use client';

import { Paperclip } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Logo } from '@/components/brand/Logo';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { Icon } from '@/features/shell/icons';
import { PreviewPills } from '@/features/shell/PreviewPills';
import { teacherAssessmentHref, teacherSectionHref } from '@/features/shell/teacher-course-path';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff, bffUpload, ClientApiError } from './client-api';
import { errText } from './CourseForms';
import { applyCreateAnswer, type CreateDraft, type CreateStep } from './section-create-flow';
import {
  assessmentSchema,
  documentListSchema,
  documentSchema,
  jobSchema,
  sectionDetailSchema,
  sectionSchema,
  type CourseDocument,
  type SectionRef,
  type SourceMode,
} from './types';

type T = Dictionary['courses'];
type ChatT = Dictionary['chat'];
interface Line {
  id: number;
  role: 'user' | 'assistant';
  text: string;
}

const ACCEPT = '.pdf,.docx,.pptx,.txt';
const EXT = /\.(pdf|docx|pptx|txt)$/i;
const MAX_BYTES = 20 * 1024 * 1024;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function SectionCreateChat({ t, chat, courseId, onLeave }: { t: T; chat: ChatT; courseId: string; onLeave?: () => void }) {
  const path = usePathname();
  const router = useRouter();
  const [step, setStep] = useState<CreateStep>('name');
  const [draft, setDraft] = useState<CreateDraft>({ title: '', description: '', sourceMode: 'general', hasRefs: false });
  const [refs, setRefs] = useState<SectionRef[]>([]);
  const [lines, setLines] = useState<Line[]>([{ id: 1, role: 'assistant', text: t.build.askName }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const composer = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const nextId = useRef(2);
  const wantAssessment = useRef(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const push = (role: Line['role'], text: string) => setLines((m) => [...m, { id: nextId.current++, role, text }]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [lines, waiting]);
  async function finish(next: CreateDraft, nextRefs: SectionRef[]) {
    setBusy(true);
    setWaiting(true);
    try {
      const section = await bff(`/courses/${courseId}/sections`, sectionSchema, {
        method: 'POST',
        body: {
          title: next.title,
          targetAudience: t.build.defaultAudience,
          description: next.description,
          references: nextRefs,
          ...(nextRefs.length && { sourceMode: next.sourceMode }),
        },
      });
      router.refresh();
      window.dispatchEvent(new Event('m3:show-workspace'));
      setCreatedId(section.id);
      await bff(`/sections/${section.id}/generate`, jobSchema, {
        method: 'POST',
        headers: { 'idempotency-key': `gen-${section.id}` },
      });
      await waitForDraft(section.id);
      if (wantAssessment.current) {
        const assessment = await bff(`/sections/${section.id}/assessments/generate`, assessmentSchema, {
          method: 'POST',
          body: { instructions: (next.description || next.title).slice(0, 4000) },
          headers: { 'idempotency-key': `asm-${section.id}` },
        });
        onLeave?.();
        router.push(teacherAssessmentHref(path, courseId, assessment.id));
        return;
      }
      router.refresh();
      push('assistant', t.build.ready);
    } catch (e) {
      router.refresh();
      setError(errText(t, e));
      push('assistant', t.build.failed);
    } finally {
      setWaiting(false);
      setBusy(false);
    }
  }

  async function waitForDraft(sectionId: string) {
    for (let i = 0; i < 60; i++) {
      const detail = await bff(`/sections/${sectionId}`, sectionDetailSchema);
      if (detail.section.status === 'review' || detail.section.status === 'ready') return detail;
      if (detail.section.status === 'failed') throw new ClientApiError(502, detail.section.lastError ?? 'UNKNOWN');
      await sleep(2000);
    }
    throw new ClientApiError(504, 'UNKNOWN');
  }

  async function answer(raw: string) {
    const text = raw.trim();
    if (busy) return;
    if (!text && step === 'refs') {
      await skipRefs();
      return;
    }
    if (!text && step !== 'description') return;
    setInput('');
    setError(null);
    push('user', text || t.build.skipDesc);
    const result = applyCreateAnswer(step, text, draft);
    if (!result.ok) {
      push('assistant', result.reason === 'description' ? t.build.needDesc : t.build.needName);
      return;
    }
    setDraft(result.draft);
    setStep(result.step);
    if (result.step === 'refs') push('assistant', t.build.askRefs);
    else if (result.step === 'mode') push('assistant', t.build.askMode);
    else if (result.step === 'description') push('assistant', result.draft.hasRefs ? t.build.askDesc : t.build.askDescRequired);
    else await finish(result.draft, refs);
  }

  async function skipRefs() {
    if (busy) return;
    push('user', t.build.skipRefs);
    const next = { ...draft, hasRefs: false, sourceMode: 'general' as SourceMode };
    setDraft(next);
    setStep('description');
    push('assistant', t.build.askDescRequired);
  }

  async function onFiles(list: FileList | null) {
    if (!list?.length || busy || step !== 'refs') return;
    setBusy(true);
    setError(null);
    const added: SectionRef[] = [];
    const names: string[] = [];
    try {
      for (const file of [...list]) {
        if (!EXT.test(file.name)) {
          push('assistant', `${file.name}: ${t.refs.badType}`);
          continue;
        }
        if (file.size > MAX_BYTES) {
          push('assistant', `${file.name}: ${t.refs.tooLarge}`);
          continue;
        }
        try {
          const doc = await bffUpload(`/courses/${courseId}/documents`, documentSchema, file);
          const ready = await waitDoc(doc);
          added.push({ documentId: ready.id, fromUnit: 1, toUnit: Math.max(1, ready.unitCount) });
          names.push(ready.fileName);
        } catch (e) {
          push('assistant', `${file.name}: ${errText(t, e)}`);
        }
      }
      if (!added.length) return;
      const nextRefs = [...refs, ...added];
      setRefs(nextRefs);
      const next = { ...draft, hasRefs: true };
      setDraft(next);
      push('user', names.join(', '));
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
    setDraft({ title: '', description: '', sourceMode: 'general', hasRefs: false });
    setRefs([]);
    setLines([{ id: 1, role: 'assistant', text: t.build.askName }]);
    setWaiting(false);
    setError(null);
    setBusy(false);
    setInput('');
  }

  function editSettings() {
    if (createdId) {
      onLeave?.();
      router.push(teacherSectionHref(path, courseId, createdId));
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
        const assessment = await bff(`/sections/${createdId}/assessments/generate`, assessmentSchema, {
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
    step === 'name' ? t.build.namePh : step === 'refs' ? t.build.refsPh : step === 'mode' ? t.build.modePh : t.build.descPh;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none items-center px-4 pt-3 pb-1">
        <Logo size="sm" iconOnly />
      </header>
      <div className="flex-1 overflow-y-auto px-4 py-3" aria-live="polite">
        <div className="flex flex-col gap-4">
          {lines.map((m) =>
            m.role === 'user' ? (
              <p key={m.id} className="m3-prose max-w-[85%] self-end whitespace-pre-wrap rounded-[16px_16px_4px_16px] bg-line-soft px-3.5 py-2.5 text-[15px] rtl:rounded-[16px_16px_16px_4px]">
                {m.text}
              </p>
            ) : (
              <div key={m.id} className="flex gap-2">
                <Avatar className="mt-0.5 size-7 rounded-lg after:rounded-lg">
                  <AvatarFallback className="rounded-lg bg-brand text-white">
                    <Icon name="spark" size={15} />
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="mb-1 text-sm font-semibold">{chat.assistant}</p>
                  <p className="m3-prose text-[15px] whitespace-pre-wrap">{m.text}</p>
                </div>
              </div>
            ),
          )}
          {waiting ? <ThinkingStatus label={chat.thinking} /> : null}
        </div>
        {error ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        ) : null}
        <div ref={end} />
      </div>

      <PreviewPills
        extras={[
          { label: t.addSection, onClick: restart },
          { label: t.addAssessment, onClick: () => void addAssessment() },
          { label: t.editSettings, onClick: editSettings },
        ]}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void answer(step === 'description' && !input.trim() ? ' ' : input);
        }}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.composerPad !== undefined) {
            e.preventDefault();
            composer.current?.focus();
          }
        }}
        className="m-3 mt-1 cursor-text rounded-[18px] border-[1.5px] border-input bg-panel p-2 shadow-brand transition-shadow focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/30"
      >
        <label className="sr-only" htmlFor="m3-section-composer">
          {placeholder}
        </label>
        <Textarea
          id="m3-section-composer"
          ref={composer}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) =>
            submitOnEnter(e, () => {
              void answer(step === 'description' && !input.trim() ? ' ' : input);
            })
          }
          enterKeyHint="send"
          rows={2}
          maxLength={6000}
          disabled={busy}
          placeholder={placeholder}
          className="max-h-[400px] min-h-0 resize-none overflow-y-auto border-0 bg-transparent px-2 py-1 text-[15px] shadow-none outline-none placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none dark:bg-transparent"
        />
        <div data-composer-pad className="flex items-center justify-between gap-2">
          {step === 'refs' ? (
            <>
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPT}
                multiple
                className="sr-only"
                onChange={(e) => void onFiles(e.target.files)}
              />
              <Button
                type="button"
                variant="ghost"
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
          <Button type="submit" size="icon-lg" disabled={busy || (step !== 'description' && step !== 'refs' && !input.trim())} aria-label={chat.send} className="rounded-full disabled:opacity-40">
            <Icon name="send" size={18} />
          </Button>
        </div>
      </form>
    </div>
  );
}
