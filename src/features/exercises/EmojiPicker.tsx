'use client';

import { Smile } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

// ponytail: one grid of everyday emoji (no library); the device's own emoji keyboard still works for the rest.
const EMOJI = [
  '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '🙂', '😉', '😍', '🥰', '😘', '😎', '🤩',
  '🤔', '🤨', '😐', '🙄', '😏', '😕', '😟', '😮', '😲', '😢', '😭', '😤', '😴', '🤗', '🤭', '🫡',
  '👍', '👎', '👏', '🙌', '🙏', '💪', '👋', '🤝', '✌️', '👌', '☝️', '✋', '✍️', '👀', '🧠', '🫶',
  '❤️', '💙', '💚', '💛', '🧡', '💜', '⭐', '🌟', '✨', '🔥', '🎉', '🎊', '🏆', '🥇', '✅', '❌',
  '❓', '❗', '💯', '📚', '📖', '✏️', '📝', '📐', '🧮', '🔢', '➕', '➖', '✖️', '➗', '🟰', '⏰',
];

/** WhatsApp-style emoji button: a grid that inserts the chosen emoji into the message at the cursor. */
export function EmojiPicker({ label, onPick }: { label: string; onPick: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div ref={box} className="relative flex-none">
      <Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen((x) => !x)} className="rounded-full text-[#54656F] hover:bg-transparent hover:text-ink dark:text-white/70">
        <Smile aria-hidden="true" />
      </Button>
      {open ? (
        <div role="group" aria-label={label} className="absolute bottom-11 start-0 z-20 grid w-[19rem] grid-cols-8 gap-0.5 rounded-2xl border border-line bg-white p-2 shadow-card dark:bg-panel">
          {EMOJI.map((e) => (
            <Button key={e} type="button" variant="ghost" onClick={() => onPick(e)} className="size-8 rounded-lg p-0 text-xl hover:bg-field">
              {e}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
