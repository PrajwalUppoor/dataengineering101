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
  | 'sql-order'
  | 'sql-nulls'
  | 'sql-sparse'
  | 'kafka-partitions'
  | 'kafka-groups'
  | 'kafka-offsets'
  | 'sd-bucket'
  | 'sd-fencing'
  | 'sd-rerun'
  | 'mem-workers'
  | 'mem-category'
  | 'mem-gc'
  | 'opt-backpressure'
  | 'opt-broadcast'
  | 'opt-complexity'
  | 'sfl-credits'
  | 'sfl-copy'
  | 'pd-tz'
  | 'pd-asof'
  | 'pd-agg'
  | 'b3-sqs'
  | 'b3-multipart'
  | 'b3-paginate'
  | 'py-backoff'
  | 'py-gil'
  | 'py-gather'
  | 'ai-sql-guard'
  | 'ai-chunk'
  | 'ai-rrf'
  | 'tf-secrets'
  | 'tf-lock'
  | 'tf-count'
  | 'k8s-cronjob'
  | 'k8s-rollout'
  | 'k8s-qos'
  | 'ado-queue'
  | 'ado-pipeline'
  | 'adf-tumbling'
  | 'adf-foreach'
  | 'adf-outcome'
  | 'glue-cost'
  | 'glue-pruning'
  | 'glue-bookmarks'
  | 'dbx-expectations'
  | 'dbx-delta-log'
  | 'sp4-accumulator'
  | 'sp4-joins'
  | 'sp4-ansi'
  | 'ice-wap'
  | 'ice-cow-mor'
  | 'ice-commit'
  | 'af-sensors'
  | 'af-trigger-rules'
  | 'af-timetable'
  | 'cortex-search'
  | 'sf-warehouse'
  | 'sf-timetravel'
  | 'sf-stream'
  | 'sf-pruning'
  | 'dbt-build'
  | 'dbt-incremental'
  | 'dbt-select'
  | 'dm-vault'
  | 'dm-scd'
  | 'dm-additivity'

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

/**
 * A runnable SQL exercise (DuckDB in the browser). Task text is instruction copy, not a fact.
 * tests/unit/sql-labs.test.ts runs setup + solution and requires exactly `expect`,
 * and requires the starting query to give a different result (or an error).
 */
export interface SqlLab {
  title: string
  task: string
  setup: string
  start: string
  solution: string
  /** expected rows of the solution, in order */
  expect: (string | number | boolean | null)[][]
}

/**
 * A runnable Python exercise (Pyodide in the browser). Task text is instruction copy, not a fact.
 * tests/unit/py-labs.test.ts runs setup + solution and requires exactly `expect` on stdout,
 * and requires the starting code to print something else (or raise).
 */
export interface PyLab {
  title: string
  task: string
  /** run before the learner's code, in the same namespace */
  setup?: string
  start: string
  solution: string
  /** expected stdout of the solution */
  expect: string
  /** Pyodide packages to load first, e.g. ['pandas'] */
  packages?: string[]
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
  /** research lessons only: source tag as written in the research note, e.g. "KTDG ch4 §Commits and Offsets" */
  cite?: string
  lab?: SqlLab
  pylab?: PyLab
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
  /** source PDF file name in knowledge/pdfs, or for research lessons the note path under knowledge/ */
  file: string
  /** research lessons only: the books the note cites, as written in its frontmatter */
  books?: string[]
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
