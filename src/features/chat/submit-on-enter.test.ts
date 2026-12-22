import { describe, expect, it, vi } from 'vitest';
import { submitOnEnter } from './submit-on-enter';
import type { KeyboardEvent } from 'react';

function key(partial: Partial<KeyboardEvent<HTMLTextAreaElement>>): KeyboardEvent<HTMLTextAreaElement> {
  return {
    key: 'Enter',
    code: 'Enter',
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    nativeEvent: { isComposing: false },
    preventDefault: vi.fn(),
    ...partial,
  } as KeyboardEvent<HTMLTextAreaElement>;
}

describe('submitOnEnter', () => {
  it('submits on Enter and blocks the newline', () => {
    const submit = vi.fn();
    const e = key({});
    submitOnEnter(e, submit);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(submit).toHaveBeenCalledOnce();
  });

  it('lets Shift+Enter insert a newline', () => {
    const submit = vi.fn();
    const e = key({ shiftKey: true });
    submitOnEnter(e, submit);
    expect(e.preventDefault).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });
});
