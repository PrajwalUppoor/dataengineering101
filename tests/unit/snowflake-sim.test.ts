/** Snowflake simulators: the stream model mirrors the note's own asserts; pruning follows min/max metadata. */
import { describe, expect, it } from 'vitest'
import { SEARCH_COLUMNS, STREAM_START, microPartitions, previewBody, prunePartitions, retentionWindow, searchServiceSql, streamStep, validatePreview } from '../../src/components/viz/ResearchModelling'

describe('stream model (SFCB ch4, as in the note\'s Python block)', () => {
  it('two inserts are consumed once; the next read is empty; an update is DELETE + INSERT', () => {
    let s = streamStep(streamStep(STREAM_START, 'insert', false), 'insert', false)
    s = streamStep(s, 'consume', false)
    expect(s.consumed.map((r) => r.action)).toEqual(['INSERT', 'INSERT'])
    s = streamStep(s, 'consume', false)
    expect(s.consumed).toEqual([])
    s = streamStep(streamStep(s, 'update', false), 'consume', false)
    expect(s.consumed.map((r) => r.action)).toEqual(['DELETE', 'INSERT'])
    expect(s.consumed.map((r) => r.row)).toEqual(['1, Jane Doe', '1, John Smith'])
  })
  it('APPEND_ONLY ignores updates, and updating an empty table does nothing', () => {
    let s = streamStep(streamStep(STREAM_START, 'insert', true), 'consume', true)
    s = streamStep(streamStep(s, 'update', true), 'consume', true)
    expect(s.consumed).toEqual([])
    expect(s.table[1]).toBe('John Smith')
    expect(streamStep(STREAM_START, 'update', false)).toBe(STREAM_START)
  })
})

describe('pruning', () => {
  it('arrival-order partitions all overlap the filter: partitions scanned = total', () => {
    for (const d of [8, 10, 20, 25]) expect(prunePartitions(false, d).scanned).toHaveLength(8)
  })
  it('clustered partitions let min/max skip all but one', () => {
    expect(prunePartitions(true, 10).scanned).toEqual([2])
    expect(microPartitions(true).flat()).toEqual(Array.from({ length: 32 }, (_, i) => i + 1))
    expect(microPartitions(false).flat().sort((a, b) => a - b)).toEqual(Array.from({ length: 32 }, (_, i) => i + 1))
  })
})

describe('retention', () => {
  it('permanent tables: up to 90 days of Time Travel, then 7 days of Fail-safe, even at 0', () => {
    expect(retentionWindow('permanent', 1)).toEqual({ timeTravel: 1, failSafe: 7 })
    expect(retentionWindow('permanent', 0)).toEqual({ timeTravel: 0, failSafe: 7 })
    expect(retentionWindow('permanent', 500).timeTravel).toBe(90)
    expect(retentionWindow('transient', 1)).toEqual({ timeTravel: null, failSafe: 0 })
  })
})

describe('Cortex Search request checks (the note\'s SEARCH_PREVIEW bodies)', () => {
  const plain = '{ "query": "internet issues", "columns": [ "TRANSCRIPT_TEXT", "REGION", "AGENT_ID" ], "limit": 3 }'
  const filtered = '{ "query": "service problem", "columns": [ "TRANSCRIPT_TEXT", "REGION", "AGENT_ID" ], "filter": { "@eq": { "REGION": "North America" } }, "limit": 3 }'
  it('accepts both bodies printed in the Cookbook', () => {
    expect(validatePreview(plain, SEARCH_COLUMNS)).toBeNull()
    expect(validatePreview(filtered, SEARCH_COLUMNS)).toBeNull()
    expect(JSON.parse(previewBody('service problem', 'REGION', 'North America', 3))).toEqual(JSON.parse(filtered))
  })
  it('rejects bad JSON, unknown keys, non-integer limits and undeclared filter columns', () => {
    expect(validatePreview('{', SEARCH_COLUMNS)).toBe('not valid JSON')
    expect(validatePreview('{"query":"x","k":1,"limit":3}', SEARCH_COLUMNS)).toMatch(/unknown key/)
    expect(validatePreview('{"query":"x","limit":"3"}', SEARCH_COLUMNS)).toMatch(/integer/)
    expect(validatePreview(previewBody('x', 'TRANSCRIPT_TEXT', 'y', 3), SEARCH_COLUMNS)).toMatch(/ATTRIBUTES/)
    expect(validatePreview(filtered, ['AGENT_ID'])).toMatch(/REGION/)
  })
  it('writes the service definition from the chosen clauses', () => {
    expect(searchServiceSql(['REGION', 'AGENT_ID'], '1 day')).toContain("ATTRIBUTES region, agent_id\n  WAREHOUSE = cortex_search_wh TARGET_LAG = '1 day'")
    expect(searchServiceSql([], '1 hour')).not.toContain('ATTRIBUTES')
  })
})
