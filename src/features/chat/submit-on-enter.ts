import type { KeyboardEvent } from 'react';

/** Enter sends; Shift+Enter inserts a newline. IME composition is ignored. */
export function submitOnEnter(e: KeyboardEvent<HTMLTextAreaElement>, submit: () => void) {
  if (e.key !== 'Enter' && e.code !== 'Enter' && e.key !== 'NumpadEnter') return;
  if (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
  e.preventDefault();
  submit();
}
