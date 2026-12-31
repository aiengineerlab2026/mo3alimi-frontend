'use client';

import { useEffect, useState } from 'react';
import { percentAt, type Stage } from './generation-progress';

export function GenerationPercent({ stage }: { stage: Stage }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);
  return <span className="tabular-nums">{percentAt(stage, now)}%</span>;
}
