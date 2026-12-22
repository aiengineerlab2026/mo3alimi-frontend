'use client';

import { Mic, Square, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Dictionary } from '@/i18n/get-dictionary';

// Minimal typing for the Web Speech API (not in lib.dom for all browsers).
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

const getCtor = (): RecognitionCtor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/**
 * Dictation into a text field. The browser asks for microphone permission on start;
 * audio is handled by the browser's recognizer and never uploaded by us. Transcripts are
 * appended for the teacher to review: nothing is submitted automatically.
 */
export function DictationButton({ t, lang, onText }: { t: Dictionary['courses']; lang: 'ar' | 'en'; onText: (text: string) => void }) {
  const rec = useRef<Recognition | null>(null);
  const cancelled = useRef(false);
  const [state, setState] = useState<'idle' | 'listening'>('idle');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    // Feature detection must run in the browser after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(getCtor() !== null);
    return () => rec.current?.abort();
  }, []);

  if (!supported) return <p className="text-xs text-subtle">{t.micUnsupported}</p>;

  const start = () => {
    const Ctor = getCtor();
    if (!Ctor) return;
    setError(null);
    cancelled.current = false;
    const r = new Ctor();
    r.lang = lang === 'ar' ? 'ar-EG' : 'en-US';
    r.interimResults = true;
    r.continuous = true;
    let finalText = '';
    r.onresult = (e) => {
      let live = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (!res) continue;
        if (res.isFinal) finalText += res[0].transcript;
        else live += res[0].transcript;
      }
      setInterim(finalText + live);
    };
    r.onerror = (e) => {
      setError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? t.micDenied : e.error === 'no-speech' || e.error === 'aborted' ? null : t.micError);
    };
    r.onend = () => {
      if (!cancelled.current && finalText.trim()) onText(finalText.trim());
      setInterim('');
      setState('idle');
      rec.current = null;
    };
    rec.current = r;
    r.start();
    setState('listening');
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {state === 'idle' ? (
          <Button type="button" variant="outline" size="sm" onClick={start} className="rounded-full">
            <Mic aria-hidden="true" />
            {t.dictate}
          </Button>
        ) : (
          <>
            <span className="flex items-center gap-2 rounded-full bg-danger-soft px-3 py-1 text-xs font-medium text-danger" role="status">
              <span className="size-2 animate-pulse rounded-full bg-danger" aria-hidden="true" />
              {t.listening}
            </span>
            <Button type="button" size="sm" onClick={() => rec.current?.stop()} className="rounded-full">
              <Square aria-hidden="true" />
              {t.stopDictation}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                cancelled.current = true;
                rec.current?.abort();
              }}
              className="rounded-full"
            >
              <X aria-hidden="true" />
              {t.cancelDictation}
            </Button>
          </>
        )}
      </div>
      {interim ? <p className="rounded-lg bg-field px-3 py-2 text-sm text-ink-muted italic">{interim}</p> : null}
      {error ? <p className="text-xs text-danger" role="alert">{error}</p> : null}
    </div>
  );
}
