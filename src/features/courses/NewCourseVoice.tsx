'use client';

import { AudioLines } from 'lucide-react';
import { useState } from 'react';
import { EmptyPanel } from '@/components/page-layout';
import type { Dictionary } from '@/i18n/get-dictionary';
import type { VoiceStatus } from './types';
import { VoiceSetup } from './VoiceSetup';

/** While the course is built in the chat, the workspace offers to record the teacher's narration voice once. */
export function NewCourseVoice({ t, lang, status }: { t: Dictionary['courses']; lang: 'ar' | 'en'; status: VoiceStatus }) {
  const [skipped, setSkipped] = useState(false);
  if (skipped || !status.available || status.voice) return <EmptyPanel />;
  return (
    <section aria-labelledby="new-voice" className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-6 lg:p-8">
      <h2 id="new-voice" className="flex items-center gap-2.5 text-xl font-semibold">
        <span className="flex size-9 items-center justify-center rounded-xl bg-amber-soft text-[#7A4E06]">
          <AudioLines className="size-5" aria-hidden="true" />
        </span>
        {t.voice.title}
      </h2>
      <VoiceSetup t={t} lang={lang} initial={status} onSkip={() => setSkipped(true)} />
    </section>
  );
}
