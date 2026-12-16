/**
 * A card's words, written into its picture (Dec 2026).
 *
 * A shared card is a picture of text, and to a screen reader a picture
 * says nothing. The share sheet has no field for a description — the text
 * goes beside the picture as its message, where the receiving app takes
 * one — so the description is also put where a picture can carry its own:
 * its XMP metadata, as `dc:description` and as IPTC's
 * `AltTextAccessibility`, the field made for exactly this. An app that
 * reads it has the ayah and its translation to speak; one that does not
 * loses nothing, and one that strips metadata strips it.
 *
 * WITHOUT DECODING THE PICTURE. A PNG begins with its 8-byte signature and
 * a 25-byte IHDR chunk: 33 bytes, which is 44 characters of base64 exactly.
 * The new chunk is padded to a multiple of three bytes, so its base64 can
 * be spliced in after those 44 characters and every byte after it keeps
 * its place. The megabytes of pixels are never turned into bytes and back.
 */

const utf8 = (s: string): number[] => {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
};

let table: number[] | null = null;
/** PNG's CRC-32 (ISO 3309), over a chunk's type and data. */
export function crc32(bytes: readonly number[]): number {
  if (!table) {
    table = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table.push(c >>> 0);
    }
  }
  let crc = 0xffffffff;
  for (const b of bytes) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64(bytes: readonly number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
  }
  return out;
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The iTXt chunk holding the XMP packet, as bytes: a multiple of three of them. */
export function altTextChunk(text: string): number[] {
  const said = xml(text.trim());
  const alt = (tag: string) => `<${tag}><rdf:Alt><rdf:li xml:lang="x-default">${said}</rdf:li></rdf:Alt></${tag}>`;
  let packet =
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:Iptc4xmpCore="http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/">' +
    alt('dc:description') +
    alt('Iptc4xmpCore:AltTextAccessibility') +
    '</rdf:Description></rdf:RDF></x:xmpmeta>';
  // keyword, 0, compression flag, compression method, language tag, 0, translated keyword, 0, then the text.
  const head = [...utf8('XML:com.adobe.xmp'), 0, 0, 0, 0, 0];
  // Length (4) + type (4) + data + CRC (4) must be a multiple of three: XMP may end in white space.
  while ((12 + head.length + utf8(packet).length) % 3 !== 0) packet += ' ';
  const data = [...head, ...utf8(packet)];
  const type = utf8('iTXt');
  const n = data.length;
  const crc = crc32([...type, ...data]);
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...type, ...data, (crc >>> 24) & 255, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255];
}

/** The signature and the start of IHDR — its length, 13, and its name — as every PNG's base64 begins. */
const PNG_HEAD = 'iVBORw0KGgoAAAANSUhEUg';
/** 8 bytes of signature and 25 of IHDR. */
const AFTER_IHDR = 44;

/** The picture with the description in it; null where it is not a PNG as expected, or there is nothing to say. */
export function withAltText(pngBase64: string, text: string): string | null {
  if (!text.trim() || !pngBase64.startsWith(PNG_HEAD) || pngBase64.length <= AFTER_IHDR) return null;
  return pngBase64.slice(0, AFTER_IHDR) + base64(altTextChunk(text)) + pngBase64.slice(AFTER_IHDR);
}
