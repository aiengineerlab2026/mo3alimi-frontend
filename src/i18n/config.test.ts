// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { withLocale } from './config';

describe('withLocale', () => {
  it('swaps the locale prefix and keeps the rest of the path', () => {
    expect(withLocale('/ar', 'en')).toBe('/en');
    expect(withLocale('/en/login', 'ar')).toBe('/ar/login');
    expect(withLocale('/ar/register', 'en')).toBe('/en/register');
  });

  it('rejects protocol-relative and non-path values', () => {
    expect(withLocale('//evil.test', 'en')).toBe('/en');
    expect(withLocale('https://evil.test', 'ar')).toBe('/ar');
  });
});
