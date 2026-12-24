'use client';

import { Check, Info, Loader2, Mic, Play, RotateCcw, Square, Trash2, Wand2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff, ClientApiError } from './client-api';
import { voiceSchema, type VoiceStatus } from './types';
import { recordingToWav, toBase64 } from './wav-encode';

type T = Dictionary['courses'];

/**
 * Recording scripts per recording language. The consent lines are Google's exact phrases (en-US, ar-XA): the provider
 * checks the recording against them, so they are never paraphrased. The greeting line follows them in the same recording.
 */
const SCRIPTS = {
  en: {
    locale: 'en-US',
    greeting: 'Hi, how are you?',
    consent: 'I am the owner of this voice and I consent to Google using this voice to create a synthetic voice model.',
    after: "Hi, how are you? Let's learn something new together today.",
  },
  ar: {
    locale: 'ar-XA',
    greeting: 'مرحبًا، كيف حالك؟',
    consent: 'أنا مالك هذا الصوت وأوافق على أن تستخدم Google هذا الصوت لإنشاء نموذج صوتي اصطناعي.',
    after: 'مرحبًا، كيف حالك؟ هيا نتعلّم شيئًا جديدًا معًا اليوم.',
  },
} as const;
/**
 * One recording serves as both of Google's clips: the consent statement (verified, at most 15 s) followed by the
 * greeting, which makes it long enough (at least 10 s) to be the voice sample too.
 */
const LIMITS = { min: 10, max: 15 } as const;
type Clip = { wav: Uint8Array; seconds: number; url: string };

/**
 * Records the teacher reading Google's consent statement and a greeting (one clip), and clones their voice for narration.
 * The backend validates the audio and the provider verifies consent; this is only the recording UI.
 */
