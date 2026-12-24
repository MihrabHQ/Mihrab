/**
 * Which of the page's requests are made readable to it (security review,
 * Dec 2026).
 *
 * main.js answers CORS for the app's own page, because the APIs the app
 * reads were never meant for a browser and send no CORS headers. It did so
 * for every http and https address, and that reached further than the
 * phones' plain requests do in one way that matters: a page is on the
 * user's own network, and a script in it could have read what a router, a
 * printer or a service on this computer answers. Everything the app reads
 * is a public https host, so that is all that is opened up:
 *
 *   - https only (the page's Content-Security-Policy allows nothing else);
 *   - never this computer, a private, link-local or carrier-grade address,
 *     or a name that only resolves on a local network.
 *
 * A request outside this still goes out as the browser would send it; it
 * is only not made readable, which is the browser's own rule.
 */
const net = require('net');

/** An IPv4 address that is not a public host's. */
function privateV4(host) {
  const p = host.split('.').map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

/** An IPv6 address that is not a public host's. */
function privateV6(host) {
  const h = host.toLowerCase();
  if (h === '::' || h === '::1') return true;
  // An IPv4 address written as IPv6 is judged as the IPv4 address it is.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(h);
  if (mapped) return privateV4(mapped[1]);
  if (/^::ffff:/.test(h)) return true;
  // fc00::/7 (unique local), fe80::/10 (link-local), ff00::/8 (multicast).
  return /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || /^ff/.test(h);
}

/** Whether a response from this address may be made readable to the app's page. */
function readableByPage(address) {
  let url;
  try {
    url = new URL(address);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!host) return false;
  if (net.isIPv4(host)) return !privateV4(host);
  if (net.isIPv6(host)) return !privateV6(host);
  // A name with no dot, or one of the names kept for local networks.
  if (!host.includes('.')) return false;
  if (/(^|\.)(localhost|local|lan|home|internal|intranet|corp|home\.arpa|test|invalid|example)$/.test(host)) return false;
  // (Short and hexadecimal spellings of an address, 127.1 or 0x7f.0.0.1,
  // are already the address by now: the URL parser rewrites them.)
  return true;
}

module.exports = { readableByPage };
