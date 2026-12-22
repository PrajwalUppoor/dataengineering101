import type { Module } from '../types'
import { ICEBERG_COMMIT, ICEBERG_EXPIRY } from './engine-labs'

export const iceberg: Module = {
  num: 33,
  slug: 'apache-iceberg',
  title: 'Apache Iceberg',
  file: 'research/tools/02-apache-iceberg.md',
  books: ["Tomer Shiran, Jason Hughes & Alex Merced, Apache Iceberg: The Definitive Guide (O'Reilly, 2024)", 'Alex Merced, Architecting an Apache Iceberg Lakehouse (Manning, 2026)'],
  summary: 'Iceberg is an open table format that tracks a table file by file in metadata, giving data lakes ACID commits, hidden partitioning, evolution and time travel.',
  minutes: 16,
  sections: [
    {
      heading: 'What Iceberg is and why it exists',
      cite: 'ICE ch1 §What Is Apache Iceberg?, §How Apache Iceberg Came to Be',
      points: [
        'Iceberg is an open table format, created at Netflix in 2017 and donated to Apache in 2018.',
        "Netflix traced Hive's problems to one flaw: Hive tracks a table as directories.",
        "That's too coarse for consistency, concurrency and warehouse-like features. Iceberg tracks a table file by file in metadata.",
        "Iceberg isn't a file format: data stays in Parquet, ORC or Avro. It isn't an engine either.",
        'Spark, Flink, Trino, Dremio, Snowflake and others read and write the same tables.',
      ],
    },
    {
      heading: 'Architecture: from catalog to data files',
      cite: 'ICE ch2 §The Metadata Layer, §Metadata Files, §Manifest Lists, §Manifest Files, §Puffin Files',
      viz: 'ice-commit',
      points: [
        'Maps a table name to the location of its current metadata file.',
        "Its one hard requirement is atomically swapping that pointer. That swap is what makes commits atomic and gives every reader the same table state.",
        'Data files are immutable.',
        'In the v3 spec, deletion vectors are expected to replace positional deletes: at most one per data file, so delete state can\'t pile up without bound.',
      ],
      table: {
        head: ['Layer', 'What it holds'],
        rows: [
          ['Metadata file (JSON)', 'Holds schema(s), partition spec(s), the list of snapshots and the current snapshot. A new one is written on every change.'],
          ['Manifest list (Avro)', "Represents one snapshot: the table at a point in time. It lists that snapshot's manifests, with partition bounds for each."],
          ['Manifest file (Avro)', "Tracks data files or delete files, never both in one manifest. Records each file's partition, record count, and per-column lower/upper bounds for pruning."],
          ['Puffin files', 'Hold extra statistics such as distinct-count sketches.'],
        ],
      },
    },
    {
      heading: 'Write and read lifecycle',
      pylab: ICEBERG_COMMIT,
      cite: 'ICE ch3 §Writing Queries in Apache Iceberg, §Insert the Query, §Merge Query',
      points: [
        'If another writer committed first, the swap fails and the writer retries on the new state (optimistic concurrency).',
        'Time travel follows the same path from an older snapshot, and uses the schema of that snapshot.',
      ],
      exercise: {
        kind: 'order',
        prompt: 'Put the write path in order.',
        steps: [
          'The engine asks the catalog for the current metadata file.',
          'It writes new data files.',
          'It writes new manifests, a new manifest list and a new metadata file.',
          'It atomically swaps the catalog pointer.',
        ],
      },
    },
    {
      heading: 'Hidden partitioning and evolution',
      cite: 'ICE ch1 §Hidden partitioning; ICE ch4 §Hidden Partitioning, §Partition Evolution',
      points: [
        'In Hive, a table partitioned by derived event_year/month/day columns is fully scanned when users filter on event_timestamp.',
        'Iceberg stores the source column plus a transform (year, month, day, hour, bucket(N), truncate(W), identity) in metadata.',
        'Users filter on the real column, and pruning still happens.',
        'Changing the spec is a metadata-only change. Old files keep the old spec, new files use the new one, and queries plan across both.',
        "Columns are tracked by ID, not name, so a rename doesn't break old files.",
      ],
      exercise: {
        kind: 'order',
        prompt: 'Put the read path in order.',
        steps: [
          "Catalog → metadata file → current snapshot's manifest list.",
          "Skip manifests whose partition bounds don't match the filter.",
          "In the remaining manifests, skip data files whose column bounds don't match.",
          'Read only the remaining files.',
        ],
      },
    },
    {
      heading: 'Copy-on-write vs merge-on-read',
      cite: 'ICE ch4 §Copy-on-Write Versus Merge-on-Read, §Configuring COW and MOR',
      viz: 'ice-cow-mor',
      points: [
        'Data files are immutable, and the rows you update may sit in many files.',
        'Rewrites every affected file with the change applied.',
        'Writes delete files (and, for updates, new data files holding only the new rows). Readers reconcile them.',
        'The table properties write.delete.mode, write.update.mode and write.merge.mode pick COW or MOR for each operation.',
        'Each engine must honour them, and support varies.',
        'It deletes and upserts by copy-on-write; the snapshot operation is overwrite (verified).',
      ],
      table: {
        head: ['Delete file', 'Identifies rows by'],
        rows: [
          ['Positional', 'a file path plus row position.'],
          ['Equality', '"rows where order_id = 1234". Best when there\'s a key.'],
        ],
      },
    },
    {
      heading: 'Compaction and snapshot expiry',
      pylab: ICEBERG_EXPIRY,
      cite: 'ICE ch4 §Compaction, §File Size and Row Group Size, §Compaction Strategies; ICEA §10.1–10.2',
      points: [
        'Each file costs open, read and close plus metadata. Streaming ingestion creates many tiny files.',
        'The default target is 512 MB files with 128 MB Parquet row groups. Keep file size a multiple of row-group size.',
        'Removes old snapshots and only the files no retained snapshot still needs.',
        'Expire more aggressively for CDC and streaming tables with thousands of commits a day.',
        'GDPR/CCPA: a delete only hides rows. Bytes are physically gone only after the snapshots that reference them expire (and compaction for MOR).',
      ],
      exercise: {
        kind: 'match',
        prompt: 'Match each compaction strategy to its trade-off.',
        pairs: [
          { left: 'binpack', right: 'fastest. Just combines files.' },
          { left: 'sort', right: 'clusters data by the columns you filter on.' },
          { left: 'z-order', right: 'clusters by several equally weighted columns. Longest to run.' },
        ],
      },
    },
    {
      heading: 'Catalogs',
      cite: 'ICE ch5 §Requirements of an Iceberg Catalog, §Catalog Comparison, §The REST Catalog',
      points: [
        'Hadoop: filesystem-based. Not recommended for production on object stores.',
        'Nessie: git-like, with catalog-level branches and tags.',
        "JDBC: any relational database. pyiceberg's SqlCatalog, used in these examples, is this kind.",
        'REST: an HTTP interface that any service can implement. Few client dependencies, and the server can enforce access control.',
        "Polaris, Unity Catalog and Glue's REST endpoint are examples.",
      ],
    },
    {
      heading: 'Branches, tags and write-audit-publish',
      cite: 'ICE ch10 §Isolation of Changes with Branches, §Table tagging, §Rolling Back Changes',
      viz: 'ice-wap',
      points: [
        'Branches and tags are named references to snapshots.',
        'A branch has its own line of commits. A tag pins a snapshot, e.g. a quarter-end audit state, with its own retention.',
        'Consumers of main never see unvalidated data.',
        'Procedures include rollback_to_snapshot, rollback_to_timestamp, set_current_snapshot and cherrypick_snapshot.',
      ],
    },
    {
      heading: 'Migrating to Iceberg',
      cite: 'ICE ch13 §Migration Considerations, §Three-Step In-Place Migration Plan, §Four-Phase Shadow Migration Plan',
      points: [
        'In-place keeps the existing data files and writes Iceberg metadata over them. Cheap, but the old layout stays.',
        'Shadow rewrites data into new Iceberg tables. It costs more, but lets you repartition and validate side by side before cutting over.',
        "snapshot creates a test Iceberg table over the Hive table's files without changing the source.",
        'migrate converts the table in place.',
        'add_files registers existing Parquet files.',
      ],
    },
  ],
  flashcards: [
    { front: 'What is the catalog\'s one hard requirement?', back: 'Its one hard requirement is atomically swapping that pointer.' },
    { front: 'What does a manifest list represent?', back: 'Represents one snapshot: the table at a point in time.' },
    { front: 'Why is a column rename safe in Iceberg?', back: "Columns are tracked by ID, not name, so a rename doesn't break old files." },
    { front: 'COW or MOR for fast writes?', back: 'Fast writes, slower reads until compaction.' },
    { front: 'When are deleted bytes physically gone?', back: 'Bytes are physically gone only after the snapshots that reference them expire (and compaction for MOR).' },
    { front: 'In write-audit-publish, how is the audited data released?', back: 'Publish: fast-forward main to the branch.' },
    { front: 'What is the default target file size?', back: 'The default target is 512 MB files with 128 MB Parquet row groups.' },
  ],
  quiz: [
    {
      q: 'Two writers commit to the same table at once. What happens to the second one?',
      options: ['Both commits merge silently', 'the swap fails and the writer retries on the new state', 'The table is locked for an hour', 'The first commit is undone'],
      answer: 1,
      evidence: 'If another writer committed first, the swap fails and the writer retries on the new state (optimistic concurrency).',
    },
    {
      q: 'A Hive table is partitioned by derived event_day columns. A user filters on event_timestamp. What happens?',
      options: ['Only one day is read', 'The query fails', 'Hive rewrites the partitions', 'fully scanned when users filter on event_timestamp'],
      answer: 3,
      evidence: 'In Hive, a table partitioned by derived event_year/month/day columns is fully scanned when users filter on event_timestamp.',
    },
    {
      q: 'You change a table from daily to hourly partitions. What happens to old files?',
      options: ['Old files keep the old spec, new files use the new one, and queries plan across both.', 'They are rewritten overnight', 'They become unreadable', 'They are deleted'],
      answer: 0,
      evidence: 'Changing the spec is a metadata-only change. Old files keep the old spec, new files use the new one, and queries plan across both.',
    },
    {
      q: 'Which approach gives the fastest reads?',
      options: ['Merge-on-read', 'Equality deletes', 'Slower writes, fastest reads.', 'Positional deletes'],
      answer: 2,
      evidence: 'Slower writes, fastest reads.',
    },
  ],
  reels: [
    { hook: 'Tables as files, not folders', lines: ["Netflix traced Hive's problems to one flaw: Hive tracks a table as directories.", 'Iceberg tracks a table file by file in metadata.', 'A new one is written on every change.'] },
    { hook: 'Publish only clean data', lines: ['Write new data to a branch.', 'Audit it with quality checks.', 'Consumers of main never see unvalidated data.'] },
  ],
}
