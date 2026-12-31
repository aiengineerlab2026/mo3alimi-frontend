'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { bff } from './client-api';
import { progressSig } from './generation-progress';
import { assessmentListSchema, lessonDetailSchema } from './types';

/**
 * While background work runs (lesson parts, its exam), keeps the server-rendered page current so loading clears by
 * itself. With `watch` (the lesson and its rendered state) it polls two small reads and re-renders only on a change;
 * without it, it re-renders on every tick.
 */
export function RefreshWhile({ active, every = 4000, watch }: { active: boolean; every?: number; watch?: { lessonId: string; sig: string } }) {
  const router = useRouter();
  const lessonId = watch?.lessonId;
  const sig = watch?.sig;
  useEffect(() => {
    if (!active) return;
    const tick = async () => {
      if (!lessonId) return router.refresh();
      const [d, a] = await Promise.all([bff(`/lessons/${lessonId}`, lessonDetailSchema), bff(`/lessons/${lessonId}/assessments`, assessmentListSchema)]);
      if (progressSig(d.lesson, a.items, lessonId) !== sig) router.refresh();
    };
    const h = setInterval(() => void tick().catch(() => {}), every);
    return () => clearInterval(h);
  }, [active, every, router, lessonId, sig]);
  return null;
}
