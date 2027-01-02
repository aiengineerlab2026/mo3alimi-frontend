/** File names from lesson titles: letters, numbers, dash, underscore, space. */
export function safeDownloadName(name: string, ext: string) {
  const base = name.replace(/[^\p{L}\p{N}\-_ ]+/gu, '').trim().slice(0, 80) || 'download';
  return `${base}.${ext}`;
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.click();
  URL.revokeObjectURL(url);
}

export const NOTE_SVG_MAX = 700_000;
/** Pictures in notes: all of a lesson's notes are saved in one request of at most 2 MiB, so each picture stays small. */
const NOTE_IMAGE_MAX = 250_000;
const DOWNLOAD_SVG_MAX = 5_000_000;
const SVG_UNSAFE = /<script[\s/>]|\bon[a-z]{1,32}\s*=|javascript\s*:|<iframe[\s/>]|<object[\s/>]|<embed[\s/>]|<link[\s/>]/i;

const STYLE_PROPS = [
  'display',
  'position',
  'top',
  'left',
  'right',
  'bottom',
  'width',
  'height',
  'min-width',
  'min-height',
  'max-width',
  'max-height',
  'margin',
  'padding',
  'border',
  'border-radius',
  'background-color',
  'color',
  'opacity',
  'overflow',
  'overflow-x',
  'overflow-y',
  'font-size',
  'font-family',
  'font-weight',
  'font-style',
  'line-height',
  'text-align',
  'white-space',
  'letter-spacing',
  'text-decoration',
  'vertical-align',
  'flex-direction',
  'flex-wrap',
  'flex-grow',
  'flex-shrink',
  'align-items',
  'align-self',
  'justify-content',
  'gap',
  'transform',
  'transform-origin',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'box-sizing',
  'object-fit',
  'object-position',
  'z-index',
  'visibility',
  'clip-path',
  'filter',
  'box-shadow',
] as const;

/** Markup that can be stored or downloaded as an SVG image (never inlined as HTML). */
export function isSafeSvg(s: string, max = NOTE_SVG_MAX) {
  const t = s.trim();
  if (t.length < 11 || t.length > max) return false;
  const head = t.slice(0, 180).toLowerCase();
  if (!head.includes('<svg')) return false;
  if (!head.startsWith('<svg') && !head.startsWith('<?xml')) return false;
  return !SVG_UNSAFE.test(t);
}

export function isSameOriginSrc(src: string, origin: string) {
  try {
    return new URL(src, origin).origin === origin;
  } catch {
    return false;
  }
}

/** Photos and scanned pages — not charts or flow diagrams, which are drawn in the panel. */
export function originalImage(root: HTMLElement) {
  const img = root.querySelector('img');
  if (!img || root.querySelector('.recharts-wrapper, .react-flow')) return null;
  return img;
}

function escapeXml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function copyComputed(src: Element, dst: Element) {
  const cs = getComputedStyle(src);
  let css = '';
  for (const prop of STYLE_PROPS) {
    const value = cs.getPropertyValue(prop);
    if (value) css += `${prop}:${value};`;
  }
  const bg = cs.getPropertyValue('background-image');
  if (bg && bg !== 'none' && bg.includes('data:')) css += `background-image:${bg};`;
  dst.setAttribute('style', css);
  const from = src.children;
  const to = dst.children;
  for (let i = 0; i < from.length; i++) {
    const a = from[i];
    const b = to[i];
    if (a && b) copyComputed(a, b);
  }
}

async function fetchBlob(src: string) {
  const res = await fetch(src, { credentials: 'same-origin' });
  if (!res.ok) throw new Error('download');
  return res.blob();
}

/**
 * The bytes of a picture on the page. An in-page blob: URL (the tutor's drawn picture) is drawn from the loaded image,
 * because CSP connect-src blocks fetch() of blob: URLs; anything else is fetched from its same-origin address.
 */
async function imageBlob(img: HTMLImageElement, src: string): Promise<Blob> {
  if (!src.startsWith('blob:')) return fetchBlob(src);
  if (!img.complete) await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, img.naturalWidth);
  canvas.height = Math.max(1, img.naturalHeight);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('download');
  ctx.drawImage(img, 0, 0);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('download'))), 'image/png');
  });
}

function blobDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('download'));
    reader.readAsDataURL(blob);
  });
}

/** The address to read an image's bytes from: its same-origin copy when it is shown from the R2 bucket. */
export const exportSrc = (img: HTMLImageElement) => img.dataset.exportSrc || img.currentSrc || img.src;

async function embedImages(srcRoot: HTMLElement, clone: HTMLElement, origin: string) {
  const from = srcRoot.querySelectorAll('img');
  const to = clone.querySelectorAll('img');
  await Promise.all(
    [...from].map(async (img, i) => {
      const dst = to[i];
      const src = exportSrc(img);
      if (!dst) return;
      if (!src || !isSameOriginSrc(src, origin)) {
        dst.removeAttribute('src');
        return;
      }
      dst.setAttribute('src', await blobDataUrl(await imageBlob(img, src)));
    }),
  );
}

