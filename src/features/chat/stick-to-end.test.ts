import { describe, expect, it } from 'vitest';
import { isNearChatEnd, scrollChatToEnd } from './stick-to-end';

describe('isNearChatEnd', () => {
  it('is true at the bottom and within slack', () => {
    expect(isNearChatEnd({ scrollHeight: 800, scrollTop: 700, clientHeight: 100 }, 96)).toBe(true);
    expect(isNearChatEnd({ scrollHeight: 800, scrollTop: 620, clientHeight: 100 }, 96)).toBe(true);
  });
  it('is false when the user has scrolled up', () => {
    expect(isNearChatEnd({ scrollHeight: 800, scrollTop: 200, clientHeight: 100 }, 96)).toBe(false);
  });
});

describe('scrollChatToEnd', () => {
  it('sets scrollTop to scrollHeight', () => {
    const el = { scrollHeight: 1200, scrollTop: 0 };
    scrollChatToEnd(el);
    expect(el.scrollTop).toBe(1200);
  });
  it('no-ops on null', () => {
    expect(() => scrollChatToEnd(null)).not.toThrow();
  });
});
