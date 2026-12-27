/**
 * A piece of the page drawn as a picture, in the browser itself.
 *
 * A page cannot photograph itself, but it can draw markup: an SVG that holds
 * the element (`foreignObject`) is an image like any other, and a canvas
 * takes it. Such an image may load nothing of its own, so everything the
 * element needs goes into it first: its styles, and its pictures and faces
 * as data. The desktop app does the same in a hidden window
 * (desktop/electron/drawMarkup.js); the shape of `page` is theirs in common
 * (shims/view-shot.js, `markupOf`).
 */
const XHTML = 'http://www.w3.org/1999/xhtml';
const SVG = 'http://www.w3.org/2000/svg';
const XLINK = 'http://www.w3.org/1999/xlink';

const known = new Map();

/** What an address holds, as a data: address. Kept: a card's faces are asked for with every picture. */
function asData(url) {
  if (url.startsWith('data:')) return Promise.resolve(url);
  const key = new URL(url, location.href).href;
  let p = known.get(key);
  if (!p) {
    p = fetch(key)
      .then(r => {
        if (!r.ok) throw new Error(`${r.status} for ${key}`);
        return r.blob();
      })
      .then(
        blob =>
          new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          }),
      );
    known.set(key, p);
    // One that failed is asked for again the next time.
    p.catch(() => known.delete(key));
  }
  return p;
}

const inUrl = /url\((['"]?)(?!data:|#)([^'")]+)\1\)/g;

/** Every address in a style, brought in. */
async function styleWithData(style) {
  const found = [...style.matchAll(inUrl)].map(m => m[2]);
  const data = new Map();
  await Promise.all(found.map(async u => data.set(u, await asData(u))));
  return style.replace(inUrl, (_all, _q, u) => `url("${data.get(u)}")`);
}

async function bringIn(root) {
  await Promise.all(
    [root, ...root.querySelectorAll('*')].map(async el => {
      const style = el.getAttribute('style');
      if (style && style.includes('url(')) el.setAttribute('style', await styleWithData(style));
      if (el.localName === 'img') {
        el.removeAttribute('srcset');
        el.removeAttribute('loading');
        const src = el.getAttribute('src');
        if (src) el.setAttribute('src', await asData(src));
      }
      if (el.localName === 'image') {
        const href = el.getAttribute('href') ?? el.getAttributeNS(XLINK, 'href');
        if (href) el.setAttribute('href', await asData(href));
      }
    }),
  );
}

const frame = () => new Promise(r => requestAnimationFrame(() => r(undefined)));

/** @returns {Promise<Blob>} */
export async function drawMarkup(page, options) {
  const scale = options.width / page.width;
  const doc = document.implementation.createHTMLDocument('');
  const card = doc.createElement('div');
  card.innerHTML = page.html;
  await bringIn(card);
  const faces = await Promise.all(
    page.faces.map(async f => `@font-face{font-family:${JSON.stringify(f.family)};src:url("${await asData(f.source)}")}`),
  );
  // Only what is said of elements: the page's own rules (its height, its
  // overflow) are for the window it stands in.
  const sheet = doc.createElement('style');
  sheet.textContent = `${faces.join('\n')}\n${page.css}\n`;
  const body = doc.createElement('div');
  body.setAttribute('dir', page.direction === 'rtl' ? 'rtl' : 'ltr');
  // Laid out at the card's own size and enlarged after, so its lines break
  // where they did on the page.
  body.setAttribute(
    'style',
    `position:relative;display:flex;margin:0;width:${page.width}px;height:${page.height}px;transform:scale(${scale});transform-origin:0 0`,
  );
  body.append(sheet, ...card.childNodes);

  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('width', String(options.width));
  svg.setAttribute('height', String(options.height));
  const held = document.createElementNS(SVG, 'foreignObject');
  held.setAttribute('width', '100%');
  held.setAttribute('height', '100%');
  held.append(document.importNode(body, true));
  svg.append(held);
  const text = new XMLSerializer().serializeToString(svg);
  if (!text.includes(XHTML)) throw new Error('the card did not serialise');

  const image = new Image();
  image.width = options.width;
  image.height = options.height;
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  // Safari says the image is ready before the pictures and faces inside it
  // are: the first drawings can lack them. Drawn until two in a row are the
  // same, and at least three times.
  let before = '';
  for (let i = 0; i < 20; i++) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (!SAFARI) break;
    const now = canvas.toDataURL('image/jpeg', 0.5);
    if (i >= 3 && now === before) break;
    before = now;
    await frame();
    await new Promise(r => setTimeout(r, 60));
  }
  const jpg = options.format === 'jpg' || options.format === 'jpeg';
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('the canvas gave no picture'))), jpg ? 'image/jpeg' : 'image/png', options.quality ?? 1),
  );
}

const SAFARI = typeof navigator !== 'undefined' && /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);
