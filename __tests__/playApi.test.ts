/**
 * Google Play in a bad moment (scripts/play-api.ts), against a real server
 * on this machine that fails in each of the ways one can.
 */
import http from 'http';
import type { AddressInfo } from 'net';

const { playApi } = require('../scripts/play-api.ts');

/** Node's own http in fetch's clothes: the jest environment's fetch is React Native's. */
const fetch = (url: string, o: { method: string; headers: Record<string, string>; body?: string }) =>
  new Promise((resolve, reject) => {
    const req = http.request(url, { method: o.method, headers: o.headers }, res => {
      let text = '';
      res.on('data', d => (text += d));
      res.on('end', () =>
        resolve({ ok: res.statusCode! < 300, status: res.statusCode, text: async () => text, headers: { get: (k: string) => res.headers[k] ?? null } }),
      );
    });
    req.on('error', reject);
    req.end(o.body);
  });

type Reply = { status?: number; body?: unknown; drop?: boolean; after?: string };
let server: http.Server;
let base = '';
let seen: { line: string; auth?: string; body: string }[] = [];
let plan: (line: string, n: number) => Reply;
let clock = 0;
let waits: number[] = [];
let signIns = 0;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', d => (body += d));
    req.on('end', () => {
      const line = `${req.method} ${req.url}`;
      const n = seen.filter(s => s.line === line).length;
      seen.push({ line, auth: req.headers.authorization, body });
      const r = plan(line, n);
      if (r.drop) return void req.socket.destroy();
      res.writeHead(r.status ?? 200, r.after ? { 'retry-after': r.after } : {});
      res.end(JSON.stringify(r.body ?? {}));
    });
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise(done => server.close(done)));

const api = (signIn = async () => `t${++signIns}`) =>
  playApi({
    signIn,
    fetch,
    base,
    now: () => clock,
    sleep: async (ms: number) => {
      waits.push(ms);
      clock += ms;
    },
    log: () => undefined,
  });

beforeEach(() => {
  seen = [];
  waits = [];
  clock = 1_000_000;
  signIns = 0;
});

it('waits out two 503s, longer each time', async () => {
  plan = (_l, n) => (n < 2 ? { status: 503 } : { body: { id: 'e1' } });
  expect(await api().call('POST', `${base}/edits`, {})).toEqual({ id: 'e1' });
  expect(waits).toEqual([5_000, 20_000]);
});

it('gives up after four tries, with what Play said', async () => {
  plan = () => ({ status: 500, body: 'no' });
  await expect(api().call('GET', `${base}/x`)).rejects.toThrow('GET /x -> 500');
  expect(seen).toHaveLength(4);
});

it('waits as long as it is told to', async () => {
  plan = (_l, n) => (n ? {} : { status: 429, after: '42' });
  await api().call('GET', `${base}/x`);
  expect(waits).toEqual([42_000]);
});

it('does not ask twice what was refused: a version code already taken', async () => {
  plan = () => ({ status: 403, body: { error: 'Version code 283 has already been used.' } });
  await expect(api().call('POST', `${base}/edits/1/bundles`, 'aab', 'application/octet-stream')).rejects.toThrow('already been used');
  expect(seen).toHaveLength(1);
});

it('an upload whose answer was lost is looked up, not sent again', async () => {
  plan = line => (line.startsWith('POST') ? { drop: true } : { body: { bundles: [{ versionCode: 283 }] } });
  const a = api();
  const bundle = await a.call('POST', `${base}/edits/1/bundles`, 'aab', 'application/octet-stream', async () =>
    (await a.call('GET', `${base}/edits/1/bundles`)).bundles.find((b: { versionCode: number }) => b.versionCode === 283),
  );
  expect(bundle).toEqual({ versionCode: 283 });
  expect(seen.map(s => s.line)).toEqual(['POST /edits/1/bundles', 'GET /edits/1/bundles']);
});

it('an upload that did not arrive is sent again, whole', async () => {
  plan = (line, n) => (line.startsWith('POST') ? (n ? { body: { versionCode: 283 } } : { status: 502 }) : { body: {} });
  const a = api();
  await a.call('POST', `${base}/up`, 'the bundle', 'application/octet-stream', async () => undefined);
  expect(seen.map(s => s.body)).toEqual(['the bundle', 'the bundle']);
});

it('signs in again when the sign-in is older than 45 minutes', async () => {
  plan = () => ({});
  const a = api();
  await a.call('GET', `${base}/a`);
  clock += 44 * 60_000;
  await a.call('GET', `${base}/b`);
  clock += 2 * 60_000;
  await a.call('GET', `${base}/c`);
  expect(seen.map(s => s.auth)).toEqual(['Bearer t1', 'Bearer t1', 'Bearer t2']);
});

it('waits out a sign-in that fails in passing', async () => {
  plan = () => ({});
  let n = 0;
  await api(async () => {
    if (!n++) throw Object.assign(new Error('no token: 503'), { passing: true });
    return 'late';
  }).call('GET', `${base}/a`);
  expect(seen[0].auth).toBe('Bearer late');
});

it('a DELETE that worked and lost its answer is done', async () => {
  plan = (_l, n) => (n ? { status: 404 } : { drop: true });
  await expect(api().call('DELETE', `${base}/edits/1`)).resolves.toEqual({});
});
