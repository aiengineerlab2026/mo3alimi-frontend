'use client';

import { AudioLines, CircleCheck, Loader2, MonitorSpeaker } from 'lucide-react';
import { useActionState } from 'react';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { Dictionary } from '@/i18n/get-dictionary';
import { setVoiceEngineAction, type ModelActionState } from './actions';

export interface VoiceSettings {
  engine: 'gemini' | 'browser';
  gemini: { status: 'ready' | 'missing_credentials' | 'missing_model'; modelId: string | null; voice: string };
}

/** Admin choice of the lesson narration voice: Gemini TTS (server) or the learner's browser voice. */
export function VoiceCard({ v, t }: { v: VoiceSettings; t: Dictionary['admin'] }) {
  const [state, action, saving] = useActionState<ModelActionState, FormData>(setVoiceEngineAction, {});
  const options = [
    { engine: 'gemini' as const, Icon: AudioLines, title: t.voiceGemini, body: t.voiceGeminiBody, disabled: v.gemini.status !== 'ready' },
    { engine: 'browser' as const, Icon: MonitorSpeaker, title: t.voiceBrowser, body: t.voiceBrowserBody, disabled: false },
  ];
  return (
    <Card className="mt-6 rounded-2xl shadow-none ring-line">
      <CardContent>
        <h2 className="text-lg font-semibold">{t.voiceTitle}</h2>
        <p className="mt-1 text-sm text-ink-muted">{t.voiceIntro}</p>
        <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
          {options.map(({ engine, Icon, title, body, disabled }) => {
            const selected = v.engine === engine;
            return (
              <Button
                key={engine}
                type="submit"
                name="engine"
                value={engine}
                variant="outline"
                aria-pressed={selected}
                disabled={saving || disabled || selected}
                className={cn('h-auto flex-col items-start gap-1 rounded-xl p-4 text-start whitespace-normal disabled:opacity-100', selected ? 'border-brand bg-brand-soft/40' : disabled && 'opacity-60')}
              >
                <span className="flex w-full items-center gap-2 font-semibold">
                  {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Icon aria-hidden="true" />}
                  {title}
                  {selected ? (
                    <Badge className="ms-auto">
                      <CircleCheck aria-hidden="true" />
                      {t.selected}
                    </Badge>
                  ) : null}
                </span>
                <span className="text-xs font-normal text-ink-muted">{body}</span>
                {engine === 'gemini' ? (
                  <span dir="ltr" className="font-mono text-xs font-normal text-subtle">
                    {v.gemini.status === 'ready' ? `${v.gemini.modelId} · ${v.gemini.voice}` : t[`status_${v.gemini.status}`]}
                  </span>
                ) : null}
              </Button>
            );
          })}
        </form>
        {state.code && !state.ok ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {t.voiceFailed}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
