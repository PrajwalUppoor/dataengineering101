/**
 * Every caption a simulator shows via <DocNote> is declared in a NOTES_* table as
 * [source document, verbatim text]. Each one must be found in that PDF.
 */
import { describe, expect, it } from 'vitest'
import { NOTES_FOUNDATIONS } from '../src/components/viz/Foundations'
import { NOTES_DATAFRAMES } from '../src/components/viz/DataFrames'
import { NOTES_TUNING } from '../src/components/viz/Tuning'
import { NOTES_PRODUCTION } from '../src/components/viz/Production'
import { normalize } from '../src/lib/normalize'
import { isGrounded } from './corpus'

const tables = { NOTES_FOUNDATIONS, NOTES_DATAFRAMES, NOTES_TUNING, NOTES_PRODUCTION }

for (const [name, notes] of Object.entries(tables)) {
  describe(name, () => {
    it.each(Object.entries(notes))('%s', (_k, [doc, text]) => {
      expect(normalize(text).length).toBeGreaterThanOrEqual(8)
      expect(isGrounded(text, doc), `not found in doc ${doc}: "${text}"`).toBe(true)
    })
  })
}
