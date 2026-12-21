export const modes = ['light', 'dark'] as const;
export const accents = ['blue', 'red', 'green'] as const;
export type Mode = (typeof modes)[number];
export type Accent = (typeof accents)[number];
export const THEME_COOKIE = 'm3-ui';
export const defaultUi = { mode: 'light', accent: 'blue' } as const;

export const isMode = (value: string): value is Mode => (modes as readonly string[]).includes(value);
export const isAccent = (value: string): value is Accent => (accents as readonly string[]).includes(value);

/** Cookie is `mode.accent`. Anything else falls back to light blue. */
export function parseUi(value: string | undefined): { mode: Mode; accent: Accent } {
  const [mode, accent] = (value ?? '').split('.');
  return {
    mode: mode && isMode(mode) ? mode : defaultUi.mode,
    accent: accent && isAccent(accent) ? accent : defaultUi.accent,
  };
}

export function uiCookieValue(mode: Mode, accent: Accent): string {
  return `${mode}.${accent}`;
}

export function applyUi(mode: Mode, accent: Accent, root = typeof document === 'undefined' ? null : document.documentElement) {
  if (!root) return;
  root.classList.toggle('dark', mode === 'dark');
  root.setAttribute('data-accent', accent);
}

/** Client-only. Theme is not a credential; the cookie is readable so the layout can SSR the class. */
export function persistUi(mode: Mode, accent: Accent) {
  const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${THEME_COOKIE}=${uiCookieValue(mode, accent)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  applyUi(mode, accent);
}
