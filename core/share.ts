import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { fromBase64, toBase64 } from './base64.ts';
import { DesignError, keepUsedFonts, parseDesign, type Design } from './design.ts';

/**
 * Text that most designs contain. Priming the compressor with it halves the link.
 * Never change it for the `d=` prefix: every link already sent would stop opening.
 */
const DICTIONARY = strToU8(
  '{"app":"name-maker","version":1,"name":"","mode":"fused","items":[{"id":"t1","text":"","fontId":"cairo",' +
    '"fallbackFontId":null,"size":40,"color":"#1F4E5F","x":0,"y":0,"rotation":0,"height":4,"letterSpacing":0,' +
    '"lineSpacing":1,"align":"center","direction":"auto","thicken":0,"fillGaps":false}],"hold":"backing",' +
    '"backing":{"margin":3,"thickness":2.4,"color":"#F4EFE6"},"bridge":{"width":2,"heightRatio":0.5}}',
);

/** Far more than the longest texts need. Stops a crafted link from filling the memory. */
const MAX_LINK = 100_000;
const MAX_JSON = 1_000_000;

/** Four bytes that change if any other byte does. */
function checksum(bytes: Uint8Array): Uint8Array {
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193);
  return new Uint8Array([h >>> 24, h >>> 16, h >>> 8, h]);
}

const toBase64Url = (bytes: Uint8Array): string => toBase64(bytes).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const fromBase64Url = (text: string): Uint8Array => fromBase64(text.replaceAll('-', '+').replaceAll('_', '/'));

/** Why a design cannot be shared as a link, or null if it can. */
export function linkProblem(design: Design): 'own-font' | null {
  return keepUsedFonts(design).fonts.length > 0 ? 'own-font' : null;
}

/** The part of a link after "#". Links with this prefix must always open. */
export function encodeLink(design: Design): string {
  const packed = deflateSync(strToU8(JSON.stringify({ ...design, fonts: [] })), { level: 9, dictionary: DICTIONARY });
  const out = new Uint8Array(4 + packed.length);
  out.set(checksum(packed));
  out.set(packed, 4);
  return `d=${toBase64Url(out)}`;
}

export function hasDesignLink(hash: string): boolean {
  return /^#?d=/.test(hash);
}

export function decodeLink(hash: string): Design {
  let json: string;
  try {
    if (hash.length > MAX_LINK) throw new Error('too long');
    const bytes = fromBase64Url(hash.replace(/^#?d=/, ''));
    const packed = bytes.subarray(4);
    if (packed.length === 0 || checksum(packed).some((b, i) => b !== bytes[i])) throw new Error('checksum');
    json = strFromU8(inflateSync(packed, { dictionary: DICTIONARY, out: new Uint8Array(MAX_JSON) }));
  } catch {
    throw new DesignError('damaged');
  }
  return parseDesign(json);
}
