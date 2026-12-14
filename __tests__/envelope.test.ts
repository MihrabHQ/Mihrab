/**
 * The sealed envelope: who can open it, who cannot, and what survives the
 * trip through a JSON file on disk.
 *
 * Every test here goes through the real tweetnacl. Only the platform's
 * randomness is substituted, because there is no native module under jest —
 * and it is substituted with node's CSPRNG rather than a counter, so a nonce
 * that got reused would show up as a passing test that should not pass.
 */
import { randomBytes as nodeRandomBytes } from 'crypto';
import nacl from 'tweetnacl';

jest.mock('../src/sync/secureRandom', () => {
  const actual = jest.requireActual('../src/sync/secureRandom');
  // Required inside the factory, not closed over: jest hoists this above the
  // imports and refuses any out-of-scope reference.
  const { randomBytes: nodeBytes } = require('crypto');
  return {
    ...actual,
    randomBytes: jest.fn(async (n: number) => new Uint8Array(nodeBytes(n))),
  };
});

import {
  ENVELOPE_FORMAT,
  ENVELOPE_VERSION,
  open,
  seal,
  type Envelope,
} from '../src/sync/envelope';
import { fromBase64, toBase64 } from '../src/sync/secureRandom';

/**
 * A device, made the way the app makes one: 32 bytes from the CSPRNG handed
 * to `fromSecretKey`, never `nacl.box.keyPair()` — see `secureRandom.ts` for
 * why the PRNG is left unset.
 */
function device() {
  const pair = nacl.box.keyPair.fromSecretKey(
    new Uint8Array(nodeRandomBytes(nacl.box.secretKeyLength)),
  );
  return { publicKey: pair.publicKey, secretKey: pair.secretKey };
}

const PAYLOAD = JSON.stringify({
  format: 'mihrab.snapshot',
  data: { journal: [{ date: '2026-08-20', prayer: 'fajr' }] },
});

/** The file as it actually travels: stringified and parsed back. */
function throughDisk(envelope: Envelope): unknown {
  return JSON.parse(JSON.stringify(envelope));
}

describe('the round trip', () => {
  it('hands the payload back to the recipient it was sealed for', async () => {
    const a = device();
    const b = device();

    const envelope = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      senderName: "Hassan's phone",
      recipients: [b.publicKey],
    });

    const result = open({
      envelope: throughDisk(envelope),
      mySecretKey: b.secretKey,
      myPublicKey: b.publicKey,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.json).toBe(PAYLOAD);
    expect(toBase64(result.senderPublicKey)).toBe(toBase64(a.publicKey));
    expect(result.senderName).toBe("Hassan's phone");
  });

  it('carries no name when the sender gave none', async () => {
    const a = device();
    const b = device();
    const envelope = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: [b.publicKey],
    });
    expect(envelope.sender.name).toBeUndefined();

    const result = open({
      envelope,
      mySecretKey: b.secretKey,
      myPublicKey: b.publicKey,
    });
    expect(result.ok && result.senderName).toBeUndefined();
  });

  it('carries a payload that is not ASCII', async () => {
    const a = device();
    const b = device();
    // The journal has notes, and the app ships in thirteen languages. This
    // is the case that broke on a real device: Hermes has no TextDecoder,
    // and node does, so the round trip passed here and threw there.
    const arabic = JSON.stringify({
      note: 'صلاة الفجر في المسجد 🕌',
      surah: '晨礼',
      city: 'Göteborg',
    });
    const envelope = await seal({
      json: arabic,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: [b.publicKey],
    });

    const result = open({
      envelope: throughDisk(envelope),
      mySecretKey: b.secretKey,
      myPublicKey: b.publicKey,
    });
    expect(result.ok && result.json).toBe(arabic);
  });

  it('never repeats a nonce, so sealing the same data twice differs', async () => {
    const a = device();
    const b = device();
    const args = {
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: [b.publicKey],
    };
    const first = await seal(args);
    const second = await seal(args);

    expect(first.nonce).not.toBe(second.nonce);
    expect(first.body).not.toBe(second.body);
    expect(first.keys[0].nonce).not.toBe(second.keys[0].nonce);
  });
});

