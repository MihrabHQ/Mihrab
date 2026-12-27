/**
 * The desktop app's hidden window, where a card is drawn as a picture, stays
 * on the page it was given (security review, Dec 2026).
 * desktop/electron/drawMarkup.js has the why: its policy stopped script and
 * fetches but not `<meta http-equiv="refresh">`, which sent the window to any
 * address and the picture of it back to the app's page.
 */
type DrawnRequestFilter = (details: { webContentsId?: number; url: string }, callback: (r: { cancel: boolean }) => void) => void;
type DrawnWindowMock = {
  filter: DrawnRequestFilter | null;
  handlers: Record<string, (e: { preventDefault: () => void }) => void>;
  opener: (() => { action: string }) | null;
  url: string;
  destroyed: number;
  shots: number;
};
const mock: DrawnWindowMock = { filter: null, handlers: {}, opener: null, url: '', destroyed: 0, shots: 0 };

jest.mock(
  'electron',
  () => ({
    session: { defaultSession: { webRequest: { onBeforeRequest: (l: DrawnRequestFilter) => { mock.filter = l; } } } },
    nativeImage: { createFromBuffer: () => ({ getSize: () => ({ width: 100, height: 50 }), resize: () => ({}) }) },
    BrowserWindow: class {
      webContents = {
        id: 7,
        on: (name: string, h: (e: { preventDefault: () => void }) => void) => { mock.handlers[name] = h; },
        setWindowOpenHandler: (h: () => { action: string }) => { mock.opener = h; },
        getURL: () => mock.url,
        executeJavaScript: async () => true,
        debugger: {
          attach: () => undefined,
          sendCommand: async (name: string) => {
            if (name === 'Page.captureScreenshot') mock.shots++;
            return { data: '' };
          },
        },
      };
      loadURL = async (u: string) => { if (!mock.url) mock.url = u; };
      destroy = () => { mock.destroyed++; };
    },
  }),
  { virtual: true },
);

const { drawMarkup } = require('../desktop/electron/drawMarkup') as {
  drawMarkup: (p: object, o: object) => Promise<unknown>;
};
const page = { html: '<p>x</p>', css: '', width: 100, height: 50 };
const asked = (id: number | undefined, url: string) => {
  let cancelled: boolean | null = null;
  mock.filter!({ webContentsId: id, url }, r => { cancelled = r.cancel; });
  return cancelled;
};

beforeEach(() => {
  mock.url = '';
  mock.shots = 0;
});

describe('the hidden window a card is drawn in', () => {
  it('is photographed on its own page', async () => {
    await drawMarkup(page, { width: 100, height: 50 });
    expect(mock.shots).toBe(1);
    expect(mock.destroyed).toBeGreaterThan(0);
  });

  it('may not navigate, be redirected or open a window', async () => {
    await drawMarkup(page, { width: 100, height: 50 });
    for (const name of ['will-navigate', 'will-redirect']) {
      const event = { preventDefault: jest.fn() };
      mock.handlers[name]!(event);
      expect(event.preventDefault).toHaveBeenCalled();
    }
    expect(mock.opener!()).toEqual({ action: 'deny' });
  });

  it('is not photographed anywhere else', async () => {
    mock.url = 'https://192.168.1.1/';
    await expect(drawMarkup(page, { width: 100, height: 50 })).rejects.toThrow('the card left its page');
    expect(mock.shots).toBe(0);
  });

  it('asks for nothing but the app\'s own scheme and data while it draws, and holds no other window to that', async () => {
    let during: (boolean | null)[] = [];
    const real = mock.handlers;
    mock.handlers = new Proxy(real, {
      set(target, name: string, value) {
        // The handlers are set once the window is being held: ask now.
        if (name === 'will-navigate') {
          during = [
            asked(7, 'https://example.org/'),
            asked(7, 'http://192.168.1.1/'),
            asked(7, 'file:///etc/passwd'),
            asked(7, 'mihrab://app/_drawn/1'),
            asked(7, 'mihrab://files/Documents/a.png'),
            asked(7, 'data:image/png;base64,AA=='),
            asked(3, 'https://example.org/'),
            asked(undefined, 'https://example.org/'),
          ];
        }
        target[name] = value;
        return true;
      },
    });
    await drawMarkup(page, { width: 100, height: 50 });
    mock.handlers = real;
    expect(during).toEqual([true, true, true, false, false, false, false, false]);
    // Done: the id is let go, so a later window that is given it is not held.
    expect(asked(7, 'https://example.org/')).toBe(false);
  });
});
