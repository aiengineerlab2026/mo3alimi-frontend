// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { applyUi, parseUi, uiCookieValue } from './theme';

describe('parseUi', () => {
  it('reads an allowlisted pair', () => {
    expect(parseUi('dark.red')).toEqual({ mode: 'dark', accent: 'red' });
    expect(parseUi('light.green')).toEqual({ mode: 'light', accent: 'green' });
  });

  it('rejects unknown or protocol-looking values', () => {
    expect(parseUi('dark.orange')).toEqual({ mode: 'dark', accent: 'blue' });
    expect(parseUi('//evil.blue')).toEqual({ mode: 'light', accent: 'blue' });
    expect(parseUi(undefined)).toEqual({ mode: 'light', accent: 'blue' });
  });
});

describe('uiCookieValue', () => {
  it('writes mode.accent', () => {
    expect(uiCookieValue('dark', 'green')).toBe('dark.green');
  });
});

describe('applyUi', () => {
  it('sets the dark class and accent attribute', () => {
    const classes = new Set<string>();
    const attrs: Record<string, string> = {};
    const root = {
      classList: {
        toggle: (name: string, force?: boolean) => {
          if (force) classes.add(name);
          else classes.delete(name);
        },
      },
      setAttribute: (name: string, value: string) => {
        attrs[name] = value;
      },
    };
    applyUi('dark', 'red', root as unknown as HTMLElement);
    expect(classes.has('dark')).toBe(true);
    expect(attrs['data-accent']).toBe('red');
    applyUi('light', 'blue', root as unknown as HTMLElement);
    expect(classes.has('dark')).toBe(false);
    expect(attrs['data-accent']).toBe('blue');
  });
});