describe('the announcement in the clear', () => {
  it('names the sender without needing any key to read it', async () => {
    const a = device();
    const b = device();
    const envelope = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      senderName: 'Tablet',
      recipients: [b.publicKey],
    });

    // This is the whole point of the header: A has never heard of B, so when
    // B writes the first file back, A must be able to learn who it is from
    // before it can decrypt anything.
    const raw = throughDisk(envelope) as Envelope;
    expect(raw.sender.pk).toBe(toBase64(a.publicKey));
    expect(raw.sender.name).toBe('Tablet');
  });

  it('does not let a claimed key open anything it does not hold', async () => {
    const a = device();
    const b = device();
    const impostor = device();

    const envelope = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: [b.publicKey],
    });
    // Rewriting the header is trivial — it is plaintext. It buys nothing:
    // the boxed content key was sealed with A's secret half, and claiming
    // to be the impostor makes it undecryptable rather than readable.
    const forged = { ...(throughDisk(envelope) as Envelope) };
    forged.sender = { pk: toBase64(impostor.publicKey), name: 'A, honestly' };

    const result = open({
      envelope: forged,
      mySecretKey: b.secretKey,
      myPublicKey: b.publicKey,
    });
    expect(result).toEqual({ ok: false, reason: 'undecryptable' });
  });
});

describe('who cannot open it', () => {
  it('turns away a device that was not a recipient', async () => {
    const a = device();
    const b = device();
    const stranger = device();

    const envelope = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: [b.publicKey],
    });

    const result = open({
      envelope,
      mySecretKey: stranger.secretKey,
      myPublicKey: stranger.publicKey,
    });
    expect(result).toEqual({ ok: false, reason: 'not-for-us' });
  });

  it('skips the file this very device wrote', async () => {
    const a = device();
    const b = device();
    const envelope = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: [b.publicKey],
    });

    // A reading the folder it just wrote to. Cheap to detect and worth
    // detecting: without it, every scan reports one undecryptable file.
    const result = open({
      envelope,
      mySecretKey: a.secretKey,
      myPublicKey: a.publicKey,
    });
    expect(result).toEqual({ ok: false, reason: 'from-ourselves' });
  });

  it('refuses a tampered body rather than returning half of it', async () => {
    const a = device();
    const b = device();
    const envelope = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: [b.publicKey],
    });

    const bytes = fromBase64(envelope.body);
    bytes[bytes.length - 1] ^= 0x01;
    const tampered = { ...envelope, body: toBase64(bytes) };

    const result = open({
      envelope: tampered,
      mySecretKey: b.secretKey,
      myPublicKey: b.publicKey,
    });
    expect(result).toEqual({ ok: false, reason: 'undecryptable' });
  });

  it('refuses a tampered content key', async () => {
    const a = device();
    const b = device();
    const envelope = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: [b.publicKey],
    });

    const bytes = fromBase64(envelope.keys[0].key);
    bytes[0] ^= 0xff;
    const tampered = {
      ...envelope,
      keys: [{ ...envelope.keys[0], key: toBase64(bytes) }],
    };

    const result = open({
      envelope: tampered,
      mySecretKey: b.secretKey,
      myPublicKey: b.publicKey,
    });
    expect(result).toEqual({ ok: false, reason: 'undecryptable' });
  });
});

describe('files that are not ours', () => {
  const b = device();
  const openAs = (envelope: unknown) =>
    open({ envelope, mySecretKey: b.secretKey, myPublicKey: b.publicKey });

  it.each([
    ['null', null],
    ['a string', 'MHRB-ABCDEF'],
    ['an unrelated document', { format: 'mihrab.snapshot', data: {} }],
    ['a header with no body', { format: ENVELOPE_FORMAT, sender: { pk: 'x' } }],
    [
      'a header with no sender',
      { format: ENVELOPE_FORMAT, body: 'x', nonce: 'y', keys: [] },
    ],
  ])('reads %s as somebody else’s file, quietly', (_label, value) => {
    expect(openAs(value)).toEqual({ ok: false, reason: 'not-an-envelope' });
  });

  it('names a future version rather than failing to decrypt it', async () => {
    const a = device();
    const envelope = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: [b.publicKey],
    });

    // An older app meeting a newer one must say "I can't read this yet",
    // not "this is corrupt" — the two lead the user to different actions.
    const result = openAs({ ...envelope, version: ENVELOPE_VERSION + 1 });
    expect(result).toEqual({ ok: false, reason: 'unsupported-version' });
  });
});

