/** Normalise text so PDF layout noise (line breaks, symbols, bullets, arrows) is ignored. */
export function normalize(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}
