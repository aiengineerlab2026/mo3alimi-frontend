'use client';

import { FileText, Loader2, Paperclip, Plus, Presentation, RefreshCw, Sparkles, Upload, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { z } from 'zod';
import { NativeSwitch } from '@/components/native-switch';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Dictionary } from '@/i18n/get-dictionary';
import { cn } from 'cn';
import { bff, bffUpload, ClientApiError } from './client-api';
import { errText } from './CourseForms';
import { MicButton } from './Dictation';
import { assessmentSchema, documentListSchema, documentSchema, jobSchema, lessonDetailSchema, lessonSchema, refFileProblem, REF_ACCEPT, type CourseDocument, type Lesson, type LessonRef } from './types';

type T = Dictionary['courses'];
type SourceMode = 'references_only' | 'references_and_general';
const MAX_REFS = 10;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * New lesson in one form in the workspace: files upload as they are picked; Create builds the lesson and opens it.
 * With `lesson`, the same form regenerates that lesson's parts: prefilled, it saves the changes and starts generation.
 */
export function LessonCreateForm({ t, lang, courseId, lesson: existing, onDone, onCancel }: { t: T; lang: string; courseId: string; lesson?: Lesson; onDone?: () => void; onCancel?: () => void }) {
  const router = useRouter();
  const b = t.build;
  const [v, setV] = useState({
    title: existing?.title ?? '',
    description: existing?.description ?? '',
    story: existing?.teacherStory ?? '',
    sourceMode: (existing?.sourceMode === 'references_only' ? 'references_only' : 'references_and_general') as SourceMode,
    assessment: false,
  });
  // slides: files shown to students during the lesson (the AI picks which page or slide goes with each part); the
  // other references only feed the AI. ai: illustrations AI drew for parts: kept as they are, never listed here.
  const [refs, setRefs] = useState<(LessonRef & { name: string; meta: string; slides?: boolean; ai?: boolean })[]>([]);
  const [uploading, setUploading] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'assist' | 'creating'>('idle');
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const slidesRef = useRef<HTMLInputElement>(null);
  const slides = refs.filter((r) => r.slides && !r.ai);
  const listed = refs.filter((r) => !r.ai).length;
  const busy = phase !== 'idle';
  // Regenerating: show the lesson's current references (names come from the course documents).
  const existingId = existing?.id;
  const [initialRefs] = useState(() => existing?.references ?? []);
  useEffect(() => {
    if (!existingId || !initialRefs.length) return;
    void bff(`/courses/${courseId}/documents`, documentListSchema).then(
      ({ items }) =>
        setRefs(
          initialRefs.flatMap((r) => {
            const doc = items.find((d) => d.id === r.documentId);
            return doc ? [{ ...r, name: doc.fileName, meta: `${doc.kind.toUpperCase()} · ${doc.unitCount} ${t.refs.units[doc.kind]}`, slides: r.showDuringExplanation, ai: doc.aiGenerated }] : [];
          }),
        ),
      () => {},
    );
  }, [courseId, existingId, initialRefs, t.refs.units]);

  async function waitDoc(doc: CourseDocument): Promise<CourseDocument> {
    let current = doc;
    for (let i = 0; i < 30 && current.status === 'processing'; i++) {
      await sleep(1000);
      const found = (await bff(`/courses/${courseId}/documents`, documentListSchema)).items.find((d) => d.id === current.id);
      if (found) current = found;
    }
    if (current.status !== 'ready') throw new ClientApiError(422, current.errorCode ?? 'UNREADABLE_FILE');
    return current;
  }

  async function addFiles(list: FileList | null, slides = false) {
    const files = Array.from(list ?? []).slice(0, MAX_REFS - listed); // copy first: the FileList empties on reset
    if (fileRef.current) fileRef.current.value = '';
    if (slidesRef.current) slidesRef.current.value = '';
    setError(null);
    setUploading((n) => n + files.length);
    for (const file of files) {
      try {
        const problem = refFileProblem(file);
        if (problem) throw new Error(t.refs[problem]);
        const doc = await waitDoc(await bffUpload(`/courses/${courseId}/documents`, documentSchema, file));
        const ref = { documentId: doc.id, fromUnit: 1, toUnit: Math.max(1, doc.unitCount), showDuringExplanation: slides, name: doc.fileName, meta: `${doc.kind.toUpperCase()} · ${doc.unitCount} ${t.refs.units[doc.kind]}`, slides };
        setRefs((all) => [...all.filter((r) => r.documentId !== doc.id), ref]);
      } catch (e) {
        setError(`${file.name}: ${e instanceof ClientApiError ? errText(t, e) : (e as Error).message}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  async function assist() {
    if (!v.description.trim() && !refs.length) return setError(t.errors.LESSON_NEEDS_TOPIC);
    setPhase('assist');
    setError(null);
    try {
      const r = await bff(`/courses/${courseId}/lesson-assist`, z.object({ text: z.string() }), {
        method: 'POST',
        body: { task: 'story', description: v.description, documentIds: refs.map((r) => r.documentId), shownIds: refs.filter((r) => r.slides).map((r) => r.documentId), sourceMode: refs.length ? v.sourceMode : 'general' },
      });
      setV((cur) => ({ ...cur, story: r.text.slice(0, 4000) }));
    } catch (e) {
      setError(errText(t, e));
    } finally {
      setPhase('idle');
    }
  }

  async function create() {
    if (v.title.trim().length === 1) return setError(b.needName);
    if (!refs.length && v.description.trim().length < 10) return setError(b.needDesc);
    setPhase('creating');
    setError(null);
    const references = refs.map((r) => ({ documentId: r.documentId, fromUnit: r.fromUnit, toUnit: r.toUnit, showDuringExplanation: r.showDuringExplanation }));
    if (existing) {
      // Regenerate: keep the edits, then start a new draft; the lesson page shows the progress.
      try {
        await bff(`/lessons/${existing.id}`, lessonSchema, { method: 'PATCH', body: { ...(v.title.trim() && { title: v.title.trim() }), description: v.description.trim(), teacherStory: v.story.trim() } });
        await bff(`/lessons/${existing.id}/references`, lessonSchema, { method: 'PUT', body: { references, ...(references.length && { sourceMode: v.sourceMode }) } });
        await bff(`/lessons/${existing.id}/generate`, jobSchema, { method: 'POST', headers: { 'idempotency-key': `gen-${existing.id}-${Date.now()}` } });
        onDone?.();
      } catch (e) {
        setError(errText(t, e));
        setPhase('idle');
      }
      return;
    }
    try {
      const lesson = await bff(`/courses/${courseId}/lessons`, lessonSchema, {
        method: 'POST',
        body: {
          ...(v.title.trim() && { title: v.title.trim() }), // omitted: the AI names it
          targetAudience: '', // inherit the course audience
          description: v.description.trim(),
          teacherStory: v.story.trim(),
          references,
          ...(references.length && { sourceMode: v.sourceMode }),
        },
      });
      await bff(`/lessons/${lesson.id}/generate`, jobSchema, { method: 'POST', headers: { 'idempotency-key': `gen-${lesson.id}` } });
      // GPT Sol can take several minutes; the lesson page already shows progress. Wait here only for an assessment.
      if (!v.assessment) {
        router.push(`/${lang}/teacher/courses/${courseId}/lessons/${lesson.id}`);
        return;
      }
      for (let i = 0; ; i++) {
        const d = await bff(`/lessons/${lesson.id}`, lessonDetailSchema);
        if (d.lesson.status === 'review' || d.lesson.status === 'ready') break;
        if (d.lesson.status === 'failed') throw new ClientApiError(502, d.lesson.lastError ?? 'UNKNOWN');
        if (i >= 240) throw new ClientApiError(504, 'AI_TIMEOUT');
        await sleep(2000);
      }
      const a = await bff(`/lessons/${lesson.id}/assessments/generate`, assessmentSchema, { method: 'POST', body: { instructions: (v.description || v.title).slice(0, 4000) }, headers: { 'idempotency-key': `asm-${lesson.id}` } });
      router.push(`/${lang}/teacher/courses/${courseId}/assessments/${a.id}`);
    } catch (e) {
      router.refresh();
      setError(errText(t, e));
      setPhase('idle');
    }
  }

  const docs = refs.filter((r) => !r.slides && !r.ai);
  const mic = { dictate: t.dictate, stop: t.stopDictation, denied: t.micDenied, error: t.micError };
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
      className="flex min-h-0 flex-1 flex-col gap-3"
    >
      {/* Essentials in one card; each other setting is one row with its control right there. Scrolls inside. */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        <section aria-labelledby="nl-what" className="flex flex-col rounded-[20px] border border-[#EFE6D4] bg-white px-5 pt-[18px] pb-1.5 dark:border-line dark:bg-panel">
          <h2 id="nl-what" className="mb-3 text-base font-semibold">{t.lessonDesc}</h2>
          <ol className="flex flex-col">
            <Step n={1} title={t.lessonTitle} hint={t.form.optional} htmlFor="nl-title">
              <Input id="nl-title" maxLength={200} value={v.title} disabled={busy} placeholder={t.form.titlePh} onChange={(e) => setV({ ...v, title: e.target.value })} className="[unicode-bidi:plaintext] h-10 rounded-xl border-[#E3DCCD] dark:border-line" />
            </Step>
            <Step n={2} title={t.form.topic} hint={t.form.topicHint} htmlFor="nl-desc">
              <div className="relative">
                <Textarea id="nl-desc" rows={2} maxLength={6000} value={v.description} disabled={busy} placeholder={t.form.topicPh} onChange={(e) => setV({ ...v, description: e.target.value })} className="[unicode-bidi:plaintext] min-h-16 rounded-xl border-[#E3DCCD] dark:border-line pe-12" />
                <div className="absolute end-2 bottom-2 flex items-center gap-1">
                  <MicButton labels={mic} disabled={busy} onText={(x) => setV((cur) => ({ ...cur, description: cur.description ? `${cur.description} ${x}` : x }))} className="size-[30px] rounded-full bg-[#F3F5F9] text-ink-muted dark:bg-surface" />
                </div>
              </div>
            </Step>
            <Step n={3} title={t.form.refs} hint={t.form.optional}>
              {docs.map((r) => (
                <div key={r.documentId} className="flex items-center gap-2.5 rounded-xl border border-[#E3DCCD] px-2.5 py-2 dark:border-line">
                  <span className="flex size-8 flex-none items-center justify-center rounded-lg bg-[#FCE9E6] text-[#A0281C]">
                    <FileText className="size-4" aria-hidden="true" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <strong className="truncate text-[13px] font-semibold" dir="auto">{r.name}</strong>
                    <span className="text-xs text-subtle">{r.meta}</span>
                  </span>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={t.refs.remove} title={t.refs.remove} onClick={() => setRefs((all) => all.filter((x) => x.documentId !== r.documentId))} className="rounded-lg">
                    <X aria-hidden="true" />
                  </Button>
                </div>
              ))}
              <Input ref={fileRef} type="file" accept={REF_ACCEPT} multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void addFiles(e.target.files)} />
              <Button type="button" variant="outline" size="sm" disabled={busy || uploading > 0 || listed >= MAX_REFS} onClick={() => fileRef.current?.click()} className="h-[34px] self-start rounded-[10px] border-[#DFE4EC] px-3.5">
                {uploading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Paperclip aria-hidden="true" />}
                {uploading ? t.refs.uploading : docs.length ? t.form.attachMore : b.attach}
              </Button>
              {refs.length ? (
                <fieldset className="flex flex-col gap-1.5 pt-1">
                  <legend className="mb-1 text-[13px] font-semibold">{t.refs.modeTitle}</legend>
                  {(
                    [
                      ['references_only', t.refs.modeOnly, t.refs.modeOnlyHint],
                      ['references_and_general', t.refs.modeMix, t.refs.modeMixHint],
                    ] as const
                  ).map(([mode, label, hint]) => (
                    <Label key={mode} className="items-start font-normal leading-normal">
                      {/* Native radio: shadcn's RadioGroup (Base UI) emits an inline style the nonce CSP blocks. */}
                      <input type="radio" name="nl-mode" className="mt-0.5 size-4 accent-brand" checked={v.sourceMode === mode} disabled={busy} onChange={() => setV({ ...v, sourceMode: mode })} />
                      <span>
                        <span className="block font-medium">{label}</span>
                        <span className="block text-subtle">{hint}</span>
                      </span>
                    </Label>
                  ))}
                </fieldset>
              ) : null}
            </Step>
            {existing ? null : (
              <Step n={4} title={t.form.withAssessment} htmlFor="nl-assess">
                <div className="flex items-center gap-3 rounded-xl border border-[#E3DCCD] px-3 py-2.5 dark:border-line">
                  <span className="flex-1 text-[12.5px] text-subtle">{t.form.assessmentHint}</span>
                  <NativeSwitch id="nl-assess" checked={v.assessment} disabled={busy} onChange={(e) => setV({ ...v, assessment: e.target.checked })} />
                </div>
              </Step>
            )}
            <Step n={existing ? 4 : 5} title={t.form.slides}>
              {/* Uploaded files only; several are fine: each part shows the page or slide the AI matched to it. */}
              {slides.map((r) => (
                <div key={r.documentId} className="flex items-center gap-2.5 rounded-xl border border-[#E3DCCD] px-2.5 py-2 dark:border-line">
                  <span className="flex size-8 flex-none items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <Presentation className="size-4" aria-hidden="true" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <strong className="truncate text-[13px] font-semibold" dir="auto">{r.name}</strong>
                    <span className="text-xs text-subtle">{r.meta}</span>
                  </span>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={t.refs.remove} title={t.refs.remove} onClick={() => setRefs((all) => all.filter((x) => x.documentId !== r.documentId))} className="rounded-lg">
                    <X aria-hidden="true" />
                  </Button>
                </div>
              ))}
              <Input ref={slidesRef} type="file" accept={REF_ACCEPT} multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void addFiles(e.target.files, true)} />
              <div className="flex flex-wrap items-center gap-2.5">
                <Button type="button" variant="outline" size="sm" disabled={busy || uploading > 0 || listed >= MAX_REFS} onClick={() => slidesRef.current?.click()} className="h-[34px] rounded-[10px] border-[#DFE4EC] px-3.5">
                  {uploading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}
                  {uploading ? t.refs.uploading : slides.length ? t.form.attachMore : t.form.upload}
                </Button>
                <span className="text-xs text-subtle">{t.form.slidesHint}</span>
              </div>
            </Step>
            <Step n={existing ? 5 : 6} title={t.form.storyTitle} hint={t.form.storyAi} htmlFor="nl-story-text" last>
              <div className="relative">
                <Textarea id="nl-story-text" rows={2} maxLength={4000} value={v.story} disabled={busy} placeholder={t.form.storyPh} onChange={(e) => setV({ ...v, story: e.target.value })} className="[unicode-bidi:plaintext] min-h-14 rounded-xl border-[#E3DCCD] dark:border-line pe-12" />
                <div className="absolute end-2 bottom-2 flex items-center gap-1">
                  <MicButton labels={mic} disabled={busy} onText={(x) => setV((cur) => ({ ...cur, story: cur.story ? `${cur.story} ${x}` : x }))} className="size-[30px] rounded-full bg-[#F3F5F9] text-ink-muted dark:bg-surface" />
                </div>
              </div>
              <Button type="button" variant="ghost" size="sm" disabled={busy || uploading > 0} onClick={() => void assist()} className="h-7 self-start rounded-full bg-[#F1ECFB] px-2.5 text-xs text-[#5B3FB0] hover:bg-[#E6DDF8] dark:bg-transparent">
                {phase === 'assist' ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
                {phase === 'assist' ? b.generatingAi : b.generateAi}
              </Button>
            </Step>
          </ol>
        </section>

      </div>
      <div className="flex flex-none flex-wrap items-center gap-2.5 border-t border-[#EDE6D8] pt-3 dark:border-line">
        {error ? (
          <p role="alert" className="text-sm text-danger" dir="auto">
            {error}
          </p>
        ) : phase === 'creating' ? (
          <p role="status" className="text-sm text-ink-muted">{b.working}</p>
        ) : null}
        <span className="flex-1" />
        {onCancel ? (
          <Button type="button" variant="ghost" disabled={busy} onClick={onCancel} className="h-10 rounded-[10px] text-ink-muted">
            <X aria-hidden="true" />
            {t.fold.cancel}
          </Button>
        ) : (
          <Link href={`/${lang}/teacher/courses/${courseId}`} className={cn(buttonVariants({ variant: 'ghost' }), 'h-10 rounded-[10px] text-ink-muted')}>
            <X aria-hidden="true" />
            {t.fold.cancel}
          </Link>
        )}
        <Button type="submit" disabled={busy || uploading > 0} className="h-10 rounded-[10px]">
          {phase === 'creating' ? <Loader2 className="animate-spin" aria-hidden="true" /> : existing ? <RefreshCw aria-hidden="true" /> : <Plus aria-hidden="true" />}
          {phase === 'creating' ? b.creating : existing ? t.generate : t.form.createLesson}
        </Button>
      </div>
    </form>
  );
}

/** One numbered step: number and a thin line down the start side, then its label and control. */
export function Step({ n, title, hint, htmlFor, last, children }: { n: number; title: string; hint?: string; htmlFor?: string; last?: boolean; children: ReactNode }) {
  const label = (
    <>
      {title} {hint ? <span className="text-xs font-normal text-subtle">{hint}</span> : null}
    </>
  );
  return (
    <li className="flex gap-3.5">
      <span className="flex flex-col items-center" aria-hidden="true">
        <span className="flex size-[26px] flex-none items-center justify-center rounded-full bg-[#F3ECDF] text-xs font-bold text-[#7A6A4A] dark:bg-surface dark:text-ink-muted">{n}</span>
        {last ? null : <span className="my-1 w-0.5 flex-1 bg-[#EBE3D3] dark:bg-line" />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 pb-3.5">
        {htmlFor ? (
          <Label htmlFor={htmlFor} className="items-baseline text-sm font-semibold">{label}</Label>
        ) : (
          <span className="flex items-baseline gap-2 text-sm font-semibold">{label}</span>
        )}
        {children}
      </div>
    </li>
  );
}