describe('more than two devices', () => {
  it('encrypts the payload once and boxes only the key per device', async () => {
    const a = device();
    const others = [device(), device(), device()];

    const one = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: [others[0].publicKey],
    });
    const three = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: others.map(d => d.publicKey),
    });

    expect(one.keys).toHaveLength(1);
    expect(three.keys).toHaveLength(3);
    // The cost of a third device is one sealed key, not a third copy of a
    // year of journal — which is the entire reason for the hybrid scheme.
    const perDevice =
      fromBase64(three.keys[0].key).length +
      fromBase64(three.keys[0].nonce).length;
    expect(perDevice).toBeLessThan(100);
    expect(fromBase64(three.body).length).toBe(fromBase64(one.body).length);
  });

  it('lets every recipient open the same file', async () => {
    const a = device();
    const others = [device(), device(), device()];
    const envelope = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: others.map(d => d.publicKey),
    });

    for (const d of others) {
      const result = open({
        envelope: throughDisk(envelope),
        mySecretKey: d.secretKey,
        myPublicKey: d.publicKey,
      });
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.json).toBe(PAYLOAD);
    }
  });

  it('drops a recipient whose key is the wrong length instead of throwing', async () => {
    const a = device();
    const b = device();
    // A truncated entry in the peer list must not stop the other devices
    // being sent to — the alternative is one bad row breaking all sync.
    const envelope = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: [new Uint8Array(8), b.publicKey],
    });

    expect(envelope.keys).toHaveLength(1);
    expect(envelope.keys[0].to).toBe(toBase64(b.publicKey));
  });
});

describe('the shape on disk', () => {
  it('is plain JSON with a format and a timestamp', async () => {
    const a = device();
    const b = device();
    const envelope = await seal({
      json: PAYLOAD,
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      recipients: [b.publicKey],
      now: new Date('2026-08-23T09:15:00.000Z'),
    });

    expect(envelope.format).toBe('mihrab.envelope');
    expect(envelope.version).toBe(1);
    expect(envelope.createdAt).toBe('2026-08-23T09:15:00.000Z');
    expect(JSON.parse(JSON.stringify(envelope))).toEqual(envelope);
  });

  it('leaves nothing of the payload readable in the file', async () => {
    const a = device();
    const b = device();
    const envelope = await seal({
      json: JSON.stringify({ note: 'missed fajr, overslept' }),
      senderSecretKey: a.secretKey,
      senderPublicKey: a.publicKey,
      senderName: 'Phone',
      recipients: [b.publicKey],
    });

    const onDisk = JSON.stringify(envelope);
    expect(onDisk).not.toContain('overslept');
    expect(onDisk).not.toContain('note');
    // The two things that ARE readable, on purpose.
    expect(onDisk).toContain('Phone');
    expect(onDisk).toContain(toBase64(a.publicKey));
  });
});

describe('a file shaped like an envelope but wrong inside (security review, Dec 2026)', () => {
  // TweetNaCl throws on a key or nonce of the wrong size. A file anyone
  // with the folder can write must never throw out of `open`.
  async function sealed() {
    const a = device();
    const b = device();
    const envelope = throughDisk(
      await seal({ json: PAYLOAD, senderSecretKey: a.secretKey, senderPublicKey: a.publicKey, recipients: [b.publicKey] }),
    ) as Record<string, any>;
    const openIt = (e: unknown) => open({ envelope: e, mySecretKey: b.secretKey, myPublicKey: b.publicKey });
    return { envelope, openIt };
  }
  const short = toBase64(new Uint8Array(5));

  const breakages: Array<[string, (e: Record<string, any>) => void]> = [
    ['a sender key of the wrong length', e => { e.sender.pk = short; }],
    ['a wrap nonce of the wrong length', e => { e.keys[0].nonce = short; }],
    ['a wrapped key of the wrong length', e => { e.keys[0].key = short; }],
    ['a body nonce of the wrong length', e => { e.nonce = short; }],
    ['a number where the wrapped key belongs', e => { e.keys[0].key = 7; }],
    ['an object where the wrap nonce belongs', e => { e.keys[0].nonce = {}; }],
    ['a body that is not base64', e => { e.body = '%%%not base64%%%'; }],
    ['an empty body', e => { e.body = ''; }],
  ];
  it.each(breakages)('%s is undecryptable, not an exception', async (_name, breakIt) => {
    const { envelope, openIt } = await sealed();
    breakIt(envelope);
    let result: ReturnType<typeof open> | undefined;
    expect(() => { result = openIt(envelope); }).not.toThrow();
    expect(result).toEqual({ ok: false, reason: 'undecryptable' });
  });

  it('skips junk in the recipient list and still opens what is ours', async () => {
    const { envelope, openIt } = await sealed();
    envelope.keys.unshift(null, 3, 'x', { to: 9 });
    const result = openIt(envelope);
    expect(result.ok).toBe(true);
  });

  it('does not hand on a sender name that is not text', async () => {
    const { envelope, openIt } = await sealed();
    envelope.sender.name = { toString: 'x' };
    const result = openIt(envelope);
    expect(result.ok && result.senderName).toBeUndefined();
  });
});

