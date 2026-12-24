/** Reads a number the way people type it, with Arabic or English digits. Null if it is not one. */
export function readNumber(text: string): number | null {
  const plain = text
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0))
    .replace(/[٫,،]/g, '.')
    .replace(/[−–]/g, '-')
    .replace(/[\s\p{Cf}]/gu, '');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : null;
}

/** One step up or down, without the crumbs of adding decimals. */
export function stepped(value: number, by: number, [min, max]: readonly [number, number]): number {
  return Math.min(max, Math.max(min, Math.round((value + by) * 1000) / 1000));
}
