// Render only the public shelf, at desktop width even when sharing from a phone.
const width = 1280;

async function inlineAsset(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(6000), credentials: 'omit' });
  if (!response.ok) throw new Error('Missing artwork.');
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// SVG images cannot load external resources. Reuse the shelf's actual CSS and embed
// its fonts and textures once per rule, instead of copying computed styles for every book.
async function artworkStyles(art: HTMLElement) {
  const rules: string[] = [];
  const assets = new Map<string, Promise<string>>();
  for (const sheet of document.styleSheets) {
    if (sheet.href && new URL(sheet.href).origin !== location.origin) continue;
    for (const rule of sheet.cssRules) {
      if (rule instanceof CSSStyleRule) {
        const selector = rule.selectorText.replace(/(^|,\s*)::[\w-]+/g, '$1*').replace(/::[\w-]+/g, '');
        if (selector !== ':root' && !art.matches(selector) && !art.querySelector(selector)) continue;
      } else if (!(rule instanceof CSSFontFaceRule)) continue;
      rules.push(rule.cssText.replace(/url\("([^"]+)"\)/g, (match, source) => {
        if (source.startsWith('data:')) return match;
        const url = new URL(source, sheet.href ?? location.href);
        if (url.origin !== location.origin) return 'none';
        if (!assets.has(url.href)) assets.set(url.href, inlineAsset(url.href));
        return `url("${url.href}")`;
      }));
    }
  }
  let css = rules.join('\n');
  await Promise.all(Array.from(assets, async ([url, data]) => {
    const resolved = await data;
    css = css.replaceAll(url, resolved);
  }));
  return css;
}

async function embedCover(image: HTMLImageElement) {
  try {
    image.src = await inlineAsset(image.src);
    image.removeAttribute('loading');
    image.dataset.loaded = 'true';
  } catch {
    // Keep the illustrated jacket and title if the cover service is unavailable.
    image.remove();
  }
}

async function measure(art: HTMLElement) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;border:0;visibility:hidden`;
  document.body.append(frame);
  try {
    const doc = frame.contentDocument!;
    doc.body.style.margin = '0';
    doc.body.append(art);
    // Start layout before waiting for fonts so the measured line breaks match the PNG.
    art.getBoundingClientRect();
    await doc.fonts.ready;
    return art.offsetHeight;
  } finally {
    frame.remove();
  }
}

export async function saveShelfImage(source: HTMLElement) {
  const art = source.cloneNode(true) as HTMLElement;
  const style = document.createElement('style');
  await Promise.all(Array.from(art.querySelectorAll('img'), embedCover));
  style.textContent = await artworkStyles(art);
  art.prepend(style);
  const height = await measure(art);
  const fragment = new XMLSerializer().serializeToString(art);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <foreignObject width="100%" height="100%">${fragment}</foreignObject></svg>`;
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await image.decode();

  const canvas = document.createElement('canvas');
  const scale = Math.min(1.6, 8192 / height);
  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  const png = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not render shelf.'))));
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(png);
  anchor.download = 'My-Bookshelf.png';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 60000);
}
