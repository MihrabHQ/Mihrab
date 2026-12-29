/**
 * The devices this one syncs with: who they are, how they got here, and
 * why the list never leaves the phone it was made on.
 *
 * ── THIS LIST MUST NOT TRAVEL ─────────────────────────────────────────
 *
 * It is the one piece of sync state that is emphatically NOT part of the
 * snapshot, and the reason is not privacy — it is that pairing would become
 * transitive by accident. Snapshots get exported to a file, and files get
 * sent to people: a friend who imports your export to look at the format
 * would silently join your device set, and your next sync would seal a copy
 * of your journal to their key. Pairing is a decision someone makes by
 * carrying a code, once, per device. Nothing else may create it.
 *
 * `syncCompleteness.test.ts` enforces that, and the reason is recorded there
 * alongside the reason the secret key stays.
 *
 * ── TWO WAYS IN, AND THEY ARE NOT THE SAME ────────────────────────────
 *
 * A peer arrives either because the user typed its code here (`via: 'code'`)
 * or because it wrote a file that named itself (`via: 'announced'`). The
 * second is what makes one code produce two-way sync — see `envelope.ts` —
 * and it is a weaker claim: it proves only that the sender had this device's
 * code, which is public by design — and in fact sits in the clear in every
 * file in the folder, as the recipient of each sealed key. So an announced
 * device is NOT trusted on arrival. It is kept as `pending`: nothing is
 * sealed to it and nothing from it is merged until the user accepts it on
 * the Sync screen, having compared its fingerprint with the one the other
 * device shows. Until then, anyone with write access to the folder gets a
 * row on a screen and nothing else. (Reported privately against 91cabca0:
 * before this, write access to the folder was read access to the record.)
 */
import { SYNC_PEERS_KEY } from '../storage/sensitiveKeys';
import {
  durableEncryptedGet,
  durableEncryptedSet,
} from '../storage/durableWrite';
import { fingerprintOf, getDeviceIdentity } from './deviceIdentity';
import { decode, KEY_BYTES } from './pairingCode';
import { clearRemoval, noteRemoval, removalOf } from './removedPeers';
import { fromBase64, toBase64 } from './secureRandom';
import { noted, quiet } from '../utils/quiet';

/**
 * Kept beside the secret half, in the Keystore / Keychain rather than
 * AsyncStorage. Not because public keys are secret — they are not — but
 * because a plaintext blob listing someone's devices ends up in Android's
 * automatic cloud backup, and the identity it belongs to does not.
 */
const PEERS_KEY = SYNC_PEERS_KEY;

/**
 * Well past any real household, and low enough to matter.
 *
 * Every peer costs 48 bytes in every file this device writes, and an
 * announcement is unauthenticated: anyone who can write to the shared folder
 * can add rows. Without a ceiling, a folder that turned hostile could grow
 * the header without bound. With one, the damage stops at a list the user
 * can see and prune.
 */
export const MAX_PEERS = 16;

export type PeerVia = 'code' | 'announced';

export type Peer = {
  /** base64 X25519 public key. The identity; everything else is a label. */
  pk: string;
  /** Six digits derived from `pk`, so two screens can be compared. */
  fingerprint: string;
  /** What the device called itself, or what the user renamed it to. */
  name?: string;
  /**
   * The name came from the user on THIS device, not from the peer.
   *
   * Kept apart from `via` because they answer different questions. `via`
   * says how the pairing was made; this says whose word the name is. They
   * were conflated at first, and the result was that a device you paired
   * with by typing its code stayed "Unnamed device" for ever — its own name
   * arrived in every file it sent and was thrown away, because it had been
   * added by code rather than by announcement.
   */
  renamedHere?: boolean;
  addedAt: string;
  /**
   * When a file from it was last OPENED — which is not when it was last
   * written, and the difference is the whole reason `dataAt` exists.
   *
   * Nothing in the shared folder is ever deleted, so a peer's file sits
   * there for ever and is re-read, re-decrypted and re-merged on every
   * single round. This stamp therefore says "now" for a device that has
   * been switched off for a month, and for a folder that stopped carrying
   * files between two devices a day ago. It is honest about what it
   * measures and useless as an answer to "is my other phone getting this?".
   *
   * Kept because the invite logic needs exactly what it measures: a peer
   * that has never had a file opened here has never demonstrated that it
   * knows this device, and is the one that still needs an introduction.
   */
  lastSeenAt?: string;
  /**
   * How old the peer's RECORD is — the `createdAt` of the newest snapshot
   * ever merged from it.
   *
   * This is the number a person means by "when did my other device last
   * sync". It comes from inside the sealed body, so it is the sender's own
   * account of when it built the file rather than anything the folder or a
   * passer-by could have written. Absent for a peer paired by an older
   * build, or one whose payload would not parse.
   */
  dataAt?: string;
  via: PeerVia;
  /**
   * Announced, and not yet accepted here. Sealed to by nobody, merged from
   * by nobody; shown with an Accept button. Cleared by `acceptPeer`, or by
   * the user typing its code, which is the same decision made the other
   * way round.
   */
  pending?: boolean;
  /**
   * This device has sent a file bound to it (`envelope.ts`,
   * `bindingDigest`). From then on a file in its name WITHOUT the binding
   * is not its file: a build that binds does not stop, and the only thing
   * that removes a binding is someone else rewriting the file. Never
   * unset; a device removed and paired again starts over.
   */
  binds?: boolean;
};

