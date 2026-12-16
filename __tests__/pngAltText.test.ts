/**
 * A card's words inside its picture (`src/daily/card/pngAltText.ts`).
 */
import zlib from 'zlib';
import { altTextChunk, crc32, withAltText } from '../src/daily/card/pngAltText';

/** PNG's CRC, bit by bit: not the module's own table, so the two check each other. */
function crcOf(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const b of bytes) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** A real, tiny PNG: 2×1 pixels. */
function png(): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crcOf(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const idat = zlib.deflateSync(Buffer.from([0, 255, 255, 255, 255, 0, 0, 0, 128]));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

/** A PNG's chunks, each checked against its CRC. */
function chunks(file: Buffer): { type: string; data: Buffer }[] {
  const out = [];
  for (let at = 8; at < file.length; ) {
    const len = file.readUInt32BE(at);
    const type = file.subarray(at + 4, at + 8).toString('latin1');
    const data = file.subarray(at + 8, at + 8 + len);
    expect(file.readUInt32BE(at + 8 + len)).toBe(crcOf(file.subarray(at + 4, at + 8 + len)));
    out.push({ type, data });
    at += 12 + len;
  }
  return out;
}

const TEXT = 'وَإِنَّ ٱللَّهَ لَمَعَ ٱلْمُحْسِنِينَ\n\nAnd indeed, Allah is with the doers of good. <29:69> & more 🌙';

describe('the description in a card\'s picture', () => {
  it('is a chunk of its own after IHDR, and every other byte of the picture is where it was', () => {
    const before = png();
    const after = Buffer.from(withAltText(before.toString('base64'), TEXT)!, 'base64');
    const was = chunks(before);
    const is = chunks(after);
    expect(is.map(c => c.type)).toEqual(['IHDR', 'iTXt', 'IDAT', 'IEND']);
    expect(is.filter(c => c.type !== 'iTXt')).toEqual(was);
    // Still a picture a decoder takes.
    expect(zlib.inflateSync(is[2].data)).toEqual(zlib.inflateSync(was[1].data));
  });

  it('says the card\'s words, as XMP, in the two places a reader looks', () => {
    const after = Buffer.from(withAltText(png().toString('base64'), TEXT)!, 'base64');
    const itxt = chunks(after).find(c => c.type === 'iTXt')!.data;
    const zero = itxt.indexOf(0);
    expect(itxt.subarray(0, zero).toString('latin1')).toBe('XML:com.adobe.xmp');
    const packet = itxt.subarray(zero + 5).toString('utf8');
    expect(packet).toContain('<dc:description>');
    expect(packet).toContain('<Iptc4xmpCore:AltTextAccessibility>');
    // The text whole, Arabic and all, with what XML reserves escaped.
    expect(packet).toContain('وَإِنَّ ٱللَّهَ لَمَعَ ٱلْمُحْسِنِينَ');
    expect(packet).toContain('&lt;29:69&gt; &amp; more 🌙');
    expect(packet).not.toMatch(/<29:69>/);
  });

  it('is always a multiple of three bytes, so the splice moves nothing', () => {
    for (const t of ['a', 'ab', 'abc', 'abcd', TEXT]) expect(altTextChunk(t).length % 3).toBe(0);
  });

  it('computes the CRC a PNG reader will check', () => {
    expect(crc32([...Buffer.from('IEND', 'latin1')])).toBe(0xae426082);
  });

  it('leaves alone what is not a PNG, and a card with nothing to say', () => {
    expect(withAltText('/9j/4AAQSkZJRgABAQAAAQABAAD', TEXT)).toBeNull();
    expect(withAltText(png().toString('base64'), '   ')).toBeNull();
  });
});
