/**
 * A piece of the app's page drawn on its own, as a picture: the card editor
 * lays a card out behind itself, at the full size of the file, where a
 * capture of the window finds the editor and not the card.
 *
 * The markup is served to a window that is never shown, under the app's own
 * scheme (`page`, asked by main.js) so its pictures and faces load as they do
 * in the app. Its policy lets no script run and nothing be fetched from the
 * network.
 */
const { BrowserWindow, nativeImage, session } = require('electron');

const pages = new Map();
let next = 0;

const POLICY = "default-src 'none'; img-src mihrab: data: blob:; font-src mihrab: data:; style-src 'unsafe-inline'";

/** `</style` in a rule or a family's name must not end the sheet. */
const css = text => String(text).replace(/<\//g, '<\\/');

function documentFor(p) {
  const faces = (p.faces ?? [])
    .map(f => `@font-face{font-family:${JSON.stringify(String(f.family))};src:url(${JSON.stringify(String(f.source))});font-display:block}`)
    .join('\n');
  return `<!doctype html><html dir="${p.direction === 'rtl' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8">
<style>${css(faces)}\n${css(p.css)}\nhtml,body{margin:0;padding:0;height:auto;background:transparent;overflow:hidden}
#card{position:absolute;left:0;top:0;width:${Number(p.width)}px;height:${Number(p.height)}px}</style></head>
<body><div id="card">${p.html}</div></body></html>`;
}

/** The answer for mihrab://app/_drawn/<id>, or null when there is no such page. */
function page(id) {
  const html = pages.get(id);
  if (html == null) return null;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': POLICY } });
}

/**
 * THE WINDOW STAYS ON ITS PAGE (security review, Dec 2026). The policy above
 * stops script and fetches; it does not stop a page from going elsewhere, and
 * `<meta http-equiv="refresh">` in the markup took this window to any
 * address, this computer and the network it is on included, after which the
 * picture of whatever answered went back to the app's page. Three things
 * hold it now: nothing but the app's own scheme and data is requested by it,
 * it may not navigate, and the picture is taken only of the page it was
 * given.
 */
const drawing = new Set();
let filtered = false;
const ownAddress = url => /^(mihrab|data|blob):/i.test(String(url));
function holdRequests() {
  if (filtered) return;
  filtered = true;
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: details.webContentsId != null && drawing.has(details.webContentsId) && !ownAddress(details.url) });
  });
}

async function drawMarkup(p, options) {
  const id = String(++next);
  pages.set(id, documentFor(p));
  holdRequests();
  const width = Math.ceil(p.width);
  const height = Math.ceil(p.height);
  const w = new BrowserWindow({
    show: false,
    width,
    height,
    webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  const address = `mihrab://app/_drawn/${id}`;
  const contents = w.webContents.id;
  drawing.add(contents);
  const stay = event => event.preventDefault();
  w.webContents.on('will-navigate', stay);
  w.webContents.on('will-redirect', stay);
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  try {
    await w.loadURL(address);
    const dbg = w.webContents.debugger;
    dbg.attach('1.3');
    // The size of the card, whatever the screen's: a window is held to it.
    await dbg.sendCommand('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: options.width / p.width,
      mobile: false,
    });
    // Its faces and pictures, read: neither may be missing from the file.
    await w.webContents.executeJavaScript(
      `Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode().catch(() => {}))])
        .then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))`,
    );
    if (w.webContents.getURL() !== address) throw new Error('the card left its page');
    const shot = await dbg.sendCommand('Page.captureScreenshot', { format: 'png' });
    const image = nativeImage.createFromBuffer(Buffer.from(shot.data, 'base64'));
    const size = image.getSize();
    return size.width === options.width && size.height === options.height
      ? image
      : image.resize({ width: options.width, height: options.height });
  } finally {
    pages.delete(id);
    drawing.delete(contents);
    w.destroy();
  }
}

module.exports = { drawMarkup, page };