/**
 * Past this, a peer's record is old enough to be worth mentioning.
 *
 * A day, because the app's whole subject changes daily and every device in
 * a household gets picked up within one. Below that, "stale" would fire on
 * an evening out; above it, a folder that quietly stopped carrying files
 * gets another day to look like it is working.
 */
export const PEER_STALE_MS = 24 * 60 * 60 * 1000;

/** Whether a peer's record is old enough to say something about. */
export function peerIsStale(peer: Peer, now: number = Date.now()): boolean {
  if (!peer.dataAt) return false;
  const at = Date.parse(peer.dataAt);
  if (!Number.isFinite(at)) return false;
  return now - at > PEER_STALE_MS;
}

export type AddPeerError = 'bad-code' | 'this-device' | 'too-many';

export type AddPeerResult =
  | { ok: true; peer: Peer; already: boolean }
  | { ok: false; reason: AddPeerError };

/**
 * Read-through cache of the parsed list.
 *
 * Held for the same reason `deviceIdentity` holds its promise: the Sync
 * screen, a folder scan and a seal can all want the list at once, and three
 * concurrent read-modify-writes against one Keychain entry lose rows.
 * Every mutation below goes through `mutate`, which serialises on this.
 */
let cached: Promise<Peer[]> | null = null;
/** The tail of the write chain, so mutations queue instead of racing. */
let chain: Promise<unknown> = Promise.resolve();

function coerce(value: unknown): Peer[] {
  if (!Array.isArray(value)) return [];
  const out: Peer[] = [];
  const seen = new Set<string>();
  for (const row of value) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    if (typeof r.pk !== 'string') continue;
    // A row whose key is not a key can never be sealed to, and keeping it
    // would put a permanently broken entry on the user's screen.
    if (fromBase64(r.pk).length !== KEY_BYTES) continue;
    if (seen.has(r.pk)) continue;
    seen.add(r.pk);
    out.push({
      pk: r.pk,
      fingerprint:
        typeof r.fingerprint === 'string' && r.fingerprint.length === 6
          ? r.fingerprint
          : fingerprintOf(fromBase64(r.pk)),
      ...(typeof r.name === 'string' && r.name ? { name: r.name } : {}),
      ...(r.renamedHere === true ? { renamedHere: true } : {}),
      addedAt:
        typeof r.addedAt === 'string' ? r.addedAt : new Date(0).toISOString(),
      ...(typeof r.lastSeenAt === 'string' ? { lastSeenAt: r.lastSeenAt } : {}),
      ...(typeof r.dataAt === 'string' ? { dataAt: r.dataAt } : {}),
      via: r.via === 'code' ? 'code' : 'announced',
      ...(r.pending === true ? { pending: true } : {}),
      ...(r.binds === true ? { binds: true } : {}),
    });
  }
  return out.slice(0, MAX_PEERS);
}

async function read(): Promise<Peer[]> {
  let raw: string | null = null;
  try {
    // Sensitive: never kept in plaintext — see `durableWrite.ts`.
    raw = await durableEncryptedGet(PEERS_KEY, { sensitive: true });
  } catch (quietError) {
    quiet('sync/peers', quietError);
    // An unreadable Keychain is a bad moment to throw: the caller is either
    // drawing a screen or sealing a file, and "no peers" degrades to "sync
    // does nothing" rather than to a crash. The write path does NOT do this
    // — see `mutate`.
    return [];
  }
  if (!raw) return [];
  try {
    return coerce(JSON.parse(raw));
  } catch (quietError) {
    quiet('sync/peers', quietError);
    return [];
  }
}

/** The current list. Cheap to call repeatedly. */
export function listPeers(): Promise<Peer[]> {
  if (!cached) cached = read();
  return cached;
}

