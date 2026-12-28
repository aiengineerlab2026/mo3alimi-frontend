'use client';

import { ChevronDown, ImageIcon, Loader2, Mic, Plus, Sparkles, Upload, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { Dictionary } from '@/i18n/get-dictionary';
import { cn } from '@/lib/utils';
import { CourseAudienceFields } from './AudienceFields';
import { bff, bffImage, bffUpload } from './client-api';
import { errText } from './CourseForms';
import { MicButton } from './Dictation';
import { Step } from './LessonCreateForm';
import { CertificatePicker, sampleCert, type CertificateTemplate, type CertLabels } from './certificate';
import { COURSE_IMAGE_ACCEPT, courseImageAtSchema, courseSchema, recommendationSchema, EMPTY_AUDIENCE, isCourseImageFile, voiceSchema, type Audience, type CourseImageSlot, type VoiceStatus } from './types';
import { VoiceSetup } from './VoiceSetup';

type T = Dictionary['courses'];

/** New course in one form in the workspace; ends on the new course with the lesson form open. */
export function CourseCreateForm({ t, lang, cert }: { t: T; lang: 'ar' | 'en'; cert: { labels: CertLabels; teacher: string } }) {
  const router = useRouter();
  const f = t.fold;
  const [v, setV] = useState({ title: '', description: '', language: lang as 'ar' | 'en', audience: EMPTY_AUDIENCE as Audience, certificate: 'classic' as CertificateTemplate });
  const [images, setImages] = useState<Partial<Record<CourseImageSlot, File>>>({});
  const [busy, setBusy] = useState(false);
  const [suggest, setSuggest] = useState<'idle' | 'busy' | 'done' | 'partial' | 'failed'>('idle');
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
        body: { title: v.title.trim(), description: v.description.trim(), language: v.language, audience: v.audience, certificate: v.certificate, aiLogo: !images.logo, aiBanner: !images.banner },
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

  /** One press: teaching style levels (and language when clear) plus a logo and banner, from title, description and audience. All stay editable. */
  async function suggestAll() {
    setSuggest('busy');
    setError(null);
    const body = { title: v.title.trim(), description: v.description.trim(), targetAudience: v.audience.targetAudience.trim() };
    const [style, ...drawn] = await Promise.allSettled([
      bff('/courses/audience-recommendation', recommendationSchema, { method: 'POST', body }),
      ...(['logo', 'banner'] as const).map(async (slot) => {
        const file = await bffImage(`/courses/image-preview/${slot}`, body, slot);
        if (!isCourseImageFile(file)) throw new Error('bad image');
        return [slot, file] as const;
      }),
    ]);
    if (style.status === 'fulfilled') {
      const r = style.value;
      setV((cur) => ({ ...cur, language: r.language ?? cur.language, audience: { ...cur.audience, difficulty: r.difficulty, vocabulary: r.vocabulary, depth: r.depth, style: r.style } }));
    }
    for (const d of drawn) if (d.status === 'fulfilled') setImages((cur) => ({ ...cur, [d.value[0]]: d.value[1] }));
    const ok = [style, ...drawn].filter((x) => x.status === 'fulfilled').length;
    setSuggest(ok === 3 ? 'done' : ok ? 'partial' : 'failed');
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
  const field = 'h-10 rounded-xl border-[#E3DCCD] [unicode-bidi:plaintext] dark:border-line';
  const area = 'min-h-16 rounded-xl border-[#E3DCCD] pe-12 [unicode-bidi:plaintext] dark:border-line';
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
      {/* Basics up front; everything else folds into rows that say what is set. Scrolls inside; the footer stays. */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        <section aria-labelledby="nc-basics" className="flex flex-col rounded-[20px] border border-[#EFE6D4] bg-white px-5 pt-[18px] pb-1.5 dark:border-line dark:bg-panel">
          <h2 id="nc-basics" className="mb-3 text-base font-semibold">{t.form.basics}</h2>
          <ol className="flex flex-col">
            <Step n={1} title={t.title} htmlFor="nc-title">
              <Input id="nc-title" required minLength={2} maxLength={160} value={v.title} disabled={busy} placeholder={t.cbuild.titlePh} onChange={(e) => setV({ ...v, title: e.target.value })} className={field} />
            </Step>
            <Step n={2} title={t.language} htmlFor="nc-lang">
              <NativeSelect id="nc-lang" value={v.language} disabled={busy} onChange={(e) => setV({ ...v, language: e.target.value as 'ar' | 'en' })} className="w-full [&_select]:h-10 [&_select]:rounded-xl [&_select]:border-[#E3DCCD] dark:[&_select]:border-line">
                <NativeSelectOption value="ar">{t.arabic}</NativeSelectOption>
                <NativeSelectOption value="en">{t.english}</NativeSelectOption>
              </NativeSelect>
            </Step>
            <Step n={3} title={t.audience} htmlFor="nc-aud-target">
              <Dictated value={v.audience.targetAudience} mic={mic} disabled={busy} onChange={(targetAudience) => audienceProps.onChange({ ...v.audience, targetAudience })}>
                <Textarea id="nc-aud-target" required minLength={3} maxLength={500} rows={2} value={v.audience.targetAudience} disabled={busy} placeholder={t.aud.audiencePh} onChange={(e) => audienceProps.onChange({ ...v.audience, targetAudience: e.target.value })} className={area} />
              </Dictated>
            </Step>
            <Step n={4} title={t.form.description} hint={t.form.optional} htmlFor="nc-desc">
              <Dictated value={v.description} mic={mic} disabled={busy} onChange={(description) => setV((cur) => ({ ...cur, description }))}>
                <Textarea id="nc-desc" rows={2} maxLength={2000} value={v.description} disabled={busy} onChange={(e) => setV({ ...v, description: e.target.value })} className={area} />
              </Dictated>
            </Step>
            <Step n={5} title={t.aud.prerequisites} hint={t.form.optional} htmlFor="nc-prereq">
              <Dictated value={v.audience.prerequisites} mic={mic} disabled={busy} onChange={(prerequisites) => audienceProps.onChange({ ...v.audience, prerequisites })}>
                <Textarea id="nc-prereq" rows={2} maxLength={2000} value={v.audience.prerequisites} disabled={busy} placeholder={t.aud.prerequisitesPh} onChange={(e) => audienceProps.onChange({ ...v.audience, prerequisites: e.target.value })} className={area} />
              </Dictated>
            </Step>
            <Step n={6} title={f.style} hint={t.form.styleAi}>
              <CourseAudienceFields part="style" {...audienceProps} />
            </Step>
            <Step n={7} title={t.form.images} hint={t.form.imagesAi}>
              <div className="grid grid-cols-[6rem_1fr] gap-2.5">
                {(['logo', 'banner'] as const).map((slot) => {
                  const file = images[slot];
                  const name = slot === 'logo' ? f.logo : f.banner;
                  return (
                    <div key={slot} className="flex min-w-0 flex-col gap-1.5">
                      <span className="flex h-24 items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#E3DCCD] bg-field text-subtle dark:border-line">
                        {file ? <Preview file={file} /> : <ImageIcon className="size-5" aria-hidden="true" />}
                      </span>
                      <span className="flex items-center gap-1">
                        {/* The file input sits inside its label, so the label works as the Upload button. */}
                        <Label className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'min-w-0 cursor-pointer px-2 text-brand has-focus-visible:ring-3 has-focus-visible:ring-ring/50')}>
                          <Upload aria-hidden="true" />
                          <span className="truncate">{name}</span>
                          <input
                            type="file"
                            accept={COURSE_IMAGE_ACCEPT}
                            disabled={busy || suggest === 'busy'}
                            className="sr-only"
                            onChange={(e) => {
                              const picked = e.target.files?.[0];
                              e.target.value = '';
                              if (!picked) return;
                              if (!isCourseImageFile(picked)) return setError(t.cbuild.logoInvalid);
                              setImages((cur) => ({ ...cur, [slot]: picked }));
                            }}
                          />
                        </Label>
                        {file ? (
                          <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={`${t.refs.remove}: ${name}`} title={t.refs.remove} onClick={() => setImages((cur) => ({ ...cur, [slot]: undefined }))} className="rounded-lg">
                            <X aria-hidden="true" />
                          </Button>
                        ) : null}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button type="button" variant="outline" disabled={busy || suggest === 'busy' || v.audience.targetAudience.trim().length < 3} onClick={() => void suggestAll()} className="h-10 rounded-[10px] border-[#D9CCF5] bg-[#F1ECFB] px-4 font-semibold text-[#5B3FB0] shadow-xs hover:bg-[#E6DDF8] hover:text-[#5B3FB0] dark:border-[#5B3FB0]/50 dark:bg-[#5B3FB0]/15 dark:text-[#C9B8F5]">
                  {suggest === 'busy' ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
                  {suggest === 'busy' ? t.aud.recommending : t.aud.suggestAll}
                </Button>
                <span role="status" className={cn('text-xs', suggest === 'failed' || suggest === 'partial' ? 'text-danger' : 'text-subtle')}>
                  {v.audience.targetAudience.trim().length < 3 ? t.aud.missingAudience : suggest === 'done' ? t.aud.recommended : suggest === 'partial' ? t.aud.suggestPartial : suggest === 'failed' ? t.aud.recommendFailed : null}
                </span>
              </div>
            </Step>
            <Step n={8} title={t.certificate.label} hint={t.certificate.hint} last>
              <CertificatePicker t={t.certificate} name="nc-certificate" value={v.certificate} disabled={busy} onChange={(certificate) => setV((cur) => ({ ...cur, certificate }))} art={{ lang, labels: cert.labels, d: sampleCert(t.certificate, v.title.trim() || t.newCourse, cert.teacher, 10) }} />
            </Step>
          </ol>
        </section>
        {voice?.available && !voice.voice ? (
          // ponytail: the only "more options" row left; fold it into the card too if it stays alone.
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
        <Button type="submit" disabled={busy || suggest === 'busy'} className="h-10 rounded-[10px]">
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

/** A textarea with the lesson form's mic in its end corner; dictated text is appended. */
function Dictated({ value, onChange, mic, disabled, children }: { value: string; onChange: (v: string) => void; mic: { dictate: string; stop: string; denied: string; error: string }; disabled?: boolean; children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      <div className="absolute end-2 bottom-2 flex items-center gap-1">
        <MicButton labels={mic} disabled={disabled} onText={(x) => onChange(value ? `${value} ${x}` : x)} className="size-[30px] rounded-full bg-[#F3F5F9] text-ink-muted dark:bg-surface" />
      </div>
    </div>
  );
}

/** A picked or AI-drawn image, shown from a blob: URL that is freed when the file changes or the image unmounts. */
function Preview({ file }: { file: File }) {
  const attach = useCallback(
    (el: HTMLImageElement | null) => {
      if (!el) return;
      const url = URL.createObjectURL(file);
      el.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );
  // eslint-disable-next-line @next/next/no-img-element -- local blob: preview, nothing for next/image to optimise
  return <img ref={attach} alt="" className="size-full object-cover" />;
}
