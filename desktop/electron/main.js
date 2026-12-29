/**
 * Mihrab desktop — Electron main process.
 *
 * The window renders the same React Native app as the phones, through
 * react-native-web. Everything the phones do natively (files, downloads,
 * notifications, the adhan) is done here and reached over IPC from the
 * preload's `window.mihrabDesktop`.
 *
 * Pages load from the `mihrab://` scheme rather than file://:
 *   mihrab://app/…     the renderer bundle (desktop/build/renderer)
 *   mihrab://files/<p> a file in the app's data folder — the page fonts,
 *                      downloaded recitation — so the page can use it as a
 *                      font or audio source under a strict CSP.
 */
const path = require('path');
const fs = require('fs');
const {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  net,
  protocol,
  session,
  shell,
} = require('electron');
const { pathToFileURL } = require('url');
const fsIpc = require('./fsIpc');
const { readableByPage } = require('./corsScope');
const notifications = require('./notifications');
const services = require('./services');
const background = require('./background');
const moveHints = require('./moveHints');
const drawMarkup = require('./drawMarkup');

let bg = null;
const { readable } = require('./paths');

const RENDERER = path.join(__dirname, '..', 'build', 'renderer');

// A throwaway profile for automated runs (scripts/drive.ts), so a test
// never touches the real one.
if (process.env.MIHRAB_USER_DATA) app.setPath('userData', process.env.MIHRAB_USER_DATA);
// …and Chromium switches for it, such as a fake microphone playing a file
// (scripts/steps-recite.ts). Automated runs only: never in a person's app.
// Not in an installed app at all: a switch can turn the sandbox off or open
// a debugging port, and an environment variable is not a person asking.
if (!app.isPackaged && process.env.MIHRAB_USER_DATA && process.env.MIHRAB_CHROMIUM_ARGS) {
  for (const a of process.env.MIHRAB_CHROMIUM_ARGS.split(' ').filter(Boolean)) {
    const [name, ...value] = a.replace(/^--/, '').split('=');
    app.commandLine.appendSwitch(name, value.join('='));
  }
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'mihrab',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true },
  },
]);

let win = null;

function serveScheme() {
  protocol.handle('mihrab', request => {
    const url = new URL(request.url);
    if (url.host === 'app') {
      const drawn = /^\/_drawn\/(\d+)$/.exec(url.pathname);
      if (drawn) return drawMarkup.page(drawn[1]) ?? new Response('not found', { status: 404 });
      const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
      let file = path.join(RENDERER, rel);
      if (path.relative(RENDERER, file).startsWith('..')) {
        return new Response('forbidden', { status: 403 });
      }
      // React Navigation writes the route into the URL; a reload of
      // mihrab://app/qibla must still load the app, which then routes.
      if (!fs.existsSync(file)) file = path.join(RENDERER, 'index.html');
      return net.fetch(pathToFileURL(file).toString());
    }
    if (url.host === 'files') {
      try {
        const file = readable(decodeURIComponent(url.pathname.replace(/^\/+/, '')));
        if (!fs.existsSync(file)) return new Response('not found', { status: 404 });
        // Range requests pass through, so audio can seek.
        return net.fetch(pathToFileURL(file).toString(), { headers: request.headers });
      } catch {
        return new Response('forbidden', { status: 403 });
      }
    }
    return new Response('not found', { status: 404 });
  });
}

/**
 * The phones make plain HTTP requests; a page is held to CORS, and most of
 * the APIs the app reads (the prayer-time providers, GitHub releases, the
 * recitation hosts) send no CORS headers because no browser was ever meant
 * to call them. For requests from our own page only, and to public https
 * hosts only, answer preflights and mark responses readable — which is what
 * the phones' requests already are.
 */
function allowAppRequests() {
  const fromApp = details =>
    details.webContentsId != null &&
    win &&
    !win.isDestroyed() &&
    details.webContentsId === win.webContents.id &&
    // Public https hosts only: not this computer or the network it is on
    // (corsScope.js).
    readableByPage(details.url);
  // The origin each request was sent with. Usually mihrab://app, but after
  // a cross-origin redirect Chromium sends `Origin: null`, as the Fetch
  // spec has it — and GitHub's release downloads redirect to its asset
  // host, so a fixed mihrab://app answer blocked every tajwīd page that
  // took the page's own fetch. The answer echoes what was asked.
  const origins = new Map();
  session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
    if (fromApp(details)) {
      const key = Object.keys(details.requestHeaders).find(k => k.toLowerCase() === 'origin');
      if (key) origins.set(details.id, details.requestHeaders[key]);
    }
    callback({ requestHeaders: details.requestHeaders });
  });
  const forget = details => origins.delete(details.id);
  session.defaultSession.webRequest.onCompleted(forget);
  session.defaultSession.webRequest.onErrorOccurred(forget);
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    if (!fromApp(details)) return callback({});
    const headers = { ...details.responseHeaders };
    for (const k of Object.keys(headers)) {
      if (/^access-control-allow-/i.test(k)) delete headers[k];
    }
    headers['Access-Control-Allow-Origin'] = [origins.get(details.id) ?? 'mihrab://app'];
    headers['Access-Control-Allow-Headers'] = ['*'];
    headers['Access-Control-Allow-Methods'] = ['GET, POST, HEAD, OPTIONS'];
    headers['Access-Control-Expose-Headers'] = ['*'];
    const preflight = details.method === 'OPTIONS';
    callback({
      responseHeaders: headers,
      ...(preflight ? { statusLine: 'HTTP/1.1 204 No Content' } : {}),
    });
  });
}

