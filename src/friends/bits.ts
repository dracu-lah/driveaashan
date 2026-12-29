/**
 * Bits, base64url and a check sum for friends' links. Everything
 * that reads takes a stranger's bytes: nothing here throws or reads past the end.
 */

/** Longest run of ones a Rice code may start with. */
const MAX_QUOTIENT = 127;

export class BitWriter {
  private bytes: number[] = [];
  private length = 0;

  write(value: number, width: number): void {
    for (let i = width - 1; i >= 0; i--) {
      if (this.length % 8 === 0) this.bytes.push(0);
      this.bytes[this.bytes.length - 1] |= (Math.floor(value / 2 ** i) % 2) << (7 - (this.length++ % 8));
    }
  }

  rice(value: number, k: number): void {
    for (let q = value >>> k; q > 0; q--) this.write(1, 1);
    this.write(0, 1);
    this.write(value & ((1 << k) - 1), k);
  }

  /** The bytes, the last one filled with zeros. */
  done(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

export class BitReader {
  private at = 0;
  private bytes: Uint8Array;
  /** Set once something was asked for that is not there. All later reads give 0. */
  failed = false;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  get left(): number {
    return this.bytes.length * 8 - this.at;
  }

  read(width: number): number {
    if (this.failed || width > this.left) {
      this.failed = true;
      return 0;
    }
    let value = 0;
    for (let i = 0; i < width; i++, this.at++) value = value * 2 + ((this.bytes[this.at >> 3] >> (7 - (this.at % 8))) & 1);
    return value;
  }

  rice(k: number): number {
    let q = 0;
    while (this.read(1) === 1) {
      if (++q > MAX_QUOTIENT) this.failed = true;
    }
    return q * 2 ** k + this.read(k);
  }
}

/** Signed to unsigned: 0, -1, 1, -2 become 0, 1, 2, 3. */
export const zigzag = (v: number): number => (v < 0 ? -2 * v - 1 : 2 * v);
export const unzigzag = (v: number): number => (v % 2 ? -(v + 1) / 2 : v / 2);

/** CRC-16/CCITT-FALSE. */
export function crc16(bytes: ArrayLike<number>): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let b = 0; b < 8; b++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function toBase64url(bytes: Uint8Array): string {
  let text = '';
  let held = 0;
  let bits = 0;
  for (const byte of bytes) {
    held = ((held << 8) | byte) & 0x3fff;
    bits += 8;
    while (bits >= 6) text += ALPHABET[(held >> (bits -= 6)) & 63];
  }
  if (bits) text += ALPHABET[(held << (6 - bits)) & 63];
  return text;
}

/** Null for any text `toBase64url` would not have written. */
export function fromBase64url(text: string): Uint8Array | null {
  if (text.length % 4 === 1) return null;
  const bytes = new Uint8Array(Math.floor((text.length * 3) / 4));
  let held = 0;
  let bits = 0;
  let n = 0;
  for (const char of text) {
    const value = ALPHABET.indexOf(char);
    if (value < 0) return null;
    held = ((held << 6) | value) & 0x3fff;
    bits += 6;
    if (bits >= 8) bytes[n++] = (held >> (bits -= 8)) & 255;
  }
  return held & ((1 << bits) - 1) ? null : bytes;
}