export function VoiceSetup({ t, initial, lang, onSkip, onChange }: { t: T; initial: VoiceStatus; lang: 'ar' | 'en'; onSkip?: () => void; onChange?: (s: VoiceStatus) => void }) {
  const v = t.voice;
  const script = SCRIPTS[lang];
  const [status, setStatus] = useState(initial);
  const [agree, setAgree] = useState(false);
  const [clip, setClip] = useState<Clip | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(!status.voice);

  if (!status.available) return <p className="text-sm text-subtle">{v.unavailable}</p>;

  async function create() {
    if (!clip) return;
    setBusy(true);
    setError(null);
    try {
      const next = await bff('/voice', voiceSchema, { method: 'PUT', body: { consent: toBase64(clip.wav), source: toBase64(clip.wav), consentLocale: script.locale } });
      setStatus(next);
      onChange?.(next);
      setRecording(false);
      setClip(undefined);
    } catch (e) {
      const code = e instanceof ClientApiError ? e.code : '';
      setError((v as Record<string, unknown>)[code] as string | undefined ?? (t.errors as Record<string, string>)[code] ?? v.failed);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(v.confirmRemove)) return;
    setBusy(true);
    try {
      await bff('/voice', z.unknown(), { method: 'DELETE' });
      setStatus({ ...status, voice: null });
      onChange?.({ ...status, voice: null });
      setRecording(true);
    } catch {
      setError(v.failed);
    } finally {
      setBusy(false);
    }
  }

  if (status.voice && !recording) {
    return (
      <div className="flex flex-col gap-3">
        <p className="flex items-center gap-2 font-medium text-success">
          <Check className="size-4" aria-hidden="true" />
          {v.ready}
        </p>
        <p className="text-sm text-subtle">{v.readySince}</p>
        <PreviewButtons t={t} />
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setRecording(true)} className="rounded-xl">
            <Mic aria-hidden="true" />
            {v.replace}
          </Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void remove()} className="rounded-xl border-danger/30 text-danger hover:bg-danger-soft hover:text-danger">
            <Trash2 aria-hidden="true" />
            {v.remove}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-muted">{v.intro}</p>
      <label className="flex items-start gap-2 text-sm">
        {/* Native checkbox: Base UI's renders an inline style the nonce CSP blocks. */}
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 flex-none accent-brand" />
        {v.agree}
      </label>
      <RecordStep t={t} label={v.step1} lang={lang} script={`${script.consent} ${script.after}`} guide={v.guide} greeting={script.greeting} limits={LIMITS} disabled={!agree || busy} clip={clip} onClip={setClip} />
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!agree || busy || !clip} onClick={() => void create()} className="rounded-xl">
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Wand2 aria-hidden="true" />}
          {busy ? v.creating : v.create}
        </Button>
        {status.voice ? (
          <Button type="button" variant="ghost" onClick={() => setRecording(false)} className="rounded-xl">
            <X aria-hidden="true" />
            {v.cancel}
          </Button>
        ) : onSkip ? (
          <Button type="button" variant="ghost" onClick={onSkip} className="rounded-xl">
            <X aria-hidden="true" />
            {v.skip}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function RecordStep({ t, label, lang, script, guide, greeting, limits, disabled, clip, onClip }: { t: T; label: string; lang: 'ar' | 'en'; script: string; guide?: string; greeting?: string; limits: { min: number; max: number }; disabled: boolean; clip?: Clip; onClip: (c: Clip) => void }) {
  const v = t.voice;
  const [live, setLive] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
    rec.current?.stream.getTracks().forEach((tr) => tr.stop());
  }, []);
  useEffect(() => () => {
    if (clip) URL.revokeObjectURL(clip.url);
  }, [clip]);

  async function start() {
    setError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch {
      setError(v.micDenied);
      return;
    }
    const chunks: Blob[] = [];
    const r = new MediaRecorder(stream);
    r.ondataavailable = (e) => chunks.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      if (timer.current) clearInterval(timer.current);
      setLive(false);
      const blob = new Blob(chunks, { type: r.mimeType });
      void recordingToWav(blob).then(
        ({ wav, seconds }) => {
          if (seconds < limits.min) {
            setError(v.tooShort.replace('{n}', String(limits.min)));
            return;
          }
          onClip({ wav, seconds, url: URL.createObjectURL(new Blob([wav.slice().buffer], { type: 'audio/wav' })) });
        },
        () => setError(v.VOICE_BAD_AUDIO),
      );
    };
    rec.current = r;
    const began = Date.now();
    setElapsed(0);
    timer.current = setInterval(() => {
      const s = (Date.now() - began) / 1000;
      setElapsed(s);
      if (s >= limits.max) r.stop(); // the provider's upper bound
    }, 250);
    r.start();
    setLive(true);
  }

  return (
    <fieldset className="flex flex-col gap-2 rounded-xl border border-line bg-white p-3 dark:bg-panel">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      {guide ? (
        // Shown next to the recorder: what to say first, and why.
        <p role="note" className="flex gap-2 rounded-lg border border-amber/40 bg-amber-soft px-3 py-2 text-[13px] leading-relaxed text-[#7A4E06]">
          <Info className="mt-0.5 size-4 flex-none" aria-hidden="true" />
          <span>
            {/* The greeting is in the recording language; bdi keeps its direction inside the UI-language sentence. */}
            {guide.split('{greeting}')[0]}
            <bdi lang={lang} className="font-semibold">
              {greeting}
            </bdi>
            {guide.split('{greeting}')[1]}
          </span>
        </p>
      ) : null}
      <p lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className="rounded-lg bg-surface px-3 py-2 text-[15px] leading-relaxed">
        {script}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {live ? (
          <Button type="button" variant="outline" onClick={() => rec.current?.stop()} className="rounded-xl border-danger/40 text-danger">
            <Square aria-hidden="true" />
            {v.stop}
          </Button>
        ) : (
          <Button type="button" variant={clip ? 'outline' : 'default'} disabled={disabled} onClick={() => void start()} className="rounded-xl">
            {clip ? <RotateCcw aria-hidden="true" /> : <Mic aria-hidden="true" />}
            {clip ? v.rerecord : v.record}
          </Button>
        )}
        <span role="timer" aria-live="off" className="text-sm text-ink-muted tabular-nums">
          {live ? v.seconds.replace('{n}', elapsed.toFixed(0)) + ` / ${limits.max}` : clip ? v.seconds.replace('{n}', clip.seconds.toFixed(1)) : null}
        </span>
        {clip && !live ? <audio controls src={clip.url} className="h-9 max-w-full" /> : null}
      </div>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
    </fieldset>
  );
}

/** The fixed greeting in the cloned voice, in each course language (the backend picks the text). */
function PreviewButtons({ t }: { t: T }) {
  const v = t.voice;
  const [busy, setBusy] = useState<'ar' | 'en' | null>(null);
  const [error, setError] = useState(false);
  async function play(language: 'ar' | 'en') {
    setBusy(language);
    setError(false);
    try {
      const res = await fetch('/api/v1/voice/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ language }), cache: 'no-store' });
      if (!res.ok) throw new Error('preview');
      const url = URL.createObjectURL(await res.blob());
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{v.preview}</span>
      <div className="flex flex-wrap gap-2">
        {(['en', 'ar'] as const).map((l) => (
          <Button key={l} type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void play(l)} className="rounded-xl">
            {busy === l ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Play className="rtl:-scale-x-100" aria-hidden="true" />}
            {v.previewIn.replace('{lang}', l === 'ar' ? t.arabic : t.english)}
          </Button>
        ))}
      </div>
      {error ? <p role="alert" className="text-sm text-danger">{v.failed}</p> : null}
    </div>
  );
}
