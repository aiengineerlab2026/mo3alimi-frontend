const ARROW = /\s*(?:->|→|⇒|-->)\s*/;
const NAME_REST = /^(.+?)\s*[:：—–]\s+(.+)$/;
const SLUG = /^[a-z][a-z0-9_]{0,31}$/;

function splitName(raw: string): { name: string; rest: string } {
  const t = raw.trim();
  const m = NAME_REST.exec(t);
  const name = m?.[1]?.trim();
  const rest = m?.[2]?.trim();
  return name && rest !== undefined ? { name, rest } : { name: t, rest: '' };
}

function keyOf(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function slugId(raw: string, fallback: string) {
  const t = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^[0-9]/, 'n$&')
    .slice(0, 32);
  return SLUG.test(t) ? t : fallback;
}

export interface ParsedFlow {
  nodes: { id: string; label: string; description: string }[];
  edges: { from: string; to: string; label: string }[];
}

/** Same shorthand the backend stores: `Node: description` and `A -> B` edges. */
export function parseFlowText(raw: string): ParsedFlow | null {
  const lines = raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .slice(0, 80);
  const byKey = new Map<string, { label: string; description: string }>();
  const hops: { from: string; to: string; label: string }[] = [];
  const ensure = (name: string, description = '') => {
    const k = keyOf(name);
    if (!k) return;
    const cur = byKey.get(k);
    if (!cur) byKey.set(k, { label: name.trim().slice(0, 80), description: description.slice(0, 400) });
    else if (description && !cur.description) cur.description = description.slice(0, 400);
  };
  for (const line of lines) {
    const bits = line.split(ARROW);
    if (bits.length >= 2) {
      for (let i = 0; i < bits.length - 1; i++) {
        const from = splitName(bits[i] ?? '');
        const to = splitName(bits[i + 1] ?? '');
        if (!from.name || !to.name) continue;
        ensure(from.name, from.rest);
        ensure(to.name, i === bits.length - 2 ? '' : to.rest);
        hops.push({ from: from.name, to: to.name, label: i === bits.length - 2 ? to.rest.slice(0, 60) : '' });
      }
      continue;
    }
    const node = splitName(line);
    if (node.name && node.rest) ensure(node.name, node.rest);
  }
  const nodes = [...byKey.values()];
  if (nodes.length < 2) return null;
  const idOf = new Map<string, string>();
  const used = new Set<string>();
  const mapped = nodes.map((n, i) => {
    let id = slugId(n.label, `n${i + 1}`);
    let n2 = 2;
    const base = id;
    while (used.has(id)) id = `${base.slice(0, 28)}_${n2++}`;
    used.add(id);
    idOf.set(keyOf(n.label), id);
    return { id, label: n.label, description: n.description };
  });
  return {
    nodes: mapped,
    edges: hops.flatMap((h) => {
      const from = idOf.get(keyOf(h.from));
      const to = idOf.get(keyOf(h.to));
      return from && to && from !== to ? [{ from, to, label: h.label }] : [];
    }),
  };
}

export function missingFlowDescriptions(flow: ParsedFlow) {
  return flow.nodes.filter((n) => !n.description.trim()).map((n) => n.label);
}
