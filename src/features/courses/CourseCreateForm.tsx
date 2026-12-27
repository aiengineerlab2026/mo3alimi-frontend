'use client';

import { AlignLeft, ChevronDown, GraduationCap, ImageIcon, ListChecks, Loader2, Mic, Plus, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { Dictionary } from '@/i18n/get-dictionary';
import { cn } from '@/lib/utils';
import { CourseAudienceFields, LEVEL_KEYS } from './AudienceFields';
import { bff, bffUpload } from './client-api';
import { errText } from './CourseForms';
import { COURSE_IMAGE_ACCEPT, courseImageAtSchema, courseSchema, EMPTY_AUDIENCE, isCourseImageFile, voiceSchema, type Audience, type CourseImageSlot, type VoiceStatus } from './types';
import { VoiceSetup } from './VoiceSetup';

type T = Dictionary['courses'];
type LevelKey = (typeof LEVEL_KEYS)[number];

/** New course in one form in the workspace; ends on the new course with the lesson form open. */
export function CourseCreateForm({ t, lang }: { t: T; lang: 'ar' | 'en' }) {
  const router = useRouter();
  const f = t.fold;
  const [v, setV] = useState({ title: '', description: '', grade: '', language: lang as 'ar' | 'en', audience: EMPTY_AUDIENCE as Audience });
  const [images, setImages] = useState<Partial<Record<CourseImageSlot, File>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voice, setVoice] = useState<VoiceStatus | null>(null);
  const recorder = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    bff('/voice', voiceSchema).then(setVoice, () => setVoice(null));
  }, []);

  async function create() {
    if (busy) return;
    if (v.title.trim().length < 2) return setError(t.cbuild.needTitle);
    if (v.audience.targetAudience.trim().length < 3) return setError(t.cbuild.needAudience);
    setBusy(true);
    setError(null);
    try {
      const course = await bff('/courses', courseSchema, {
        method: 'POST',
        body: { title: v.title.trim(), description: v.description.trim(), grade: v.grade.trim(), language: v.language, audience: v.audience, aiLogo: !images.logo, aiBanner: !images.banner },
      });
      // The course exists either way; a failed upload can be redone in the course settings.
      for (const slot of ['logo', 'banner'] as const) {
        const file = images[slot];
        if (file) await bffUpload(`/courses/${course.id}/images/${slot}`, courseImageAtSchema, file, 'PUT').catch(() => undefined);
      }
      router.push(`/${lang}/teacher/courses/${course.id}/lessons/new`);
    } catch (e) {
      setError(errText(t, e));
      setBusy(false);
    }
  }

  const audienceProps = {
    t,
    idPrefix: 'nc-aud',
    value: v.audience,
    disabled: busy,
    onChange: (audience: Audience) => setV((cur) => ({ ...cur, audience })),
    context: { title: v.title, description: v.description },
    onLanguage: (language: 'ar' | 'en' | null) => language && setV((cur) => ({ ...cur, language })),
  };
  const level = (k: LevelKey) => (v.audience[k] ? (t.aud.opts[k] as Record<string, string>)[v.audience[k]] : null);
  const levels = LEVEL_KEYS.map(level).filter(Boolean);
  const picked = [images.logo && f.logo, images.banner && f.banner].filter(Boolean);
  const field = 'h-10 rounded-[11px]';
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
      className="flex min-h-0 max-w-3xl flex-1 flex-col gap-3"
    >
      {/* Basics up front; everything else folds into rows that say what is set. Scrolls inside; the footer stays. */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        <section aria-labelledby="nc-basics" className="flex flex-col gap-2.5 rounded-2xl border border-[#EFE6D4] bg-white p-[18px] dark:border-line dark:bg-panel">
          <h2 id="nc-basics" className="text-[15px] font-semibold">{t.form.basics}</h2>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nc-title" className="text-[13px] font-semibold">{t.title}</Label>
            <Input id="nc-title" required minLength={2} maxLength={160} value={v.title} disabled={busy} placeholder={t.cbuild.titlePh} onChange={(e) => setV({ ...v, title: e.target.value })} className={field} dir="auto" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nc-grade" className="text-[13px] font-semibold">
                {t.grade} <span className="text-[11.5px] font-normal text-subtle">{t.form.optional}</span>
              </Label>
              <Input id="nc-grade" maxLength={40} value={v.grade} disabled={busy} placeholder={t.gradePh} onChange={(e) => setV({ ...v, grade: e.target.value })} className={field} dir="auto" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nc-lang" className="text-[13px] font-semibold">{t.language}</Label>
              <NativeSelect id="nc-lang" value={v.language} disabled={busy} onChange={(e) => setV({ ...v, language: e.target.value as 'ar' | 'en' })} className="w-full [&_select]:h-10 [&_select]:rounded-[11px]">
                <NativeSelectOption value="ar">{t.arabic}</NativeSelectOption>
                <NativeSelectOption value="en">{t.english}</NativeSelectOption>
              </NativeSelect>
            </div>
          </div>
          <CourseAudienceFields part="students" compact {...audienceProps} />
        </section>
        <p className="mt-1 text-xs font-semibold tracking-[.06em] text-subtle uppercase">{t.form.moreOptions}</p>
        <Row icon={GraduationCap} tint="bg-[#E7EEFC] text-[#2456D6]" title={f.style} summary={levels.length ? levels.join(' · ') : t.form.styleAi}>
          <CourseAudienceFields part="style" {...audienceProps} />
        </Row>
        <Row icon={ListChecks} tint="bg-[#E4F4E9] text-[#1E7A44]" title={f.prereq} summary={v.audience.prerequisites.trim() || v.audience.priorKnowledge.trim() || t.form.noneSet}>
          <CourseAudienceFields part="prereq" {...audienceProps} />
        </Row>
        <Row icon={ImageIcon} tint="bg-[#FCF1DE] text-[#7A4E06]" title={t.form.images} summary={picked.length ? picked.join(' · ') : t.form.imagesAi}>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['logo', 'banner'] as const).map((slot) => (
              <div key={slot} className="flex flex-col gap-1.5">
                <Label htmlFor={`nc-${slot}`}>{slot === 'logo' ? f.logo : f.banner}</Label>
                <Input
                  id={`nc-${slot}`}
                  type="file"
                  accept={COURSE_IMAGE_ACCEPT}
                  disabled={busy}
                  className={field}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file && !isCourseImageFile(file)) {
                      e.target.value = '';
                      setError(t.cbuild.logoInvalid);
                      return;
                    }
                    setImages((cur) => ({ ...cur, [slot]: file }));
                  }}
                />
              </div>
            ))}
          </div>
        </Row>
        <Row icon={AlignLeft} tint="bg-[#F1ECFB] text-[#5B3FB0]" title={t.form.description} summary={v.description.trim() || t.form.empty}>
          <Label htmlFor="nc-desc" className="sr-only">{t.form.description}</Label>
          <Textarea id="nc-desc" rows={3} maxLength={2000} value={v.description} disabled={busy} onChange={(e) => setV({ ...v, description: e.target.value })} className="rounded-xl" dir="auto" />
        </Row>
        {voice?.available && !voice.voice ? (
          <Row icon={Mic} tint="bg-[#F3F5F9] text-ink-muted" title={f.voice} summary={t.voice.voiceNone}>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => recorder.current?.showModal()} className="self-start rounded-xl">
              <Mic aria-hidden="true" />
              {t.voice.recordVoice}
            </Button>
          </Row>
        ) : null}
      </div>
      <div className="flex flex-none flex-wrap items-center gap-2.5 border-t border-[#EDE6D8] pt-3 dark:border-line">
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <span className="flex-1" />
        <Link href={`/${lang}/teacher/courses`} className={cn(buttonVariants({ variant: 'ghost' }), 'h-10 rounded-[10px] text-ink-muted')}>
          <X aria-hidden="true" />
          {f.cancel}
        </Link>
        <Button type="submit" disabled={busy} className="h-10 rounded-[10px]">
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
          {busy ? t.cbuild.creating : t.createCourse}
        </Button>
      </div>
      {voice?.available && !voice.voice ? (
        // Native modal dialog: focus trap, Escape and backdrop for free.
        <dialog ref={recorder} aria-labelledby="nc-voice-title" className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-2xl bg-page p-0 text-ink shadow-card backdrop:bg-black/40">
          <div className="flex max-h-[90vh] flex-col gap-3 overflow-y-auto p-5">
            <div className="flex items-center gap-2">
              <h3 id="nc-voice-title" className="flex-1 text-lg font-semibold">
                {t.voice.title}
              </h3>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={t.voice.close} onClick={() => recorder.current?.close()} className="rounded-lg">
                <X aria-hidden="true" />
              </Button>
            </div>
            <p className="text-sm text-ink-muted">{t.voice.recordIn.replace('{lang}', v.language === 'ar' ? t.arabic : t.english)}</p>
            <VoiceSetup key={v.language} t={t} lang={v.language} initial={voice} onChange={setVoice} />
          </div>
        </dialog>
      ) : null}
    </form>
  );
}

/** One "more options" row: icon, title and what is set; opens in place (native <details>). */
function Row({ icon: Icon, tint, title, summary, children }: { icon: LucideIcon; tint: string; title: string; summary: string; children: ReactNode }) {
  return (
    <details className="group rounded-[14px] border border-[#EFE6D4] bg-white open:border-[#CBD8F3] dark:border-line dark:bg-panel">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-3.5 py-3 [&::-webkit-details-marker]:hidden">
        <span className={cn('flex size-[34px] flex-none items-center justify-center rounded-[10px]', tint)}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <strong className="text-sm font-semibold">{title}</strong>
          <span className="truncate text-xs text-subtle" dir="auto">
            {summary}
          </span>
        </span>
        <ChevronDown className="size-4 flex-none text-ink-muted transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="flex flex-col gap-3 px-3.5 pb-3.5">{children}</div>
    </details>
  );
}
