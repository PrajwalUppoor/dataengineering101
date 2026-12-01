/**
 * The committed text corpus must be exactly what the PDFs contain, otherwise the
 * grounding tests would be checking against the wrong ground truth.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
// @ts-expect-error plain JS module shared with the CLI script
import { extractPdfText } from '../scripts/build-corpus.mjs'
import { CORPUS_DIR, PDF_DIR } from './corpus'

const pdfs = readdirSync(PDF_DIR).filter((f) => f.endsWith('.pdf')).sort()

describe('knowledge base', () => {
  it('contains the 25 course PDFs', () => {
    expect(pdfs).toHaveLength(25)
    pdfs.forEach((f, i) => expect(f.startsWith(String(i + 1).padStart(2, '0') + '_')).toBe(true))
  })

  it.each(pdfs)('corpus matches %s', async (f) => {
    const fresh: string = await extractPdfText(path.join(PDF_DIR, f))
    const stored = readFileSync(path.join(CORPUS_DIR, `${f.slice(0, 2)}.txt`), 'utf8')
    expect(fresh.length).toBeGreaterThan(500)
    expect(stored).toBe(fresh)
  })
})
