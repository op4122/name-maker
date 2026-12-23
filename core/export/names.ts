/** A file name that every system accepts. Arabic is kept. */
export function fileName(name: string, extension: string): string {
  const safe = name
    .replace(/[\p{Cc}\p{Cf}\\/:*?"<>|]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(0, 80);
  return `${safe || 'name-maker'}.${extension}`;
}
