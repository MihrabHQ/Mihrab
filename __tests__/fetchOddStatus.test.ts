/**
 * An answer with a status outside 200–599 is a failed request, not a crash.
 *
 * On 28 December 2026 OpenStreetMap's place-name service answered 629. The
 * fetch React Native uses builds its Response in a timer, and Response throws
 * on such a status: outside every try/catch, so the app closed, on any screen
 * and again at the next start. patches/whatwg-fetch+*.patch turns it into the
 * error a lost connection gives, which every caller already handles.
 */
import { readFileSync } from 'fs';
import path from 'path';

const SOURCE = readFileSync(
  path.join(__dirname, '../node_modules/whatwg-fetch/dist/fetch.umd.js'),
  'utf8',
);

/** The library as the phone runs it, over a request that ends with `status`. */
function fetchAnswering(status: number): (url: string) => Promise<Response> {
  class FakeRequest {
    status = status;
    statusText = '';
    response = 'body';
    responseURL = 'https://example.org/';
    onload: () => void = () => {};
    open() {}
    setRequestHeader() {}
    getAllResponseHeaders() {
      return '';
    }
    send() {
      this.onload();
    }
  }
  const lib: { fetch?: (url: string) => Promise<Response> } = {};
  // eslint-disable-next-line no-new-func
  new Function('exports', 'module', 'XMLHttpRequest', SOURCE)(
    lib,
    {},
    FakeRequest,
  );
  return lib.fetch!;
}

describe('a status that is no status', () => {
  it.each([0, 199, 600, 629, 999])('%i is a failed request', async status => {
    await expect(fetchAnswering(status)('https://example.org/')).rejects.toThrow(
      'Network request failed',
    );
  });

  it.each([200, 404, 503, 599])('%i is still an answer', async status => {
    const res = await fetchAnswering(status)('https://example.org/');
    expect(res.status).toBe(status);
  });
});
