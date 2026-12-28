'use client';

import { Loader2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff } from './client-api';
import { LEVELS, recommendationSchema, type Audience, type AudienceOverride, type LevelKey } from './types';

type T = Dictionary['courses'];
export const LEVEL_KEYS = Object.keys(LEVELS) as LevelKey[];
const KEYS = LEVEL_KEYS;
const INHERIT = '__inherit';

/** One level select. `inherit` adds a "course setting" choice whose value is undefined. */
export function LevelSelect({ t, k, id, value, onChange, inherit, disabled }: { t: T; k: LevelKey; id: string; value: string | null | undefined; onChange: (v: string | null | undefined) => void; inherit?: string | null; disabled?: boolean }) {
  const opts = t.aud.opts[k] as Record<string, string>;
  const label = (v: string | null) => (v ? (opts[v] ?? v) : t.aud.aiDecides);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{t.aud[k]}</Label>
      <NativeSelect
        id={id}
        value={value === undefined ? INHERIT : (value ?? '')}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value === INHERIT ? undefined : e.target.value || null)}
        className="h-10 w-full rounded-xl"
      >
        {inherit !== undefined ? <NativeSelectOption value={INHERIT}>{t.aud.inherit.replace('{value}', label(inherit))}</NativeSelectOption> : null}
        <NativeSelectOption value="">{t.aud.aiDecides}</NativeSelectOption>
        {LEVELS[k].map((v) => (
          <NativeSelectOption key={v} value={v}>
            {opts[v]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

function OptionalText({ t, id, value, onChange, placeholders, disabled }: { t: T; id: string; value: { prerequisites: string; priorKnowledge: string }; onChange: (k: 'prerequisites' | 'priorKnowledge', v: string) => void; placeholders?: { prerequisites: string; priorKnowledge: string }; disabled?: boolean }) {
  return (
    <details className="group rounded-xl border border-line px-3 py-2" open={!!(value.prerequisites || value.priorKnowledge)}>
      <summary className="cursor-pointer text-sm font-medium">{t.aud.optional}</summary>
      <div className="mt-3 flex flex-col gap-3">
        {/* ponytail: "what learners already know" is no longer asked; a stored value still reaches the AI until it's cleared. */}
        {(['prerequisites'] as const).map((k) => (
          <div key={k} className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-${k}`}>{t.aud[k]}</Label>
            <Textarea id={`${id}-${k}`} rows={2} maxLength={2000} value={value[k]} disabled={disabled} placeholder={placeholders?.[k] || t.aud[`${k}Ph`]} onChange={(e) => onChange(k, e.target.value)} className="min-h-[4rem] rounded-xl" />
          </div>
        ))}
      </div>
    </details>
  );
}

/**
 * Course-level audience settings, one group at a time (the settings page folds each into its own card):
 * who the students are (plus "Suggest with AI", which fills the levels and, when clear, the language),
 * the teaching style levels, and the optional prerequisites. The teacher can change every value afterwards.
 */
export function CourseAudienceFields({
  t,
  part,
  value,
  onChange,
  context,
  onLanguage,
  idPrefix = 'aud',
  disabled,
  compact,
}: {
  t: T;
  part: 'students' | 'style' | 'prereq';
  value: Audience;
  onChange: (a: Audience) => void;
  /** Title and description sent with the suggestion request. */
  context: { title: string; description: string };
  /** Called with the suggested language, or null when the audience doesn't make it clear. */
  onLanguage: (lang: 'ar' | 'en' | null) => void;
  idPrefix?: string;
  disabled?: boolean;
  /** Leaves out the intro line (the new-course form keeps its basics short). */
  compact?: boolean;
}) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  const ready = value.targetAudience.trim().length >= 3;
  async function recommend() {
    setState('busy');
    try {
      const r = await bff('/courses/audience-recommendation', recommendationSchema, { method: 'POST', body: { title: context.title.trim(), description: context.description.trim(), targetAudience: value.targetAudience.trim() } });
      onChange({ ...value, difficulty: r.difficulty, vocabulary: r.vocabulary, depth: r.depth, style: r.style });
      onLanguage(r.language);
      setState('done');
    } catch {
      setState('failed');
    }
  }
  if (part === 'style') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {KEYS.map((k) => (
          <LevelSelect key={k} t={t} k={k} id={`${idPrefix}-${k}`} value={value[k]} disabled={disabled} onChange={(v) => onChange({ ...value, [k]: v ?? null })} />
        ))}
      </div>
    );
  }
  if (part === 'prereq') {
    return (
      <div className="flex flex-col gap-3">
        {(['prerequisites'] as const).map((k) => (
          <div key={k} className="flex flex-col gap-1.5">
            <Label htmlFor={`${idPrefix}-${k}`}>{t.aud[k]}</Label>
            <Textarea id={`${idPrefix}-${k}`} rows={2} maxLength={2000} value={value[k]} disabled={disabled} placeholder={t.aud[`${k}Ph`]} onChange={(e) => onChange({ ...value, [k]: e.target.value })} className="min-h-[4rem] rounded-xl" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {compact ? null : <p className="text-sm text-subtle">{t.aud.hint}</p>}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-target`}>{t.audience}</Label>
        <Textarea
          id={`${idPrefix}-target`}
          required
          minLength={3}
          maxLength={500}
          rows={2}
          value={value.targetAudience}
          disabled={disabled}
          placeholder={t.aud.audiencePh}
          aria-describedby={`${idPrefix}-target-hint`}
          onChange={(e) => onChange({ ...value, targetAudience: e.target.value })}
          className="min-h-[4rem] rounded-xl"
        />
        <p id={`${idPrefix}-target-hint`} className="text-xs text-subtle">
          {ready ? t.audienceHint : t.aud.missingAudience}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={!ready || state === 'busy' || disabled} onClick={() => void recommend()} className="rounded-xl">
          {state === 'busy' ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
          {state === 'busy' ? t.aud.recommending : t.aud.recommend}
        </Button>
        {state === 'done' || state === 'failed' ? (
          <span role="status" className={state === 'failed' ? 'text-xs text-danger' : 'text-xs text-subtle'}>
            {state === 'failed' ? t.aud.recommendFailed : t.aud.recommended}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** Lesson overrides: every field starts as "use the course setting". */
export function LessonAudienceFields({
  t,
  course,
  audience,
  override,
  onChange,
  disabled,
}: {
  t: T;
  course: Audience;
  audience: string;
  override: AudienceOverride;
  onChange: (audience: string, override: AudienceOverride) => void;
  disabled?: boolean;
}) {
  const set = (k: keyof AudienceOverride, v: string | null | undefined) => {
    const next = { ...override, [k]: v };
    if (v === undefined) delete next[k];
    onChange(audience, next);
  };
  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="sr-only">{t.aud.title}</legend>
      <p className="text-xs text-subtle">{t.aud.lessonHint}</p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="sec-aud-target">{t.audience}</Label>
        <Textarea
          id="sec-aud-target"
          rows={2}
          maxLength={500}
          value={audience}
          placeholder={course.targetAudience ? t.aud.lessonAudiencePh.replace('{value}', course.targetAudience) : t.aud.audiencePh}
          onChange={(e) => onChange(e.target.value, override)}
          className="min-h-[4rem] rounded-xl"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {KEYS.map((k) => (
          <LevelSelect key={k} t={t} k={k} id={`sec-aud-${k}`} value={override[k]} inherit={course[k]} onChange={(v) => set(k, v)} />
        ))}
      </div>
      {/* Empty text inherits the course value, shown as the placeholder. */}
      <OptionalText
        t={t}
        id="sec-aud"
        value={{ prerequisites: override.prerequisites ?? '', priorKnowledge: override.priorKnowledge ?? '' }}
        placeholders={{ prerequisites: course.prerequisites, priorKnowledge: course.priorKnowledge }}
        onChange={(k, v) => set(k, v.trim() ? v : undefined)}
      />
    </fieldset>
  );
}
