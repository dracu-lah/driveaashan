/** Looks inside binary and packed data: photo GPS tags, PNG text, gzip and brotli. */
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';

const LIMIT = { maxOutputLength: 64 * 1024 * 1024 };
const TIFF_STARTS = [Buffer.from('II*\0', 'latin1'), Buffer.from('MM\0*', 'latin1')];
const GPS_POINTER = 0x8825;

/** Tags of one TIFF directory, or an empty list if the offset is not valid. */
function directory(tiff: Buffer, offset: number, little: boolean): { tag: number; value: number }[] {
  const u16 = (at: number) => (little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const u32 = (at: number) => (little ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at));
  if (offset < 8 || offset + 2 > tiff.length) return [];
  const count = u16(offset);
  if (offset + 2 + count * 12 > tiff.length) return [];
  return Array.from({ length: count }, (_, i) => {
    const at = offset + 2 + i * 12;
    return { tag: u16(at), value: u32(at + 8) };
  });
}

/**
 * True if any TIFF block in the data has a GPS directory with more than a
 * version number. EXIF in JPEG, PNG, WebP, HEIC and glTF images is such a block.
 */
export function hasExifGps(data: Buffer): boolean {
  return TIFF_STARTS.some((start) => {
    for (let at = data.indexOf(start); at >= 0; at = data.indexOf(start, at + 1)) {
      const tiff = data.subarray(at);
      if (tiff.length < 8) continue;
      const little = tiff[0] === 0x49;
      const first = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
      const pointer = directory(tiff, first, little).find((e) => e.tag === GPS_POINTER);
      if (pointer && directory(tiff, pointer.value, little).some((e) => e.tag !== 0)) return true;
    }
    return false;
  });
}

/** Compressed text chunks of a PNG, unpacked. Throws if one cannot be read. */
function pngTexts(data: Buffer): Buffer[] {
  const parts: Buffer[] = [];
  for (let at = 8; at + 12 <= data.length; ) {
    const length = data.readUInt32BE(at);
    const type = data.toString('latin1', at + 4, at + 8);
    const body = data.subarray(at + 8, at + 8 + length);
    let packed: Buffer | null = null;
    const nameEnd = body.indexOf(0);
    if (type === 'zTXt') packed = body.subarray(nameEnd + 2);
    if (type === 'iTXt' && body[nameEnd + 1] === 1) {
      const language = body.indexOf(0, nameEnd + 3);
      packed = body.subarray(body.indexOf(0, language + 1) + 1);
    }
    if (packed) {
      const text = inflateSync(packed, LIMIT);
      parts.push(text);
      // ImageMagick stores EXIF as hex text in a "Raw profile type" chunk.
      if (body.toString('latin1', 0, nameEnd).startsWith('Raw profile type')) {
        const hex = text.toString('latin1').trim().split('\n').slice(2).join('');
        parts.push(Buffer.from(hex, 'hex'));
      }
    }
    at += 12 + length;
  }
  return parts;
}

const DATA_URI = /data:[\w/+.-]*(?:;[\w-]+=[\w-]+)*;base64,([A-Za-z0-9+/=]+)/g;

/**
 * Data hidden inside a file: packed content and inlined base64 assets.
 * Throws for content that should be readable and is not.
 */
export function inner(name: string, data: Buffer): Buffer[] {
  if (/\.(zip|7z|rar|tar|tgz|xz|zst|bz2)$/i.test(name) || data.toString('latin1', 0, 4) === 'PK\x03\x04') {
    throw new Error('archive cannot be inspected');
  }
  if (data[0] === 0x1f && data[1] === 0x8b) return [gunzipSync(data, LIMIT)];
  if (/\.br$/i.test(name)) return [brotliDecompressSync(data, LIMIT)];
  if (data.toString('latin1', 1, 4) === 'PNG') return pngTexts(data);
  return Array.from(data.toString('latin1').matchAll(DATA_URI), (m) => Buffer.from(m[1], 'base64'));
}
