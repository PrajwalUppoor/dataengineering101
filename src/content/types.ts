/**
 * Content model.
 *
 * GROUND-TRUTH RULE: every field documented as "verbatim" must be text that appears in
 * the module's source PDF (compared after normalisation: case, whitespace, punctuation
 * and symbols are ignored). tests/grounding.test.ts enforces this against the PDFs.
 * Headings, table column headers, questions and quiz distractors are navigational copy, not facts.
 */
export type VizId =
  | 'scaling'
  | 'hdfs'
  | 'mapreduce'
  | 'spark-run'
  | 'docker'
  | 'lambda'
  | 'lazy-dag'
  | 'partitions'
  | 'narrow-wide'
  | 'repartition'
  | 'window'
  | 'udf'
  | 'tables'
  | 'writer'
  | 'cache'
  | 'joins'
  | 'aggregate'
  | 'catalyst'
  | 'aqe'
  | 'executors'
  | 'submit'
  | 'schema'
  | 'parquet'
  | 'delta'
  | 'yarn'
  | 'memory'
  | 'disk-vs-memory'
  | 'hadoop-stack'
  | 'namenode'
  | 'cloud-storage'
  | 'lakehouse'
  | 'cluster-managers'
  | 'lineage'
  | 'lazy-take'
  | 'rdd-demo'
  | 'api-levels'
  | 'groupby-internals'
  | 'read-modes'
  | 'df-playground'
  | 'set-ops'
  | 'join-types'
  | 'jvm'
  | 'gc'
  | 'serde'
  | 'write-modes'
  | 'bucketing'
  | 'small-files'
  | 'why-cache'
  | 'hashing'
  | 'sort-merge'
  | 'codegen'
  | 'aqe-switch'
  | 'fat-thin'
  | 'dyn-alloc'
  | 'shuffle-service'
  | 'config-priority'
  | 'explode'
  | 'encoding'
  | 'row-groups'
  | 'acid'
  | 'time-travel'
  | 'yarn-schedulers'
  | 'yarn-modes'
  | 'offheap'
  | 'spill'
  | 'driver-oom'

/**
 * Practice exercises attached to a section.
 * sort: items (verbatim) go into buckets (labels are copy).
 * order: steps (verbatim) listed in the correct order.
 * match: each left label (copy) pairs with a right text (verbatim).
 */
export type Exercise =
  | { kind: 'sort'; prompt: string; buckets: string[]; items: { text: string; bucket: number }[] }
  | { kind: 'order'; prompt: string; steps: string[] }
  | { kind: 'match'; prompt: string; pairs: { left: string; right: string }[] }

export interface Table {
  /** verbatim cells */
  head: string[]
  rows: string[][]
}

export interface Section {
  heading: string
  /** verbatim sentences from the PDF */
  points: string[]
  /** verbatim code from the PDF */
  code?: string
  table?: Table
  /** verbatim one-liner shown as a highlighted takeaway */
  callout?: string
  viz?: VizId
  exercise?: Exercise
}

export interface Flashcard {
  /** prompt written for recall (not a fact) */
  front: string
  /** verbatim answer */
  back: string
}

export interface QuizQuestion {
  q: string
  options: string[]
  /** index into options; options[answer] must be verbatim */
  answer: number
  /** verbatim evidence sentence shown after answering */
  evidence: string
}

export interface Reel {
  /** short hook title (copy) */
  hook: string
  /** verbatim lines revealed one by one */
  lines: string[]
}

export interface Module {
  num: number
  slug: string
  title: string
  /** source PDF file name in knowledge/pdfs */
  file: string
  /** verbatim one-line summary */
  summary: string
  minutes: number
  sections: Section[]
  flashcards: Flashcard[]
  quiz: QuizQuestion[]
  reels: Reel[]
}

export interface Track {
  id: string
  title: string
  blurb: string
  modules: number[]
  color: string
}
