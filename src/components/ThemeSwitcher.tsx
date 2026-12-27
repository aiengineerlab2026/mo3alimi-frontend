'use client';

import { Check, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from 'cn';
import { accents, modes, type Accent, type Mode } from '@/lib/theme';
import { useTheme } from './ThemeProvider';

const swatch: Record<Accent, string> = {
  blue: 'bg-[#2456d6]',
  red: 'bg-[#c62828]',
  green: 'bg-[#1d7a4f]',
};

/** Light/dark + blue/red/green, always visible. Writes an allowlisted cookie so the next SSR paint matches. */
export function ThemeSwitcher({ compact, inverse, className }: { compact?: boolean; /** On the deep menu background. */ inverse?: boolean; className?: string }) {
  const { mode, accent, labels, setMode, setAccent } = useTheme();
  const ModeIcon = mode === 'dark' ? Moon : Sun;

  if (compact) {
    return (
      <div role="group" aria-label={labels.appearance} className={cn('flex flex-col items-center gap-2 py-1', className)}>
        <Button variant="ghost"
          type="button"
          aria-label={mode === 'dark' ? labels.light : labels.dark}
          onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}
          className={cn('flex size-9 items-center justify-center rounded-xl focus-visible:ring-3 focus-visible:outline-none', inverse ? 'text-white hover:bg-white/10 focus-visible:ring-white/60' : 'text-brand hover:bg-surface focus-visible:ring-ring/50')}
        >
          <ModeIcon className="size-4" aria-hidden="true" />
        </Button>
        <div className="flex flex-col gap-1.5" role="radiogroup" aria-label={labels.color}>
          {accents.map((item) => (
            <AccentDot key={item} item={item} current={accent} onSelect={setAccent} label={labels[item]} size="sm" inverse={inverse} />
          ))}
        </div>
      </div>
    );
  }

  if (inverse) {
    // Timeline menu: a sun/moon segmented toggle and the colour dots on one row.
    return (
      <div role="group" aria-label={labels.appearance} className={cn('flex items-center justify-between gap-2', className)}>
        <div className="flex rounded-[10px] bg-white/10 p-[3px]" role="group" aria-label={labels.mode}>
          {modes.map((item) => {
            const Icon = item === 'dark' ? Moon : Sun;
            return (
              <Button variant="ghost"
                key={item}
                type="button"
                aria-pressed={item === mode}
                aria-label={labels[item]}
                title={labels[item]}
                onClick={() => setMode(item)}
                className={cn(
                  'flex h-7 w-[34px] items-center justify-center rounded-lg text-white/70 hover:text-white focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none',
                  item === mode && 'bg-white/20 text-white',
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </Button>
            );
          })}
        </div>
        <div className="flex gap-2.5 pe-1" role="radiogroup" aria-label={labels.color}>
          {accents.map((item) => (
            <AccentDot key={item} item={item} current={accent} onSelect={setAccent} label={labels[item]} size="xs" inverse />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div role="group" aria-label={labels.appearance} className={cn('flex flex-col gap-1.5 rounded-xl border border-line bg-panel p-2', className)}>
      <p className="px-0.5 text-[11px] font-medium tracking-wide text-subtle uppercase">{labels.appearance}</p>
      <div className="grid grid-cols-2 gap-1" role="group" aria-label={labels.mode}>
        {modes.map((item) => (
          <ModeButton key={item} item={item} current={mode} onSelect={setMode} label={labels[item]} />
        ))}
      </div>
      <div className="flex gap-1.5 pt-0.5" role="radiogroup" aria-label={labels.color}>
        {accents.map((item) => (
          <AccentDot key={item} item={item} current={accent} onSelect={setAccent} label={labels[item]} size="sm" />
        ))}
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
  inverse = false,
}: {
  item: Accent;
  current: Accent;
  onSelect: (accent: Accent) => void;
  label: string;
  size?: 'xs' | 'sm' | 'md';
  inverse?: boolean;
}) {
  const selected = item === current;
  return (
    // The link variant has no hover background, so the swatch keeps its colour.
    <Button
      variant="link"
      size="icon"
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      onClick={() => onSelect(item)}
      className={cn(
        'flex items-center justify-center rounded-full ring-2 ring-offset-2 transition-[box-shadow] duration-200',
        'focus-visible:ring-3 focus-visible:outline-none',
        inverse ? 'ring-offset-hero focus-visible:ring-white/60' : 'ring-offset-panel focus-visible:ring-ring/50',
        size === 'xs' ? 'size-[18px]' : size === 'sm' ? 'size-7' : 'size-9',
        selected ? (inverse ? 'ring-white' : 'ring-brand') : inverse ? 'ring-transparent hover:ring-white/40' : 'ring-transparent hover:ring-line',
        swatch[item],
      )}
    >
      {selected && size !== 'xs' ? <Check className={cn('text-white', size === 'sm' ? 'size-3.5' : 'size-4')} aria-hidden="true" /> : null}
    </Button>
  );
}

function ModeButton({ item, current, onSelect, label }: { item: Mode; current: Mode; onSelect: (mode: Mode) => void; label: string }) {
  const active = item === current;
  return (
    <Button variant="ghost"
      type="button"
      aria-pressed={active}
      onClick={() => onSelect(item)}
      className={cn(
        'flex h-8 items-center justify-center rounded-lg text-sm font-medium transition-[background-color,color] duration-200',
        'focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        active ? 'bg-brand-soft text-brand-strong' : 'text-ink-muted hover:bg-surface hover:text-ink',
      )}
    >
      {label}
    </Button>
  );
}
