/**
 * Turns lesson Markdown into clear plain text that is both shown and spoken, so the words on
 * screen are exactly the words being read (character offsets line up with speech boundaries).
 */
export function speakable(md: string) {
  return cleanArabic(md)
    .replace(/```\w*\n?/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]{0,3}>[ \t]?/gm, '')
    .replace(/^[ \t]*[-*+][ \t]+/gm, '• ')
    .replace(/^[ \t]*\|?([ \t]*:?-{3,}:?[ \t]*\|?)+[ \t]*$/gm, '') // table separator rows
    .replace(/[ \t]*\|[ \t]*/g, ' ')
    .replace(/\*\*|__|~~|`|(?<![\p{L}\p{N}])[*_]|[*_](?![\p{L}\p{N}])/gu, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Characters that make Arabic voices misread words: tatweel (ـ), Persian/Urdu letter forms (ی ک ۀ),
 * invisible joiners and direction marks inside words, and emoji.
 */
export function cleanArabic(text: string) {
  return text
    .replace(/\u0640/g, '')
    .replace(/\u06CC/g, 'ي')
    .replace(/\u06A9/g, 'ك')
    .replace(/\u06C0/g, 'ة')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, '');
}

/** Words and the whitespace between them, with start offsets. */
export function tokenize(text: string) {
  const out: { text: string; start: number; space: boolean }[] = [];
  let i = 0;
  for (const piece of text.split(/(\s+)/)) {
    if (piece) out.push({ text: piece, start: i, space: /^\s+$/.test(piece) });
    i += piece.length;
  }
  return out;
}

/** End index of the word that contains `charIndex` (exclusive), so highlight covers the spoken word. */
export function wordEnd(text: string, charIndex: number) {
  const i = Math.max(0, Math.min(text.length, charIndex));
  if (i >= text.length) return text.length;
  if (/\s/.test(text[i] ?? '')) return i;
  const rest = text.slice(i);
  const m = rest.search(/\s/);
  return m < 0 ? text.length : i + m;
}