/**
 * Apply `change` to the list and persist the result, one at a time.
 *
 * Rejects if the write fails, and leaves the cache holding what is actually
 * on disk. Silently keeping an in-memory list that never persisted would
 * mean a device that looked paired until it was restarted.
 */
function mutate<T>(
  change: (peers: Peer[]) => { peers: Peer[]; result: T },
): Promise<T> {
  const run = async (): Promise<T> => {
    // Read strictly before writing: a list that could not be read is not
    // an empty one, and writing one device over it would unpair the rest.
    const strict = await durableEncryptedGet(PEERS_KEY, { strict: true, sensitive: true });
    let before: Peer[] = [];
    try {
      before = strict ? coerce(JSON.parse(strict)) : [];
    } catch (quietError) {
      quiet('sync/peers', quietError);
      before = [];
    }
    const { peers, result } = change(before);
    if (peers !== before) {
      await durableEncryptedSet(PEERS_KEY, JSON.stringify(peers), { sensitive: true });
      cached = Promise.resolve(peers);
    }
    return result;
  };
  const next = chain.then(run, run);
  // Keep the chain alive after a failed write without turning that failure
  // into an unhandled rejection.
  chain = next.catch(noted('sync/peers'));
  return next;
}

/**
 * Pair with the device whose code the user typed or scanned.
 *
 * The three refusals are distinct on purpose: a mistyped code is the user's
 * to fix, their own code is a misunderstanding worth naming rather than a
 * silent no-op, and a full list needs a device removed first.
 */
export async function addPeerByCode(
  code: string,
  options: { name?: string; now?: Date } = {},
): Promise<AddPeerResult> {
  const parsed = decode(code);
  if (!parsed.ok) return { ok: false, reason: 'bad-code' };

  const pk = toBase64(parsed.key);
  const me = await getDeviceIdentity();
  if (pk === toBase64(me.publicKey)) {
    return { ok: false, reason: 'this-device' };
  }
  // Typing a code is how a removal is taken back. Without this, re-pairing
  // a device the user had removed would be undone on the very next round by
  // this device's own standing announcement — a worse bug than the one the
  // announcement fixes.
  await clearRemoval(pk);

  return mutate(peers => {
    const existing = peers.find(p => p.pk === pk);
    if (existing) {
      // Re-entering a code is how someone confirms a pairing they already
      // made — from a device that has only ever heard the announcement, it
      // is also how `announced` becomes `code`.
      const upgraded: Peer = {
        ...existing,
        via: 'code',
        ...(options.name ? { name: options.name, renamedHere: true } : {}),
      };
      // Typing the code is the acceptance.
      delete upgraded.pending;
      return {
        peers: peers.map(p => (p.pk === pk ? upgraded : p)),
        result: { ok: true, peer: upgraded, already: true } as AddPeerResult,
      };
    }
    if (peers.length >= MAX_PEERS) {
      return { peers, result: { ok: false, reason: 'too-many' } };
    }
    const peer: Peer = {
      pk,
      fingerprint: fingerprintOf(parsed.key),
      ...(options.name ? { name: options.name, renamedHere: true } : {}),
      addedAt: (options.now ?? new Date()).toISOString(),
      via: 'code',
    };
    return {
      peers: [...peers, peer],
      result: { ok: true, peer, already: false },
    };
  });
}

/**
 * Record that a file from `publicKey` was opened.
 *
 * This is the other half of the two-way pairing: A learns B here, from the
 * header of the first file B writes. An unknown device is added as
 * `pending` — a row the user can accept or remove, not yet a recipient and
 * not yet a source; `envelope.ts` says why. It is also where an
 * already-known peer gets its `lastSeenAt` and its name.
 *
 * `dataAt` is the snapshot's own `createdAt` — pass it and the peer learns
 * how fresh its record is, which is a different fact from having read a
 * file of theirs. See the two fields on `Peer`.
 */
