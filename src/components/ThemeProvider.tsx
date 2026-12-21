'use client';

import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import type { Dictionary } from '@/i18n/get-dictionary';
import { persistUi, type Accent, type Mode } from '@/lib/theme';

type ThemeLabels = Dictionary['theme'];

const ThemeContext = createContext<{
  mode: Mode;
  accent: Accent;
  labels: ThemeLabels;
  setMode: (mode: Mode) => void;
  setAccent: (accent: Accent) => void;
} | null>(null);

export function ThemeProvider({
  initial,
  labels,
  children,
}: {
  initial: { mode: Mode; accent: Accent };
  labels: ThemeLabels;
  children: ReactNode;
}) {
  const [mode, setModeState] = useState<Mode>(initial.mode);
  const [accent, setAccentState] = useState<Accent>(initial.accent);

  const setMode = useCallback((next: Mode) => {
    setModeState(next);
    persistUi(next, accent);
  }, [accent]);

  const setAccent = useCallback((next: Accent) => {
    setAccentState(next);
    persistUi(mode, next);
  }, [mode]);

  const value = useMemo(() => ({ mode, accent, labels, setMode, setAccent }), [mode, accent, labels, setMode, setAccent]);
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme() {
  const ctx = use(ThemeContext);
  if (!ctx) throw new Error('useTheme requires ThemeProvider');
  return ctx;
}
