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

async function dataUrl(src: string) {
  const res = await fetch(src, { credentials: 'same-origin' });
  if (!res.ok) throw new Error('download');
  const blob = await res.blob();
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
      dst.setAttribute('src', await dataUrl(src));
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

async function imageToSvg(img: HTMLImageElement) {
  const src = exportSrc(img);
  if (!src || !isSameOriginSrc(src, window.location.origin)) throw new Error('download');
  const href = await dataUrl(src);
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
    const s = await imageToSvg(img);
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