export async function notePeerSeen(input: {
  publicKey: Uint8Array;
  name?: string;
  now?: Date;
  /** ISO stamp from inside the peer's snapshot. Omit if there wasn't one. */
  dataAt?: string;
  /**
   * When the file that announced it was built — for a device that is not
   * trusted yet, whose snapshot is NOT merged and so must not move
   * `dataAt` (that would mark it merged). Compared with a removal only.
   */
  announcedAt?: string;
  /**
   * The file it sent was bound to it (`envelope.ts`, `bindingDigest`).
   * Kept on a PENDING row too, and through `acceptPeer`, so that a device
   * accepted after sending a bound file is held to binding from the first
   * file read after the accept. Only ever set, never cleared: one bound
   * file is proof the device's build binds.
   */
  binds?: boolean;
}): Promise<Peer | null> {
  if (input.publicKey.length !== KEY_BYTES) return null;
  const pk = toBase64(input.publicKey);
  const me = await getDeviceIdentity();
  if (pk === toBase64(me.publicKey)) return null;
  // A DEVICE THE USER REMOVED DOES NOT COME BACK BY WRITING A FILE.
  //
  // Nothing in the folder is ever deleted by a round, so a removed device's
  // file is still sitting there, still sealed to us, still opening cleanly
  // — and this function's whole job is to add whoever sent one. That is how
  // "remove" used to undo itself on the next pass. Pairing it again takes a
  // code, which is the one thing that clears the removal.
  //
  // Unless it writes a NEW file — one built after the removal. That is the
  // removed device asking to come back (its owner scanned this device's
  // code there), and until there was an accept step it had nowhere to go:
  // the removal stood for ninety days, this device kept ignoring it, and
  // re-pairing worked only by typing the code on the side that removed.
  // Now it comes back PENDING, as any announcement does, and only the
  // user's Accept here takes the removal back. Its old, frozen file is
  // still older than the removal and still ignored.
  const removal = await removalOf(pk);
  if (removal) {
    const stamp = input.announcedAt ?? input.dataAt;
    const theirs = stamp ? Date.parse(stamp) : NaN;
    if (!(Number.isFinite(theirs) && theirs > Date.parse(removal.at))) return null;
  }
  const nowMs = (input.now ?? new Date()).getTime();
  const at = new Date(nowMs).toISOString();

  /**
   * The freshest record we can honestly claim for this peer.
   *
   * Clamped to now, because the stamp is the SENDER's clock and a phone
   * running fast must not make its record look like it arrives from the
   * future. Never moved backwards, because a peer leaves two readable files
   * — its snapshot and, briefly, an invite — and reading the older of the
   * two second must not age a record that is actually current.
   */
  const freshest = (existing?: string): string | undefined => {
    const theirs = input.dataAt ? Date.parse(input.dataAt) : NaN;
    if (!Number.isFinite(theirs)) return existing;
    const capped = Math.min(theirs, nowMs);
    const mine = existing ? Date.parse(existing) : NaN;
    if (Number.isFinite(mine) && mine >= capped) return existing;
    return new Date(capped).toISOString();
  };

  return mutate(peers => {
    const existing = peers.find(p => p.pk === pk);
    if (existing) {
      const fresh = freshest(existing.dataAt);
      const updated: Peer = {
        ...existing,
        lastSeenAt: at,
        ...(fresh ? { dataAt: fresh } : {}),
        // A device's own name wins unless the user has renamed it here.
        //
        // This used to test `via === 'announced'`, which meant a device
        // added by typing its code never took the name it sent — so the
        // side that did the pairing showed "Unnamed device" while the other
        // side showed the real one. How a pairing was made says nothing
        // about whose word the name is.
        ...(input.name && !existing.renamedHere ? { name: input.name } : {}),
        ...(input.binds ? { binds: true } : {}),
      };
      return {
        peers: peers.map(p => (p.pk === pk ? updated : p)),
        result: updated,
      };
    }
    if (peers.length >= MAX_PEERS) return { peers, result: null };
    const peer: Peer = {
      pk,
      fingerprint: fingerprintOf(input.publicKey),
      ...(input.name ? { name: input.name } : {}),
      addedAt: at,
      lastSeenAt: at,
      ...(freshest(undefined) ? { dataAt: freshest(undefined) } : {}),
      via: 'announced',
      pending: true,
      ...(input.binds ? { binds: true } : {}),
    };
    return { peers: [...peers, peer], result: peer };
  });
}

/**
 * Trust a device that announced itself: from now on it is sealed to and
 * merged from. The user's decision, made on the Sync screen after
 * comparing the fingerprint shown there with the one on the other device.
 */
export async function acceptPeer(pk: string): Promise<boolean> {
  const accepted = await mutate(peers => {
    const existing = peers.find(p => p.pk === pk);
    if (!existing || !existing.pending) return { peers, result: false };
    const trusted: Peer = { ...existing };
    delete trusted.pending;
    return { peers: peers.map(p => (p.pk === pk ? trusted : p)), result: true };
  });
  // Accepting a device this one once removed takes the removal back, so
  // the eviction notices addressed to it stop.
  if (accepted) await clearRemoval(pk);
  return accepted;
}

