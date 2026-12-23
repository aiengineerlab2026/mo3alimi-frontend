/**
 * Turns lesson Markdown into clear plain text that is both shown and spoken, so the words on
 * screen are exactly the words being read (character offsets line up with speech boundaries).
 */
export function speakable(md: string) {
  return cleanArabic(md)
    .replace(/[\u2500-\u25FF\u{1F532}-\u{1F53D}\u{1F780}-\u{1F7FF}\u2023]/gu, '')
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

/** TTS script for the on-screen Markdown so karaoke follows the same words, not a rewritten narration. */
export function spokenFromShown(...chunks: Array<string | null | undefined>) {
  return speakable(chunks.filter((c): c is string => Boolean(c?.trim())).join('\n\n'));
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

/* ───── Arabic speech normalisation: what the voice says, not what is shown ───── */

const ONES = ['صفر', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const HUNDREDS = ['', 'مئة', 'مئتان', 'ثلاثمئة', 'أربعمئة', 'خمسمئة', 'ستمئة', 'سبعمئة', 'ثمانمئة', 'تسعمئة'];
// [one, two, 3–10 plural, 11+ singular]
const SCALES: [number, string, string, string, string][] = [
  [1e9, 'مليار', 'ملياران', 'مليارات', 'مليار'],
  [1e6, 'مليون', 'مليونان', 'ملايين', 'مليون'],
  [1e3, 'ألف', 'ألفان', 'آلاف', 'ألف'],
];

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const rest = r < 20 ? ONES[r] : r % 10 ? `${ONES[r % 10]} و${TENS[Math.floor(r / 10)]}` : TENS[Math.floor(r / 10)];
  if (!h) return rest ?? '';
  return r ? `${HUNDREDS[h]} و${rest}` : (HUNDREDS[h] ?? '');
}

/**
 * Standalone cardinal in Modern Standard Arabic (masculine, nominative), e.g. 1687 → "ألف وستمئة وسبعة وثمانون".
 * ponytail: no gender agreement with the counted noun; numbers past 999 billion are read digit by digit.
 */
export function arabicNumber(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 1e12) return String(n).split('').map((d) => ONES[Number(d)] ?? d).join(' ');
  if (n < 1000) return n === 0 ? ONES[0]! : below1000(n);
  const words: string[] = [];
  let rest = n;
  for (const [size, one, two, few, many] of SCALES) {
    const k = Math.floor(rest / size);
    rest %= size;
    if (!k) continue;
    words.push(k === 1 ? one : k === 2 ? two : k <= 10 ? `${below1000(k)} ${few}` : `${below1000(k)} ${many}`);
  }
  if (rest) words.push(below1000(rest));
  return words.join(' و');
}

const LETTERS: Record<string, string> = {
  A: 'إيه', B: 'بي', C: 'سي', D: 'دي', E: 'إي', F: 'إف', G: 'جي', H: 'إتش', I: 'آي', J: 'جيه', K: 'كيه', L: 'إل', M: 'إم',
  N: 'إن', O: 'أو', P: 'بي', Q: 'كيو', R: 'آر', S: 'إس', T: 'تي', U: 'يو', V: 'في', W: 'دبليو', X: 'إكس', Y: 'واي', Z: 'زد',
};
const SYMBOLS: Record<string, string> = { '=': 'يساوي', '+': 'زائد', '×': 'ضرب', '÷': 'قسمة', '%': 'بالمئة', '٪': 'بالمئة' };
const toWestern = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
const NUMBER = /\d+(?:,\d{3})*(?:[.٫]\d+)?[%٪]?/g;

function sayNumber(raw: string): string {
  const percent = /[%٪]$/.test(raw);
  const [int = '0', frac] = raw.replace(/[%٪]$/, '').replace(/,/g, '').split(/[.٫]/);
  let out = arabicNumber(Number(int));
  if (frac) {
    const zeros = /^0*/.exec(frac)?.[0].length ?? 0;
    out += ` فاصلة ${[...Array<string>(zeros).fill(ONES[0]!), ...(frac.length > zeros ? [arabicNumber(Number(frac.slice(zeros)))] : [])].join(' ')}`;
  }
  return percent ? `${out} بالمئة` : out;
}

/** One word as an Arabic voice should say it: digits as words, Latin acronyms letter by letter, maths symbols. */
export function sayArabicWord(word: string): string {
  if (SYMBOLS[word]) return SYMBOLS[word];
  return toWestern(word)
    .replace(NUMBER, sayNumber)
    .replace(/\b[A-Z]{2,5}\b/g, (m) => m.split('').map((c) => LETTERS[c] ?? c).join(' '))
    .trim();
}

/**
 * The text to send to a voice, plus a map from spoken offsets back to the shown text, so karaoke highlighting
 * stays on the shown words. English is spoken as shown.
 */
export function speechText(text: string, lang: 'ar' | 'en'): { spoken: string; toShown: (i: number) => number } {
  if (lang !== 'ar') return { spoken: text, toShown: (i) => i };
  const starts: [number, number][] = [];
  let spoken = '';
  for (const t of tokenize(text)) {
    starts.push([spoken.length, t.start]);
    spoken += t.space ? t.text : sayArabicWord(t.text) || t.text;
  }
  return {
    spoken,
    toShown: (i) => {
      let found = 0;
      for (const [s, o] of starts) {
        if (s > i) break;
        found = o;
      }
      return found;
    },
  };
}

// Word comparison that ignores tashkeel, tatweel, hamza/taa-marbuta spelling, case, punctuation/Markdown and
// common Arabic clitics (و ف ب ل ك ال … / ه ها هم ك نا …), so "بِدَفْعِهِ" matches "بالدفع".
const PREFIX = /^(?:وال|بال|فال|كال|لل|ال|و|ف|ب|ل|ك)/;
const SUFFIX = /(?:هما|هم|ها|كم|نا|ات|ون|ين|ان|ه|ك|ي)$/;
function stem(w: string) {
  let x = w
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
  const p = x.replace(PREFIX, '');
  if (p.length >= 3) x = p;
  const q = x.replace(SUFFIX, '');
  if (q.length >= 3) x = q;
  return x;
}
const stemWords = (s: string) => Array.from(s.matchAll(/\S+/g), (m) => ({ w: stem(m[0]), start: m.index }));

const alignCache = new Map<string, { said: { start: number }[]; at: number[]; shown: { start: number }[] }>();
/** Best in-order word alignment (weighted LCS on stems of 3+ letters): for each spoken word, the last shown word matched so far (-1 = none). */
function align(spoken: string, source: string) {
  const key = `${spoken}\u0000${source}`;
  const hit = alignCache.get(key);
  if (hit) return hit;
  const said = stemWords(spoken);
  const shown = stemWords(source);
  const n = said.length;
  const m = shown.length;
  const eq = (i: number, j: number) => (said[i]?.w.length ?? 0) >= 3 && said[i]?.w === shown[j]?.w;
  // A match is worth 1–2: more when it sits where the narration's progress says it should, so a repeated word
  // ("الصندوق") anchors to the nearby occurrence instead of one paragraphs ahead.
  const worth = (i: number, j: number) => 2 - Math.abs(i / Math.max(1, n) - j / Math.max(1, m));
  // ponytail: O(n·m) table once per text (cached); parts are a few hundred words.
  const w = m + 1;
  const dp = new Float64Array((n + 1) * w);
  const take = (i: number, j: number) => worth(i, j) + (dp[(i + 1) * w + j + 1] ?? 0);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i * w + j] = Math.max(dp[(i + 1) * w + j] ?? 0, dp[i * w + j + 1] ?? 0, eq(i, j) ? take(i, j) : 0);
  const at = new Array<number>(n).fill(-1);
  for (let i = 0, j = 0, last = -1; i < n; ) {
    if (j < m && eq(i, j) && dp[i * w + j] === take(i, j)) {
      last = j;
      at[i++] = last;
      j++;
    } else if (j < m && (dp[i * w + j + 1] ?? 0) >= (dp[(i + 1) * w + j] ?? 0)) j++;
    else at[i++] = last;
  }
  const out = { said, at, shown };
  if (alignCache.size > 16) alignCache.clear();
  alignCache.set(key, out);
  return out;
}

/**
 * Offset in `source` (the shown Markdown) of the word being spoken at `chars` in `spoken`.
 * Narration is voweled and reworded, so the two texts are word-aligned in order; words only said aloud keep the last match.
 */
export function readingOffset(spoken: string, chars: number, source: string): number {
  const { said, at, shown } = align(spoken, source);
  const i = said.findLastIndex((s) => s.start <= chars);
  return shown[at[i] ?? -1]?.start ?? 0;
}
