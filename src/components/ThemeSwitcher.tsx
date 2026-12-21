'use client';

import { Check, Moon, Sun } from 'lucide-react';
import { cn } from 'cn';
import { accents, modes, type Accent, type Mode } from '@/lib/theme';
import { useTheme } from './ThemeProvider';

const swatch: Record<Accent, string> = {
  blue: 'bg-[#2456d6]',
  red: 'bg-[#c62828]',
  green: 'bg-[#1d7a4f]',
};

/** Light/dark + blue/red/green, always visible. Writes an allowlisted cookie so the next SSR paint matches. */
export function ThemeSwitcher({ compact, className }: { compact?: boolean; className?: string }) {
  const { mode, accent, labels, setMode, setAccent } = useTheme();
  const ModeIcon = mode === 'dark' ? Moon : Sun;

  if (compact) {
    return (
      <div role="group" aria-label={labels.appearance} className={cn('flex flex-col items-center gap-2 py-1', className)}>
        <button
          type="button"
          aria-label={mode === 'dark' ? labels.light : labels.dark}
          onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}
          className="flex size-9 items-center justify-center rounded-xl text-brand hover:bg-surface focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ModeIcon className="size-4" aria-hidden="true" />
        </button>
        <div className="flex flex-col gap-1.5" role="radiogroup" aria-label={labels.color}>
          {accents.map((item) => (
            <AccentDot key={item} item={item} current={accent} onSelect={setAccent} label={labels[item]} size="sm" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div role="group" aria-label={labels.appearance} className={cn('flex flex-col gap-3 rounded-2xl border border-line bg-panel p-3', className)}>
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-subtle">{labels.mode}</p>
        <div className="grid grid-cols-2 gap-1" role="group" aria-label={labels.mode}>
          {modes.map((item) => (
            <ModeButton key={item} item={item} current={mode} onSelect={setMode} label={labels[item]} />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-subtle">{labels.color}</p>
        <div className="flex flex-wrap gap-2 pt-0.5" role="radiogroup" aria-label={labels.color}>
          {accents.map((item) => (
            <AccentDot key={item} item={item} current={accent} onSelect={setAccent} label={labels[item]} />
          ))}
        </div>
      </div>
    </div>
  );
}

function AccentDot({
  item,
  current,
  onSelect,
  label,
  size = 'md',
}: {
  item: Accent;
  current: Accent;
  onSelect: (accent: Accent) => void;
  label: string;
  size?: 'sm' | 'md';
}) {
  const selected = item === current;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      onClick={() => onSelect(item)}
      className={cn(
        'flex items-center justify-center rounded-full ring-2 ring-offset-2 ring-offset-panel transition-[box-shadow] duration-200',
        'focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        size === 'sm' ? 'size-7' : 'size-9',
        selected ? 'ring-brand' : 'ring-transparent hover:ring-line',
        swatch[item],
      )}
    >
      {selected ? <Check className={cn('text-white', size === 'sm' ? 'size-3.5' : 'size-4')} aria-hidden="true" /> : null}
    </button>
  );
}

function ModeButton({ item, current, onSelect, label }: { item: Mode; current: Mode; onSelect: (mode: Mode) => void; label: string }) {
  const active = item === current;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onSelect(item)}
      className={cn(
        'flex h-9 items-center justify-center rounded-xl text-sm font-medium transition-[background-color,color] duration-200',
        'focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        active ? 'bg-brand-soft text-brand-strong' : 'text-ink-muted hover:bg-surface hover:text-ink',
      )}
    >
      {label}
    </button>
  );
}
