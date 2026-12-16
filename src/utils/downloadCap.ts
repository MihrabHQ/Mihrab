/**
 * Has a transfer brought, or said it will bring, more than it may?
 *
 * A signature or a pinned SHA-256 says whether what came is the file; it
 * says so only once the file has been received, and receiving is what a
 * wrong or hostile server can make expensive (security review follow-up,
 * Dec 2026). Where the size is known beforehand — a pinned file, a Library
 * book, our own manifest — the streaming transfer is asked this as the
 * bytes land and cancelled on a yes, so the most that is ever written is
 * the limit plus what arrived between two progress reports.
 *
 * `already`: bytes held from an earlier try that this transfer goes on
 * from. `received` and `total` are as react-native-blob-util reports them,
 * numbers or strings; a total it does not know (0, -1) decides nothing.
 */
export function overCap(received: unknown, total: unknown, max: number, already = 0): boolean {
  const got = Number(received);
  const all = Number(total);
  return (Number.isFinite(got) && already + got > max) || (Number.isFinite(all) && all > 0 && already + all > max);
}
