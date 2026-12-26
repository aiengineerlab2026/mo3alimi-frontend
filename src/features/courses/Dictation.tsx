'use client';

import { Mic, Square } from 'lucide-react';
import { cn } from 'cn';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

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
 * Mic toggle for a text field: dictates in the page language and appends each finished phrase. The browser asks for
 * microphone permission and runs the recognizer; we never upload audio. Nothing is sent until the user presses send.
 * Hidden where the browser has no speech recognition.
 */
export function MicButton({ labels, onText, disabled, className }: { labels: { dictate: string; stop: string; denied: string; error: string }; onText: (text: string) => void; disabled?: boolean; className?: string }) {
  const rec = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    // Feature detection must run in the browser after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(getCtor() !== null);
    return () => rec.current?.abort();
  }, []);

  if (!supported) return null;

  const toggle = () => {
    if (rec.current) return rec.current.stop();
    const Ctor = getCtor();
    if (!Ctor) return;
    setError(null);
    const r = new Ctor();
    r.lang = document.documentElement.lang === 'ar' ? 'ar-EG' : 'en-US';
    r.interimResults = false;
    r.continuous = true;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res?.isFinal && res[0].transcript.trim()) onText(res[0].transcript.trim());
      }
    };
    r.onerror = (e) => setError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? labels.denied : e.error === 'no-speech' || e.error === 'aborted' ? null : labels.error);
    r.onend = () => {
      setListening(false);
      rec.current = null;
    };
    rec.current = r;
    r.start();
    setListening(true);
  };

  const label = listening ? labels.stop : labels.dictate;
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        disabled={disabled && !listening}
        onClick={toggle}
        aria-pressed={listening}
        aria-label={label}
        title={error ?? label}
        className={cn(className, listening && 'bg-danger-soft text-danger hover:bg-danger-soft hover:text-danger')}
      >
        {listening ? <Square className="size-4 animate-pulse" aria-hidden="true" /> : <Mic className="size-[18px]" aria-hidden="true" />}
      </Button>
      {error ? (
        <span role="alert" className="truncate text-xs text-danger">
          {error}
        </span>
      ) : null}
    </>
  );
}