/** Whether `pk` is a device this one trusts: paired, and not pending. */
export async function isTrustedPeer(pk: string): Promise<boolean> {
  return (await listPeers()).some(p => p.pk === pk && !p.pending);
}

/** Whether `pk` has ever sent a bound file: an unbound one is then not its own. */
export async function peerBinds(pk: string): Promise<boolean> {
  return (await listPeers()).some(p => p.pk === pk && p.binds === true);
}

/**
 * A device whose files have been read and none of them bound to it: an
 * older build. Its files are still read (`folderSync.ts`), but another
 * accepted device could write one in its name, and the Sync screen says
 * so beside it (security review follow-up, Dec 2026). Only once a file of
 * its has been read (`dataAt`): a device accepted a moment ago has sent
 * nothing yet, and is not called old for it.
 */
export function peerIsLegacy(peer: Peer): boolean {
  return !peer.pending && peer.binds !== true && Boolean(peer.dataAt);
}

/** Remember that `pk` binds its files. Written once; a no-op after that. */
export function notePeerBinds(pk: string): Promise<boolean> {
  return mutate(peers => {
    const existing = peers.find(p => p.pk === pk);
    if (!existing || existing.pending || existing.binds) return { peers, result: false };
    return { peers: peers.map(p => (p.pk === pk ? { ...p, binds: true } : p)), result: true };
  });
}

/** Rename a peer locally. Never sent anywhere; this device's label for it. */
export function renamePeer(pk: string, name: string): Promise<boolean> {
  const trimmed = name.trim().slice(0, 64);
  return mutate(peers => {
    if (!peers.some(p => p.pk === pk)) return { peers, result: false };
    return {
      peers: peers.map(p => {
        if (p.pk !== pk) return p;
        const rest: Peer = { ...p };
        // Deleted rather than set to undefined: this gets JSON.stringify'd,
        // and `"name": undefined` and no name at all are the same on disk
        // but not the same when compared in a test or a render.
        delete rest.name;
        delete rest.renamedHere;
        // Clearing the name hands the peer back its own: with nothing set
        // here, the next file it sends supplies one again.
        return trimmed ? { ...rest, name: trimmed, renamedHere: true } : rest;
      }),
      result: true,
    };
  });
}

/**
 * Stop syncing with a device.
 *
 * Announced, not merely local. This device stops sealing to it and stops
 * opening what it sends; the removal is written down (`removedPeers.ts`),
 * carried in this device's next sealed file, and honoured by every other
 * device that reads it — which is what makes "remove this tablet" mean the
 * same thing on the phone as it does here.
 */
export async function forgetPeer(pk: string): Promise<boolean> {
  const removed = await mutate(peers => {
    if (!peers.some(p => p.pk === pk)) return { peers, result: false };
    return { peers: peers.filter(p => p.pk !== pk), result: true };
  });
  // RECORDED, so it survives the next round and reaches the others.
  //
  // Forgetting used to be purely local, and it did not survive contact with
  // the folder: the removed device's file was still there, still sealed to
  // us, so the next round opened it and `notePeerSeen` added it straight
  // back. A button that undid itself within two minutes, and that did
  // nothing at all on any other device. See `removedPeers.ts`.
  if (removed) await noteRemoval(pk);
  return removed;
}

/** Every accepted peer, as keys ready to hand to `seal`. A pending one is not sealed to. */
export async function recipientKeys(): Promise<Uint8Array[]> {
  const peers = await listPeers();
  return peers.filter(p => !p.pending).map(p => fromBase64(p.pk));
}

/** Whether this device has anywhere to sync to. */
export async function hasPeers(): Promise<boolean> {
  return (await listPeers()).some(p => !p.pending);
}

/** For tests, and for "unpair everything". */
export function forgetCachedPeers(): void {
  cached = null;
  chain = Promise.resolve();
}

/**
 * What this device is waiting for from the folder, if anything — the
 * reason for the Sync screen to keep checking it rather than leave the
 * user pressing Sync now until the other device's file has travelled.
 *
 *   'answer'       — a device paired here has never had a file of its
 *                    read: it has not written yet, or its file has not
 *                    arrived. The case after typing or scanning a code.
 *   'announcement' — no device at all: this one's code may have been
 *                    carried to another, whose first file is on its way.
 *
 * A pending device is not waited for: it waits for the user.
 */
export function awaiting(peers: Peer[]): 'answer' | 'announcement' | null {
  const accepted = peers.filter(p => !p.pending);
  if (accepted.some(p => !p.lastSeenAt)) return 'answer';
  if (peers.length === 0) return 'announcement';
  return null;
}
