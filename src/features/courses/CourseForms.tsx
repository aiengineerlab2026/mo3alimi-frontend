'use client';

import { Award, BookOpen, Check, Eye, Hourglass, Palette, ChevronDown, GraduationCap, Image as ImageIcon, ImagePlus, ListChecks, Loader2, Sparkles, Mic, RefreshCw, Save, Trash2, Undo2, Users, Volume2, X, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from 'cn';
import { CERT_DESIGNS, CertFrame, CertificatePicker, CertThumb, sampleCert, type CertDesign, type CertLabels, type CertificateTemplate } from './certificate';
import { NativeSwitch } from '@/components/native-switch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { Dictionary } from '@/i18n/get-dictionary';
import { CourseAudienceFields, LEVEL_KEYS } from './AudienceFields';
import { bff, bffUpload, ClientApiError } from './client-api';
import { ACCENTS, courseSchema, courseUpdateSchema, jobSchema, PREBUILT_VOICES, COURSE_IMAGE_ACCEPT, courseImageAtSchema, courseImageSrc, isCourseImageFile, type Audience, type CourseImageSlot, type Course, type LevelKey, type VoiceStatus } from './types';
import { VoiceSetup } from './VoiceSetup';

type T = Dictionary['courses'];
export const errText = (t: T, e: unknown) => {
  const code = e instanceof ClientApiError ? e.code : 'UNKNOWN';
  return (t.errors as Record<string, string>)[code] ?? t.errors.UNKNOWN;
};

/** Debounced autosave helper: returns a save state for an "idle/saving/saved/error" indicator. */
export function useAutosave<V>(value: V, save: (v: V) => Promise<void>, delay = 700) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const first = useRef(true);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  // A change still waiting for the debounce; saved on unmount so switching tabs never drops it.
  const pending = useRef<{ v: V } | null>(null);
  useEffect(
    () => () => {
      if (pending.current) void saveRef.current(pending.current.v).catch(() => {});
    },
    [],
  );
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    pending.current = { v: value };
    const h = setTimeout(() => {
      pending.current = null;
      setState('saving');
      saveRef.current(value).then(
        () => {
          setState('saved');
        },
        () => {
          setState('error');
        },
      );
    }, delay);
    return () => {
      clearTimeout(h);
    };
  }, [value, delay]);
  return state;
}

export function SaveState({ t, state }: { t: T; state: 'idle' | 'saving' | 'saved' | 'error' }) {
  if (state === 'idle') return null;
  return (
    <span role="status" className={state === 'error' ? 'text-xs text-danger' : 'text-xs text-subtle'}>
      {state === 'saving' ? t.saving : state === 'saved' ? t.saved : t.saveFailed}
    </span>
  );
}

type CertInfo = { stats: { issued: number; learning: number; teacher: string }; labels: CertLabels; lessons: number };

