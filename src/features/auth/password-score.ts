/** Rough strength meter for feedback only; the backend enforces the real policy (length, breached list). */
export function passwordScore(pw: string): 0 | 1 | 2 | 3 | 4 {
  if (!pw) return 0;
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  const s = (pw.length >= 12 ? 2 : pw.length >= 8 ? 1 : 0) + (classes >= 3 ? 2 : classes >= 2 ? 1 : 0) + (pw.length >= 16 ? 1 : 0);
  return Math.max(1, Math.min(4, s)) as 1 | 2 | 3 | 4;
}