function serializeSvgEl(el: SVGElement) {
  const clone = el.cloneNode(true) as SVGElement;
  copyComputed(el, clone);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const w = Math.max(1, Math.round(el.clientWidth || el.getBoundingClientRect().width));
  const h = Math.max(1, Math.round(el.clientHeight || el.getBoundingClientRect().height));
  if (!clone.getAttribute('width')) clone.setAttribute('width', String(w));
  if (!clone.getAttribute('height')) clone.setAttribute('height', String(h));
  return new XMLSerializer().serializeToString(clone);
}

/**
 * A data URL of the picture that fits `max` characters: as it is when small enough, else re-encoded as a smaller JPEG
 * (AI pictures are multi-megabyte PNGs, far over the notes cap). Drawn from the fetched bytes, so the canvas is never tainted.
 */
export async function fittedDataUrl(blob: Blob, max: number) {
  const raw = await blobDataUrl(blob);
  if (raw.length <= max) return raw;
  const bitmap = await createImageBitmap(blob);
  // ponytail: fixed steps down from 1600px; enough for notes and PDFs
  for (const side of [1600, 1200, 900, 600]) {
    const k = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * k));
    canvas.height = Math.max(1, Math.round(bitmap.height * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) break;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL('image/jpeg', 0.82);
    if (out.length <= max) return out;
  }
  return raw;
}

/** A part's picture as a note SVG, read through the same-origin units route (AI pictures and uploads alike). */
export async function visualNoteSvg(v: { documentId: string; unit: number }) {
  const blob = await fetchBlob(`/api/v1/documents/${v.documentId}/units/${v.unit}/image`);
  const href = await fittedDataUrl(blob, NOTE_IMAGE_MAX - 1000);
  const size = await createImageBitmap(blob);
  const k = Math.min(1, 1600 / Math.max(size.width, size.height)); // the JPEG may be scaled down; keep its proportions
  const [w, h] = [Math.max(1, Math.round(size.width * k)), Math.max(1, Math.round(size.height * k))];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><image href="${escapeXml(href)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/></svg>`;
}

async function imageToSvg(img: HTMLImageElement, max = DOWNLOAD_SVG_MAX) {
  const src = exportSrc(img);
  if (!src || !isSameOriginSrc(src, window.location.origin)) throw new Error('download');
  // Room for the <svg> wrapper around the picture.
  const href = await fittedDataUrl(await imageBlob(img, src), max - 1000);
  const w = Math.max(1, img.naturalWidth || img.clientWidth || Math.round(img.getBoundingClientRect().width));
  const h = Math.max(1, img.naturalHeight || img.clientHeight || Math.round(img.getBoundingClientRect().height));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><image href="${escapeXml(href)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/></svg>`;
}

async function wrapPanelSvg(root: HTMLElement) {
  const w = Math.max(1, Math.round(root.offsetWidth || root.getBoundingClientRect().width));
  const h = Math.max(1, Math.round(root.offsetHeight || root.getBoundingClientRect().height));
  const clone = root.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('script, iframe, object, embed, link').forEach((n) => n.remove());
  copyComputed(root, clone);
  clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  clone.style.width = `${w}px`;
  clone.style.height = `${h}px`;
  clone.style.margin = '0';
  clone.style.position = 'static';
  await embedImages(root, clone, window.location.origin);
  // Removed after styles and images are copied: those walk the clone in step with the original.
  clone.querySelectorAll('[data-no-export]').forEach((n) => n.remove());
  const xhtml = new XMLSerializer().serializeToString(clone);
  const bg = escapeXml(getComputedStyle(root).backgroundColor || '#ffffff');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${bg}"/><foreignObject width="100%" height="100%">${xhtml}</foreignObject></svg>`;
}

/** Vector snapshot of the right panel: chart SVG, photo wrapped as SVG, or the drawn page/flowchart. */
export async function panelToSvg(root: HTMLElement, max = DOWNLOAD_SVG_MAX) {
  const chart = root.querySelector('.recharts-wrapper svg');
  if (chart instanceof SVGElement && !root.querySelector('.react-flow')) {
    const s = serializeSvgEl(chart);
    if (isSafeSvg(s, max)) return s;
  }
  const img = originalImage(root);
  if (img) {
    const s = await imageToSvg(img, max === NOTE_SVG_MAX ? NOTE_IMAGE_MAX : max);
    if (isSafeSvg(s, max)) return s;
  }
  const s = await wrapPanelSvg(root);
  if (!isSafeSvg(s, max)) throw new Error('download');
  return s;
}

/** Same picture as the right panel, always as an `.svg` file. */
export async function downloadFromPanel(root: HTMLElement, title: string) {
  const svg = await panelToSvg(root);
  triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), safeDownloadName(title, 'svg'));
}