function createWindow() {
  win = new BrowserWindow({
    show: false,
    icon: path.join(__dirname, '..', 'resources', 'icon.png'),
    width: 1100,
    height: 800,
    minWidth: 380,
    minHeight: 560,
    title: 'Mihrab',
    backgroundColor: '#0f3d33',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      // The adhan starts itself at prayer time, with nobody's click to
      // unlock audio — Chromium's autoplay rule must not apply.
      autoplayPolicy: 'no-user-gesture-required',
      // A hidden window (in the tray) must keep its timers and audio
      // running at full speed, or the adhan comes late or not at all.
      backgroundThrottling: false,
    },
  });
  // Links out of the app open in the system browser, never in the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:|^mailto:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('mihrab://app/')) e.preventDefault();
  });
  void win.loadURL('mihrab://app/index.html');
  // Started at login: run in the tray, window unshown, until asked for.
  win.once('ready-to-show', () => {
    if (!bg?.startedHidden()) win.show();
  });
  bg?.attach(win);
  debugHooks(win);
  win.on('closed', () => {
    win = null;
  });
}

/**
 * Development aid, off unless MIHRAB_DEBUG is set: the page's console goes
 * to stdout, and MIHRAB_SNAPSHOT=<file.png> saves what the window shows a
 * few seconds after load, then quits — enough to check a build from a
 * terminal without looking at it.
 */
function debugHooks(w) {
  if (!process.env.MIHRAB_DEBUG) return;
  w.webContents.on('console-message', e => {
    process.stdout.write(`[page:${e.level}] ${e.message}\n`);
  });
  w.webContents.on('render-process-gone', (_e, d) => process.stdout.write(`[page] gone: ${d.reason}\n`));
  const snap = process.env.MIHRAB_SNAPSHOT;
  if (snap) {
    w.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        const img = await w.webContents.capturePage();
        fs.writeFileSync(snap, img.toPNG());
        process.stdout.write(`[debug] snapshot -> ${snap}\n`);
        app.exit(0);
      }, Number(process.env.MIHRAB_SNAPSHOT_DELAY || 6000));
    });
  }
}

/**
 * The clock the computer shows. Windows keeps a time format the reader can
 * change apart from the region ("HH:mm", "h:mm tt"), asked for as the app
 * starts and here before the page asks; Linux has LC_TIME.
 */
let clock24;
if (process.platform === 'win32') {
  require('child_process').execFile(
    'reg',
    ['query', 'HKCU\\Control Panel\\International', '/v', 'sShortTime'],
    { windowsHide: true, timeout: 3000 },
    (err, out) => {
      const format = err ? null : /sShortTime\s+REG_SZ\s+(.+)/.exec(String(out))?.[1];
      if (format) clock24 = /H/.test(format);
    },
  );
}
function clockLocale() {
  const env = process.platform === 'linux' && (process.env.LC_ALL || process.env.LC_TIME || process.env.LANG);
  const named = env && /^([a-z]{2,3})[_-]([A-Z]{2})/.exec(env);
  return named ? `${named[1]}-${named[2]}` : app.getSystemLocale();
}

function registerIpc() {
  fsIpc.register();
  notifications.register(() => win);
  services.register(() => win);
  moveHints.register(() => win);

  const info = () => ({
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    locale: app.getLocale(),
    preferredLanguages: app.getPreferredSystemLanguages(),
    clock24,
    clockLocale: clockLocale(),
    name: app.getName(),
    hostname: require('os').hostname().replace(/\.local$/, ''),
  });
  ipcMain.handle('app:info', info);
  // Native module constants are synchronous on the phones; the preload reads
  // these once so the page can answer the same way.
  ipcMain.on('app:infoSync', e => {
    e.returnValue = info();
  });

  ipcMain.handle('app:openExternal', async (_e, url) => {
    if (typeof url !== 'string' || !/^(https?|mailto|geo|tel):/.test(url)) return false;
    await shell.openExternal(url);
    return true;
  });

  // Alert.alert: title, message and up to three buttons; resolves with the
  // index pressed, or the cancel button's when the dialog is dismissed.
  ipcMain.handle('dialog:alert', async (_e, title, message, buttons, cancelId) => {
    const labels = buttons && buttons.length ? buttons : ['OK'];
    const { response } = await dialog.showMessageBox(win ?? undefined, {
      type: 'none',
      title: title || 'Mihrab',
      message: title || '',
      detail: message || undefined,
      buttons: labels,
      cancelId: cancelId ?? -1,
      defaultId: Math.max(0, labels.length - 1),
      noLink: true,
    });
    return response;
  });

  ipcMain.on('tray:status', (_e, text) => bg?.setStatus(text));
  ipcMain.handle('clipboard:read', () => clipboard.readText());
  ipcMain.handle('clipboard:write', (_e, text) => clipboard.writeText(String(text ?? '')));
}

// Windows shows a toast only for an app it can name, and it names an app by
// its AppUserModelID — the one the installer gives the Start menu shortcut,
// which electron-builder takes from `build.appId`. Without this the toasts
// went out under Electron's own id, which nothing installed answers to, and
// Windows dropped them: no adhan banner, no reminder, nothing in the Action
// Center.
// From the Microsoft Store the package names the app itself
// (PackageFamilyName!App), and the toasts must go out under that name.
if (process.platform === 'win32' && !process.windowsStore) app.setAppUserModelId('com.prayer_times.desktop');

// One instance: a second launch focuses the first, so two copies never
// schedule the same adhan twice.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => bg?.show());
  app.whenReady().then(() => {
    serveScheme();
    registerIpc();
    allowAppRequests();
    // No tray in automated runs: they must be able to close the window.
    if (!process.env.MIHRAB_USER_DATA) bg = background.register(() => win);
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  // With the tray, closing the window never gets here; without it (an
  // automated run), closing the window ends the app.
  app.on('window-all-closed', () => {
    if (!bg) app.quit();
  });
}