export function CourseSettingsForm({ t, lang, course, voice, cert }: { t: T; lang: 'ar' | 'en'; course: Course; voice: VoiceStatus | null; cert: CertInfo }) {
  const router = useRouter();
  const saved = { title: course.title, language: course.language, description: course.description, grade: course.grade, audience: course.audience, narrationVoice: course.narrationVoice, narrationAccent: course.narrationAccent, certificate: course.certificate };
  const [v, setV] = useState(saved);
  const [voiceNow, setVoiceNow] = useState(voice);
  const [phase, setPhase] = useState<'idle' | 'saving' | 'regenerating' | 'done' | 'error'>('idle');
  const [regen, setRegen] = useState({ total: 0, started: 0, failed: [] as string[] });
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<HTMLDialogElement>(null);
  // Logo and banner save on their own, right away (not part of Save).
  const [imageAt, setImageAt] = useState({ logoAt: course.logoAt, bannerAt: course.bannerAt });
  const [imageBusy, setImageBusy] = useState<CourseImageSlot | null>(null);
  const imageSrc = (slot: CourseImageSlot) => courseImageSrc({ id: course.id, ...imageAt }, slot);
  async function changeImage(slot: CourseImageSlot, file?: File) {
    if (file && !isCourseImageFile(file)) {
      setError(t.cbuild.logoInvalid);
      return;
    }
    setImageBusy(slot);
    setError(null);
    try {
      const path = `/courses/${course.id}/images/${slot}` as const;
      const r = file ? await bffUpload(path, courseImageAtSchema, file, 'PUT') : await bff(`${path}/generate`, courseImageAtSchema, { method: 'POST' });
      setImageAt((cur) => ({ ...cur, [slot === 'logo' ? 'logoAt' : 'bannerAt']: r.at }));
      router.refresh();
    } catch (e) {
      setError(errText(t, e));
    } finally {
      setImageBusy(null);
    }
  }
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  const busy = phase === 'saving' || phase === 'regenerating';

  /** Saves, then regenerates the lessons the change affects. Each comes back as a draft the teacher reviews. */
  async function save() {
    if (v.title.trim().length < 2) {
      setError(t.errors.VALIDATION_ERROR);
      return;
    }
    setError(null);
    setPhase('saving');
    // Courses from before audience settings can still save other fields until an audience is entered.
    const { audience, ...rest } = v;
    const body = audience.targetAudience.trim().length >= 3 ? v : rest;
    let affected: { id: string; title: string }[];
    try {
      affected = (await bff(`/courses/${course.id}`, courseUpdateSchema, { method: 'PATCH', body })).affectedLessons;
    } catch (e) {
      setError(errText(t, e));
      setPhase('error');
      return;
    }
    setPhase('regenerating');
    setRegen({ total: affected.length, started: 0, failed: [] });
    let started = 0;
    const failed: string[] = [];
    for (const a of affected) {
      try {
        await bff(`/lessons/${a.id}/generate`, jobSchema, { method: 'POST', headers: { 'idempotency-key': `cs-${a.id}-${Date.now()}` } });
        started++;
      } catch {
        // ponytail: a lesson that can't regenerate (e.g. no topic) is listed for the teacher to open.
        failed.push(a.title || t.untitledLesson);
      }
      setRegen({ total: affected.length, started, failed: [...failed] });
    }
    setPhase('done');
    router.refresh();
  }

  const accents = ACCENTS[v.language];
  const f = t.fold;
  const levelText = (k: LevelKey) => {
    const x = v.audience[k];
    return x ? (t.aud.opts[k] as Record<string, string>)[x] : null;
  };
  // Recorded-voice choices narrate in one person's voice for every listener (the owner, else an editor).
  const recorded = v.narrationVoice === 'auto' || v.narrationVoice === 'mine';
  const narratorText = !recorded ? null : course.narrator ? t.voice.narratedBy.replace('{name}', course.narrator) : t.voice.narratedByNone;
  const voiceName = v.narrationVoice === 'auto' ? t.voice.auto : v.narrationVoice === 'mine' ? t.voice.mine : (t.voice.prebuilt as Record<string, string>)[v.narrationVoice];
  const audienceProps = {
    t,
    idPrefix: 's-aud',
    value: v.audience,
    onChange: (audience: Audience) => setV((cur) => ({ ...cur, audience })),
    context: { title: v.title, description: v.description },
    // Settings already have a language: the suggestion never switches it silently.
    onLanguage: () => undefined,
  };
  return (
    // Folding lessons: one group open at a time (native exclusive <details>), each closed one shows a one-line summary.
    <div className="flex w-full flex-col gap-3">
      <h2 className="sr-only">{t.settings}</h2>
      <div className="flex flex-col gap-1.5">
        <Fold name="info" open icon={BookOpen} image={imageSrc('logo')} tint="bg-[#E7EEFC] text-[#2456D6]" title={f.info} summary={[v.title, v.grade.trim() || null, v.language === 'ar' ? t.arabic : t.english, t.voice.accents[v.narrationAccent as keyof typeof t.voice.accents]]}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr]">
            <div className="flex flex-col gap-1.5 sm:col-span-2 xl:col-span-1">
              <Label htmlFor="s-title">{t.title}</Label>
              <Input id="s-title" value={v.title} maxLength={160} onChange={(e) => setV({ ...v, title: e.target.value })} className="h-11 rounded-xl" dir="auto" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="s-lang">{t.language}</Label>
              <NativeSelect
                id="s-lang"
                value={v.language}
                // A new language starts on its default accent.
                onChange={(e) => setV({ ...v, language: e.target.value as 'ar' | 'en', narrationAccent: '' })}
                className="h-11 rounded-xl"
              >
                <NativeSelectOption value="ar">{t.arabic}</NativeSelectOption>
                <NativeSelectOption value="en">{t.english}</NativeSelectOption>
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="s-accent">{t.voice.accent}</Label>
              <NativeSelect id="s-accent" value={v.narrationAccent} aria-describedby="s-accent-hint" onChange={(e) => setV({ ...v, narrationAccent: e.target.value })} className="h-11 rounded-xl">
                <NativeSelectOption value="">{t.voice.accents['']}</NativeSelectOption>
                {accents.map((a) => (
                  <NativeSelectOption key={a} value={a}>
                    {t.voice.accents[a]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          </div>
          <p id="s-accent-hint" className="sr-only">
            {t.saveRegenHint}
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="s-grade">{t.grade}</Label>
            <Input id="s-grade" value={v.grade} maxLength={40} placeholder={t.gradePh} onChange={(e) => setV({ ...v, grade: e.target.value })} className="h-11 rounded-xl" dir="auto" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="s-desc">{t.description}</Label>
            <Textarea id="s-desc" value={v.description} maxLength={2000} rows={2} onChange={(e) => setV({ ...v, description: e.target.value })} className="rounded-xl" dir="auto" />
          </div>
        </Fold>
        <Fold name="images" icon={ImageIcon} tint="bg-[#E7F3FB] text-[#1D6FA3]" title={f.images} summary={[imageAt.logoAt ? f.logo : null, imageAt.bannerAt ? f.banner : null].some(Boolean) ? [imageAt.logoAt ? f.logo : null, imageAt.bannerAt ? f.banner : null] : [f.notSet]}>
          <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
            {(['logo', 'banner'] as const).map((slot) => (
              <CourseImageField key={slot} slot={slot} label={slot === 'logo' ? f.logo : f.banner} src={imageSrc(slot)} busy={imageBusy === slot} disabled={!!imageBusy} upload={f.logoUpload} generate={f.logoGenerate} onFile={(file) => void changeImage(slot, file)} onGenerate={() => void changeImage(slot)} />
            ))}
          </div>
        </Fold>
        <Fold name="voice" icon={Volume2} tint="bg-[#FCF1DE] text-[#7A4E06]" title={f.voice} summary={[voiceName, narratorText]}>
          <VoiceSelect t={t} id="s-voice" value={v.narrationVoice} hasVoice={!!voiceNow?.voice} hint={t.voice.narrationVoiceHint} onChange={(narrationVoice) => setV({ ...v, narrationVoice: narrationVoice ?? 'auto' })} />
          {narratorText ? <p className="text-sm text-ink-muted">{narratorText}</p> : null}
          {voiceNow?.available ? (
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm text-ink-muted">{voiceNow.voice ? t.voice.voiceReady : t.voice.voiceNone}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => recorder.current?.showModal()} className="rounded-xl">
                <Mic aria-hidden="true" />
                {voiceNow.voice ? t.voice.rerecordVoice : t.voice.recordVoice}
              </Button>
            </div>
          ) : null}
        </Fold>
        <Fold name="students" icon={Users} tint="bg-[#F1ECFB] text-[#5B3FB0]" title={f.students} summary={[v.audience.targetAudience.trim() || f.notSet]}>
          <CourseAudienceFields part="students" {...audienceProps} />
        </Fold>
        <Fold name="style" icon={GraduationCap} tint="bg-[#E4F4E9] text-[#1E7A44]" title={f.style} summary={LEVEL_KEYS.map(levelText).some(Boolean) ? LEVEL_KEYS.map(levelText) : [t.aud.aiDecides]}>
          <CourseAudienceFields part="style" {...audienceProps} />
        </Fold>
        <Fold name="certificate" icon={Award} tint="bg-[#FCF1DE] text-[#7A4E06]" title={t.certificate.label} summary={[t.certificate.templates[v.certificate], v.certificate === 'none' ? null : t.certificate.after]}>
          <CertificateSummary t={t.certificate} lang={lang} title={v.title} cert={cert} value={v.certificate} disabled={busy} onChange={(certificate) => setV({ ...v, certificate })} />
        </Fold>
        <Fold name="prereq" icon={ListChecks} tint="bg-[#F3F5F9] text-ink-muted" title={f.prereq} summary={[v.audience.prerequisites.trim() || f.notSet]}>
          <CourseAudienceFields part="prereq" {...audienceProps} />
        </Fold>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-[#F4C7C1] bg-[#FFFAF9] px-4 py-2 dark:bg-panel">
        <span className="flex min-w-0 flex-1 flex-col">
          <strong className="text-sm font-semibold text-[#A0281C] dark:text-danger">{f.danger}</strong>
          <span className="text-[12.5px] text-ink-muted">{f.dangerHint}</span>
        </span>
        <Button
          type="button"
          variant="outline"
          className="rounded-xl border-[#F4C7C1] bg-white text-[#A0281C] hover:bg-danger-soft hover:text-danger dark:bg-transparent"
          onClick={async () => {
            if (!confirm(t.confirmDelete)) return;
            await bff(`/courses/${course.id}`, courseSchema.optional(), { method: 'DELETE' });
            router.push(`/${lang}/teacher/courses`);
          }}
        >
          <Trash2 aria-hidden="true" />
          {t.deleteCourse}
        </Button>
      </div>
      {voiceNow?.available ? (
        // Native modal dialog: focus trap, Escape and backdrop for free; the panel itself doesn't grow.
        <dialog ref={recorder} aria-labelledby="s-voice-title" className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-2xl bg-page p-0 text-ink shadow-card">
          <div className="flex max-h-[90vh] flex-col gap-3 overflow-y-auto p-5">
            <div className="flex items-center gap-2">
              <h3 id="s-voice-title" className="flex-1 text-lg font-semibold">
                {t.voice.title}
              </h3>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={t.voice.close} onClick={() => recorder.current?.close()} className="rounded-lg">
                <X aria-hidden="true" />
              </Button>
            </div>
            <p className="text-sm text-ink-muted">{t.voice.recordIn.replace('{lang}', v.language === 'ar' ? t.arabic : t.english)}</p>
            {/* Keyed by language so switching the course language starts the recording over in that language. */}
            <VoiceSetup key={v.language} t={t} lang={v.language} initial={voiceNow} onChange={setVoiceNow} />
          </div>
        </dialog>
      ) : null}
      {/* The save bar shows while there is something to save or report. */}
      {dirty || phase !== 'idle' || error ? (
      <div className="sticky bottom-0 flex flex-col gap-1.5 rounded-2xl border border-[#E7DCC6] bg-white px-3 py-2.5 shadow-[0_-10px_24px_-20px_rgba(60,45,20,.5)] dark:border-line dark:bg-panel">
        <div className="flex flex-wrap items-center gap-2.5">
          {dirty && !busy ? (
            <span className="flex items-center gap-1.5 text-[13px] text-[#7A4E06]">
              <span className="size-2 rounded-full bg-[#E9A23B]" aria-hidden="true" />
              {t.unsavedChanges}
            </span>
          ) : null}
          <span className="flex-1" />
          <Button type="button" variant="ghost" disabled={!dirty || busy} onClick={() => setV(saved)} className="rounded-xl text-ink-muted">
            <Undo2 aria-hidden="true" />
            {f.cancel}
          </Button>
          <Button type="button" disabled={!dirty || busy} onClick={() => void save()} className="rounded-xl">
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
            {f.save}
          </Button>
        </div>
        {dirty && !busy && (v.narrationAccent !== saved.narrationAccent || v.language !== saved.language) ? <p className="text-[13px] text-subtle">{t.saveRegenHint}</p> : null}
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        {phase === 'regenerating' ? (
          <p role="status" className="flex items-center gap-2 text-sm text-ink-muted">
            <RefreshCw className="size-4 animate-spin" aria-hidden="true" />
            {t.regenerating.replace('{n}', String(regen.total))}
          </p>
        ) : phase === 'done' ? (
          <p role="status" className="text-sm text-subtle">
            {regen.started ? t.aud.regenerated.replace('{n}', String(regen.started)) : t.saved}
            {regen.failed.length ? (
              <span className="mt-1 block text-[#7A4E06]" dir="auto">
                {regen.failed.join(' · ')}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
      ) : null}
    </div>
  );
}

/** One course image (square logo or wide banner): its preview, an upload button and "Generate with AI". */
function CourseImageField({ slot, label, src, busy, disabled, upload, generate, onFile, onGenerate }: { slot: CourseImageSlot; label: string; src: string | null; busy: boolean; disabled: boolean; upload: string; generate: string; onFile: (f: File) => void; onGenerate: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex min-w-0 flex-col gap-1.5" role="group" aria-label={label}>
      <span className="text-sm leading-none font-medium select-none">{label}</span>
      <div className="flex items-center gap-2">
        <div className={`flex flex-none items-center justify-center overflow-hidden rounded-xl border border-line bg-field ${slot === 'logo' ? 'size-16' : 'aspect-video h-16'}`}>
          {busy ? (
            <Loader2 className="size-4 animate-spin text-ink-muted" aria-hidden="true" />
          ) : src ? (
            // eslint-disable-next-line @next/next/no-img-element -- private, session-authenticated image
            <img src={src} alt="" className="size-full object-cover" />
          ) : (
            <ImageIcon className="size-5 text-subtle" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-col gap-1">
          <Input
            ref={input}
            type="file"
            accept={COURSE_IMAGE_ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onFile(file);
            }}
          />
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => input.current?.click()} className="justify-start rounded-lg">
            <ImagePlus aria-hidden="true" />
            {upload}
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onGenerate} className="justify-start rounded-lg">
            <Sparkles aria-hidden="true" />
            {generate}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** One folding settings group: a header with icon, title and a one-line summary (shown while closed). */
/** "Summary + numbers": the chosen design, when it's given, how many got it, and the designs to change to. */
function CertificateSummary({ t, lang, title, cert, value, disabled, onChange }: { t: T['certificate']; lang: 'ar' | 'en'; title: string; cert: CertInfo; value: CertificateTemplate; disabled: boolean; onChange: (v: CertificateTemplate) => void }) {
  const pickRef = useRef<HTMLDialogElement>(null);
  const previewRef = useRef<HTMLDialogElement>(null);
  const [shown, setShown] = useState<CertDesign>('classic');
  const design: CertDesign | null = value === 'none' ? null : value;
  const art = { lang, labels: cert.labels, d: sampleCert(t, title, cert.stats.teacher, cert.lessons) };
  const stats = [
    { label: t.issued, n: cert.stats.issued, hint: t.issuedHint, icon: Award, tint: 'bg-[#E4F4E9] text-[#1C6B3A]' },
    { label: t.waiting, n: cert.stats.learning, hint: t.waitingHint, icon: Hourglass, tint: 'bg-[#FCF1DE] text-[#7A4E06]' },
  ];
  return (
    <>
      <div className="flex flex-wrap gap-4">
        {design ? <CertThumb design={design} {...art} /> : null}
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-2">
          <div className="flex items-center gap-2">
            <b className="text-[15px]">{t.templates[value]}</b>
            <span className="flex-1" />
            {/* Off = 'none'; turning it back on starts from Classic. */}
            <label className="flex items-center gap-2 text-[12.5px] font-medium">
              <span className={design ? 'text-[#1C6B3A]' : 'text-ink-muted'}>{design ? t.on : t.off}</span>
              <NativeSwitch checked={!!design} disabled={disabled} aria-label={t.label} onChange={(e) => onChange(e.target.checked ? 'classic' : 'none')} />
            </label>
          </div>
          <p className="text-[13px] leading-relaxed text-subtle">{design ? `${t.desc[design]} ${t.given.replace('{name}', cert.stats.teacher)}` : t.none}</p>
          <div className="mt-auto flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={!design} aria-haspopup="dialog" onClick={() => pickRef.current?.showModal()} className="h-8 rounded-[10px] border-[#DFE4EC] bg-white dark:bg-panel">
              <Palette aria-hidden="true" />
              {t.change}
            </Button>
            {design ? (
              <>
                <Button type="button" variant="outline" size="sm" onClick={() => {
                    setShown(design);
                    previewRef.current?.showModal();
                  }} className="h-8 rounded-[10px] border-[#DFE4EC] bg-white dark:bg-panel">
                  <Eye aria-hidden="true" />
                  {t.preview}
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </div>
      {design ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {stats.map(({ label, n, hint, icon: Icon, tint }) => (
            <div key={label} className="flex flex-col gap-1 rounded-2xl border border-[#EFE6D4] p-4 dark:border-line">
              <span className="flex items-center gap-2 text-[13px] font-medium">
                <span className={`flex size-7 items-center justify-center rounded-lg ${tint}`}>
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
                {label}
              </span>
              <b className="text-[28px] leading-tight tabular-nums">{new Intl.NumberFormat(lang).format(n)}</b>
              <span className="text-[12px] text-subtle">{hint}</span>
            </div>
          ))}
        </div>
      ) : null}
      {/* The designs in a popup; picking one applies it and closes. */}
      <dialog
        ref={pickRef}
        aria-label={t.change}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="m-auto max-h-[90vh] w-[min(64rem,90vw)] max-w-none flex-col gap-3 rounded-2xl bg-page p-4 text-ink shadow-[0_24px_80px_rgba(15,23,42,.35)] open:flex"
      >
        <div className="flex items-center gap-2">
          <h3 className="flex-1 text-base font-semibold">{t.change}</h3>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t.close} title={t.close} onClick={() => pickRef.current?.close()} className="rounded-lg">
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="min-h-0 overflow-y-auto">
          <CertificatePicker
            t={t}
            name="s-certificate"
            value={value}
            disabled={disabled}
            onChange={(k) => {
              onChange(k);
              pickRef.current?.close();
            }}
            art={art}
          />
        </div>
      </dialog>
      {/* The full certificate, fitted to 90% of the window; Esc, the close button or a click outside dismisses it. */}
      <dialog
        ref={previewRef}
        aria-label={t.designs}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="m-auto h-[90vh] max-h-none w-[90vw] max-w-none flex-col gap-3 rounded-2xl bg-page p-4 text-ink shadow-[0_24px_80px_rgba(15,23,42,.35)] open:flex"
      >
        <div className="flex flex-wrap items-center gap-1">
          {CERT_DESIGNS.map((k) => (
            <Button key={k} type="button" variant="ghost" size="sm" aria-pressed={shown === k} onClick={() => setShown(k)} className={cn('rounded-xl', shown === k && 'bg-white text-brand shadow-card dark:bg-panel')}>
              {k === design ? <Check aria-hidden="true" /> : <Palette aria-hidden="true" />}
              {t.templates[k]}
            </Button>
          ))}
          <span className="flex-1" />
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t.close} title={t.close} onClick={() => previewRef.current?.close()} className="rounded-lg">
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="min-h-0 flex-1">
          <CertFrame design={shown} {...art} className="drop-shadow-[0_8px_24px_rgba(15,23,42,.18)]" />
        </div>
      </dialog>
    </>
  );
}

function Fold({ name, open, icon: Icon, image, tint, title, summary, children }: { name: string; open?: boolean; icon: LucideIcon; image?: string | null; tint: string; title: string; summary: (string | null | undefined)[]; children: ReactNode }) {
  return (
    <details name="course-settings" open={open} className="group overflow-hidden rounded-2xl border border-[#E7DCC6] bg-white open:border-[#CBD8F3] dark:border-line dark:bg-panel" data-fold={name}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- private, session-authenticated image
          <img src={image} alt="" className="size-8 flex-none rounded-[10px] object-cover" />
        ) : (
          <span className={`flex size-8 flex-none items-center justify-center rounded-[10px] ${tint}`}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
        <strong className="text-[15px] font-semibold">{title}</strong>
        <span className="min-w-0 flex-1 truncate text-end text-[13px] text-ink-muted" dir="auto">
          {summary.filter(Boolean).join(' · ')}
        </span>
        <ChevronDown className="size-4 flex-none text-ink-muted transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="flex flex-col gap-3 px-4 pb-4">{children}</div>
    </details>
  );
}

/** Narration voice picker. `inherit` adds "Same as the course" (null) for lesson overrides. */
export function VoiceSelect({ t, id, value, hasVoice, hint, inherit, onChange }: { t: T; id: string; value: string | null; hasVoice: boolean; hint: string; inherit?: boolean; onChange: (v: string | null) => void }) {
  const v = t.voice;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{v.narrationVoice}</Label>
      <NativeSelect id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} aria-describedby={`${id}-hint`} className="h-11 rounded-xl">
        {inherit ? <NativeSelectOption value="">{v.sameAsCourse}</NativeSelectOption> : null}
        <NativeSelectOption value="auto">{v.auto}</NativeSelectOption>
        <NativeSelectOption value="mine">
          {v.mine}
          {hasVoice ? '' : ` ${v.noVoiceYet}`}
        </NativeSelectOption>
        {PREBUILT_VOICES.map((name) => (
          <NativeSelectOption key={name} value={name}>
            {v.prebuilt[name]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <p id={`${id}-hint`} className={inherit ? 'text-xs text-subtle' : 'sr-only'}>
        {hint}
      </p>
    </div>
  );
}
