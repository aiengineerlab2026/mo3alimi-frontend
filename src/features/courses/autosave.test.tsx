import { renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useAutosave } from './CourseForms';

afterEach(() => vi.useRealTimers());

it('saves a pending change when the editor goes away (switching tabs) instead of dropping it', () => {
  vi.useFakeTimers();
  const save = vi.fn(async () => {});
  const { rerender, unmount } = renderHook(({ v }) => useAutosave(v, save), { initialProps: { v: 'a' } });
  rerender({ v: 'ab' });
  unmount(); // before the 700 ms debounce fires
  expect(save).toHaveBeenCalledWith('ab');
  vi.runAllTimers();
  expect(save).toHaveBeenCalledTimes(1);
});