describe('a file is bound to its sender (security review, Dec 2026)', () => {
  // A, B and C have all accepted each other. C holds the content key of
  // everything A sends — that is what being a recipient means.
  async function threeDevices() {
    const a = device();
    const b = device();
    const c = device();
    const fromA = throughDisk(
      await seal({ json: PAYLOAD, senderSecretKey: a.secretKey, senderPublicKey: a.publicKey, senderName: 'A', recipients: [b.publicKey, c.publicKey] }),
    ) as Envelope;
    const asB = (e: unknown) => open({ envelope: e, mySecretKey: b.secretKey, myPublicKey: b.publicKey });
    return { a, b, c, fromA, asB };
  }
  /** What C can do: open A's file for its content key, and seal another body under it. */
  function bodyByC(fromA: Envelope, c: ReturnType<typeof device>, a: ReturnType<typeof device>, json: string) {
    const mine = fromA.keys.find(k => k.to === toBase64(c.publicKey))!;
    const contentKey = nacl.box.open(fromBase64(mine.key), fromBase64(mine.nonce), a.publicKey, c.secretKey)!;
    const nonce = new Uint8Array(nodeRandomBytes(nacl.secretbox.nonceLength));
    return { nonce: toBase64(nonce), body: toBase64(nacl.secretbox(new TextEncoder().encode(json), nonce, contentKey)) };
  }
  const FORGED = JSON.stringify({ format: 'mihrab.snapshot', data: { journal: [] }, forged: true });

  it('opens as bound, and says so', async () => {
    const { fromA, asB } = await threeDevices();
    const result = asB(fromA);
    expect(result.ok && result.bound).toBe(true);
    expect(fromA.keys.every(k => typeof k.bind === 'string' && typeof k.bn === 'string')).toBe(true);
  });

  it('refuses another recipient’s body under the sender’s own wrapped keys', async () => {
    const { a, c, fromA, asB } = await threeDevices();
    const forged = { ...fromA, ...bodyByC(fromA, c, a, FORGED) };
    // Without the binding this is exactly the file B would have opened as A's.
    const unbound = { ...forged, keys: forged.keys.map(({ bind: _b, bn: _n, ...k }) => k) };
    const stripped = asB(unbound);
    expect(stripped.ok && stripped.json).toBe(FORGED);
    expect(stripped.ok && stripped.bound).toBe(false);
    // With it, it is not A's file.
    expect(asB(forged)).toEqual({ ok: false, reason: 'undecryptable' });
  });

  it.each([
    ['the name it goes by', (e: Envelope) => { e.sender.name = 'Someone else'; }],
    ['when it says it was written', (e: Envelope) => { e.createdAt = '2031-01-01T00:00:00.000Z'; }],
    ['a name added where there was none', (e: Envelope) => { delete e.sender.name; e.sender.name = 'x'; }],
  ])('refuses a file with %s changed', async (_what, change) => {
    const { fromA, asB } = await threeDevices();
    change(fromA);
    expect(asB(fromA)).toEqual({ ok: false, reason: 'undecryptable' });
  });

  it('refuses a binding moved from another of the sender’s files', async () => {
    const { a, b, fromA, asB } = await threeDevices();
    const other = throughDisk(
      await seal({ json: FORGED, senderSecretKey: a.secretKey, senderPublicKey: a.publicKey, senderName: 'A', recipients: [b.publicKey] }),
    ) as Envelope;
    const mineInOther = other.keys[0];
    const moved = { ...fromA, keys: fromA.keys.map(k => (k.to === mineInOther.to ? { ...k, bind: mineInOther.bind, bn: mineInOther.bn } : k)) };
    expect(asB(moved)).toEqual({ ok: false, reason: 'undecryptable' });
  });

  it.each([
    ['half a binding', (k: Record<string, unknown>) => { delete k.bn; }],
    ['a binding of the wrong length', (k: Record<string, unknown>) => { k.bind = 'AAAA'; }],
    ['a binding that is not text', (k: Record<string, unknown>) => { k.bind = 5; }],
  ])('refuses %s, and does not throw', async (_what, breakIt) => {
    const { fromA, asB } = await threeDevices();
    for (const k of fromA.keys) breakIt(k as unknown as Record<string, unknown>);
    expect(() => asB(fromA)).not.toThrow();
    expect(asB(fromA)).toEqual({ ok: false, reason: 'undecryptable' });
  });

  it('still opens a file from a build that did not bind, and says it is not bound', async () => {
    const { fromA, asB } = await threeDevices();
    const old = { ...fromA, keys: fromA.keys.map(({ bind: _b, bn: _n, ...k }) => k) };
    const result = asB(old);
    expect(result.ok && result.json).toBe(PAYLOAD);
    expect(result.ok && result.bound).toBe(false);
  });
});
