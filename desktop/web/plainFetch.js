/**
 * `fetch`, without the two headers a page may not send for free.
 *
 * On the phones the app names itself in `User-Agent` and asks for a fresh
 * copy with `Cache-Control`. A browser that lets a page set either — Safari
 * and Firefox do for the first, all of them for the second — must then ask
 * the server's leave before the request itself, and GitHub, where the
 * methods' feed is, answers that question with 403. So in Safari and Firefox
 * the feed was never read at all: no newer corrections, no announced Hijri
 * dates. Chrome drops the first header without a word, which is why it was
 * not seen.
 *
 * A page cannot name itself anyway, and "fresh" has a word of its own.
 */
export function plainRequest(init) {
  if (!init || !init.headers) return init;
  const headers = new Headers(init.headers);
  const fresh = /no-cache|no-store/i.exec(headers.get('cache-control') ?? '');
  headers.delete('user-agent');
  headers.delete('cache-control');
  return { ...init, headers, ...(fresh && !init.cache ? { cache: fresh[0].toLowerCase() } : {}) };
}

export function installPlainFetch(target = window) {
  const real = target.fetch.bind(target);
  target.fetch = (input, init) => real(input, plainRequest(init));
}
