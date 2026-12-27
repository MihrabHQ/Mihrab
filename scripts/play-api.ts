/**
 * Google Play's API, asked in a way that survives a bad moment.
 *
 * A release that has built for forty minutes must not end on one 503. A
 * request that was turned away (429, 5xx, no answer at all) is asked again,
 * up to four times in all, waiting longer each time or as long as the
 * answer says.
 *
 * AN ANSWER THAT IS LOST IS NOT A REQUEST THAT WAS. Play may have taken a
 * bundle or a commit and the answer gone missing, and sending either twice
 * is an error of its own. So a request that must happen once says how to
 * find out whether it did (`landed`), and that is asked before it is sent
 * again.
 *
 * Used by scripts/play-release.ts; __tests__/playApi.test.ts runs it against
 * a server that fails in each of these ways.
 */

const PASSING = new Set([429, 500, 502, 503, 504]);
const WAITS = [5_000, 20_000, 60_000];
/** A sign-in lasts under an hour, and an upload can take twenty minutes of it. */
const SIGN_IN_FOR = 45 * 60_000;

function playApi({ signIn, fetch, now = Date.now, sleep = (ms: number | undefined) => new Promise(r => setTimeout(r, ms)), log = console.log, base = '' }: any) {
  let token: any;
  let since = 0;
  async function bearer() {
    if (!token || now() - since > SIGN_IN_FOR) {
      token = await persist('the sign-in', signIn, undefined);
      since = now();
    }
    return token;
  }

  /** Run `once` until it gives an answer; it throws `{ passing: true }` for a failure worth waiting out. */
  async function persist(what: string, once: { (): Promise<any>; (): any; }, landed: (() => any) | undefined) {
    for (let i = 0; ; i++) {
      try {
        return await once();
      } catch (e: any) {
        if (!e.passing || i >= WAITS.length) throw e;
        const wait = e.after ?? WAITS[i];
        log(`${what}: ${String(e.message).split('\n')[0].slice(0, 160)}; asking again in ${Math.round(wait / 1000)} s`);
        await sleep(wait);
        const there = landed && (await landed());
        if (there) {
          log(`${what}: it had arrived`);
          return there;
        }
      }
    }
  }

  async function send(method: any, url: string, body: null, type: any) {
    const authorization = `Bearer ${await bearer()}`;
    let r;
    let text;
    try {
      r = await fetch(url, {
        method,
        headers: { authorization, ...(type ? { 'content-type': type } : body ? { 'content-type': 'application/json' } : {}) },
        body: body == null ? undefined : type ? body : JSON.stringify(body),
        signal: AbortSignal.timeout(20 * 60_000),
      });
      text = await r.text();
    } catch (e: any) {
      throw Object.assign(new Error(`${method} ${url.replace(base, '')} -> no answer (${e.cause?.code ?? e.message})`), { passing: true });
    }
    if (r.ok) return text ? JSON.parse(text) : {};
    const after = Number(r.headers.get('retry-after'));
    throw Object.assign(new Error(`${method} ${url.replace(base, '')} -> ${r.status} ${text.slice(0, 600)}`), {
      status: r.status,
      passing: PASSING.has(r.status),
      after: after > 0 ? Math.min(after * 1000, 5 * 60_000) : undefined,
    });
  }

  /** `landed`: asked before a second try; what it gives, when it gives something, is the answer. */
  function call(method: string, url: string, body: any, type: any, landed: any) {
    let tries = 0;
    return persist(
      `${method} ${url.replace(base, '').replace(/\?.*/, '')}`,
      () => {
        tries++;
        return send(method, url, body, type).catch(e => {
          // The first DELETE did it, and its answer was lost.
          if (method === 'DELETE' && tries > 1 && (e.status === 404 || e.status === 410)) return {};
          throw e;
        });
      },
      landed,
    );
  }
  return { call, persist };
}

export { playApi, PASSING };
