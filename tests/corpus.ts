import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { normalize } from '../src/lib/normalize'

export const ROOT = path.resolve(__dirname, '..')
export const CORPUS_DIR = path.join(ROOT, 'knowledge', 'corpus')
export const PDF_DIR = path.join(ROOT, 'knowledge', 'pdfs')

const cache = new Map<number, string[]>()

/** Normalised text variants of a source document (raw, and with page footers removed). */
export function docVariants(num: number): string[] {
  if (cache.has(num)) return cache.get(num)!
  const nn = String(num).padStart(2, '0')
  const file = readdirSync(PDF_DIR).find((f) => f.startsWith(nn + '_'))
  if (!file) throw new Error(`No PDF for doc ${nn}`)
  const raw = normalize(readFileSync(path.join(CORPUS_DIR, `${nn}.txt`), 'utf8'))
  // Every page ends with a footer "<NN Title> <page>"; strip it so sentences spanning pages still match.
  const footer = normalize(file.replace(/\.pdf$/i, ''))
  const noFooter = raw.replace(new RegExp(footer + '[0-9]{1,2}', 'g'), '')
  const variants = [raw, noFooter]
  cache.set(num, variants)
  return variants
}

export function isGrounded(text: string, num: number): boolean {
  const n = normalize(text)
  if (!n) return false
  return docVariants(num).some((v) => v.includes(n))
}
