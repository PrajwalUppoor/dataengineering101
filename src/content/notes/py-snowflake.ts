import type { Module } from '../types'

export const pySnowflake: Module = {
  num: 45,
  slug: 'python-snowflake-loading',
  title: 'Python: loading Snowflake',
  file: 'research/python/04-snowflake-loading.md',
  books: ['Maja Ferle, Snowflake Data Engineering (Manning, 2024)'],
  summary: 'Loading Snowflake from Python: key-pair connections, write_pandas, stages and PUT, COPY INTO with load metadata and ON_ERROR, deduplicated MERGE, async queries and binding, Snowpark and warehouse cost.',
  minutes: 15,
  sections: [
    {
      heading: 'Connections and key-pair auth',
      cite: 'SF-KEYPAIR; SF-CONNECT',
      points: [
        'Generate a 2048-bit RSA key in PKCS#8 format, encrypted with a passphrase.',
        'The older RSA_PUBLIC_KEY and RSA_PUBLIC_KEY_2 properties allow two keys at once, so you can rotate without downtime.',
        'Use it for service users: nothing interactive, and no password stored in config.',
        'A connection is a session with its own parameters (role, warehouse, QUERY_TAG, and so on), so reuse it across queries rather than reconnecting per statement.',
        "Pooling comes from SQLAlchemy's engine, which defaults to QueuePool (verified below; see 4.7).",
      ],
    },
    {
      heading: 'write_pandas',
      cite: 'SF-API §write_pandas',
      points: [
        'write_pandas writes the DataFrame to Parquet files, PUTs them to a temporary stage, then runs COPY INTO the table.',
        'quote_identifiers=True: names are quoted, so case is preserved. With lowercase pandas column names you get lowercase, quoted Snowflake columns.',
        'overwrite=True alone: TRUNCATE the existing table, then COPY.',
        'overwrite=True with auto_create_table=True: load into a temporary table, then swap it in, dropping the temporary table if anything fails. Readers never see an empty table.',
        'Timezone-aware datetime columns trigger a warning that they may not round-trip correctly unless use_logical_type=True is set.',
      ],
    },
    {
      heading: 'Stages and PUT',
      cite: 'SF-STAGES',
      points: [
        'Named internal stage (@name): a database object with privileges, and the most flexible.',
        'Prefer a storage integration object, which uses cloud IAM and needs no secrets, over embedding credentials.',
        'AUTO_COMPRESS=TRUE gzips files that aren\'t already compressed.',
        'PUT overwrites a staged file with the same name.',
        'For parallel loads, aim for roughly 100–250 MB compressed per file.',
      ],
      exercise: {
        kind: 'match',
        prompt: 'Match each internal stage to its reference.',
        pairs: [
          { left: '@~', right: 'User stage' },
          { left: '@%table', right: 'Table stage' },
          { left: '@name', right: 'Named internal stage' },
        ],
      },
    },
    {
      heading: 'COPY INTO: load metadata and ON_ERROR',
      cite: 'SFDE ch3 §3.1.5, §Loading files with expired metadata',
      viz: 'sfl-copy',
      points: [
        'For each table, Snowflake records which files it has loaded: name, size, ETag, row count, load time and errors.',
        'Running COPY again, even at the same moment, skips files already loaded, and retries files that failed.',
        'This metadata is kept for 64 days. Older or uncertain files are skipped to avoid duplicates. FORCE=TRUE reloads everything; LOAD_UNCERTAIN_FILES=TRUE attempts files whose metadata has expired.',
        'PURGE=TRUE deletes files after a successful load. Check yourself that they were removed',
      ],
      exercise: {
        kind: 'match',
        prompt: 'What does each ON_ERROR value do?',
        pairs: [
          { left: 'ABORT_STATEMENT', right: "stops at the first error. It's the default for bulk COPY and records no errors." },
          { left: 'CONTINUE', right: 'skips bad rows and records each one.' },
          { left: 'SKIP_FILE', right: "skips the whole file. It's the default for Snowpipe." },
        ],
      },
    },
    {
      heading: 'MERGE upserts and incremental loads',
      cite: 'SF-MERGE §Duplicate join behavior, §Nondeterministic results',
      points: [
        'When several source rows match one target row for an UPDATE or DELETE, the result is nondeterministic.',
        'With ERROR_ON_NONDETERMINISTIC_MERGE = TRUE, the default, Snowflake raises an error.',
        'Always deduplicate the source first, keeping the latest version per key (QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY updated_at DESC) = 1).',
        'Only pull rows created or changed after the last ingestion timestamp (the watermark).',
        'A rerun must not create duplicates or gaps.',
        'DuckDB silently picked one of the duplicates (verified), which is exactly the outcome Snowflake turns into an error by default.',
      ],
      lab: {
        title: 'Deduplicate, then MERGE',
        task: 'The staging batch has order 1 twice. Rewrite the USING clause so it keeps only the latest row per id (QUALIFY ROW_NUMBER() … = 1), then show the target. Running it twice must give the same answer.',
        setup: `CREATE TABLE tgt (id INT PRIMARY KEY, amt INT, updated_at TIMESTAMP);
INSERT INTO tgt VALUES (1, 10, '2026-12-20 09:00');
CREATE TABLE stg AS SELECT * FROM (VALUES
    (1, 11, TIMESTAMP '2026-12-21 08:00'),
    (1, 12, TIMESTAMP '2026-12-21 09:00'),
    (2, 20, TIMESTAMP '2026-12-21 08:30')) t(id, amt, updated_at);`,
        start: `MERGE INTO tgt USING (
    SELECT * FROM stg
) src ON tgt.id = src.id
WHEN MATCHED AND src.updated_at > tgt.updated_at THEN
    UPDATE SET amt = src.amt, updated_at = src.updated_at
WHEN NOT MATCHED THEN
    INSERT (id, amt, updated_at) VALUES (src.id, src.amt, src.updated_at);
SELECT id, amt FROM tgt ORDER BY id;`,
        solution: `MERGE INTO tgt USING (
    SELECT * FROM stg
    QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY updated_at DESC) = 1
) src ON tgt.id = src.id
WHEN MATCHED AND src.updated_at > tgt.updated_at THEN
    UPDATE SET amt = src.amt, updated_at = src.updated_at
WHEN NOT MATCHED THEN
    INSERT (id, amt, updated_at) VALUES (src.id, src.amt, src.updated_at);
SELECT id, amt FROM tgt ORDER BY id;`,
        expect: [[1, 12], [2, 20]],
      },
    },
    {
      heading: 'Async queries and binding',
      cite: 'SF-EX §Performing an asynchronous query, §Best practices for asynchronous queries',
      points: [
        'cur.execute_async(sql) returns at once with cur.sfqid.',
        "get_query_status doesn't raise on query errors; get_query_status_throw_if_error does.",
        'Async results aren\'t guaranteed to be ordered, even with ORDER BY.',
        'The default paramstyle is pyformat (%s, %(name)s), verified. It binds on the client.',
        'qmark (?) and numeric (:1) bind on the server and let the connector optimize batch inserts with executemany.',
        "Never build SQL with Python string formatting: that's the SQL-injection risk the docs warn about.",
      ],
      pylab: {
        title: 'Bind, never format',
        task: 'The starting code builds SQL with an f-string, so a crafted region drops into the query and returns every row. Use a bound parameter (qmark style, ?) instead. sqlite3 stands in for the warehouse here.',
        setup: `import sqlite3
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE orders (id INT, region TEXT)")
con.executemany("INSERT INTO orders VALUES (?, ?)", [(1, "eu"), (2, "us"), (3, "eu")])
region = "eu' OR '1'='1"`,
        start: `rows = con.execute(f"SELECT id FROM orders WHERE region = '{region}' ORDER BY id").fetchall()
print(rows)`,
        solution: `rows = con.execute("SELECT id FROM orders WHERE region = ? ORDER BY id", (region,)).fetchall()
print(rows)`,
        expect: '[]',
      },
    },
    {
      heading: 'Snowpark, warehouses and query tags',
      cite: 'SF-WH §Warehouse sizes, §Impact on credit usage and billing',
      viz: 'sfl-credits',
      points: [
        "Snowpark DataFrame operations are turned into SQL and run in Snowflake's engine, so data doesn't move to the client.",
        "It's an emulator: here SUM came back as a float where Snowflake returns NUMBER (verified), so check type-sensitive logic against a real account.",
        'X-Small uses 1 credit per hour on Gen1 warehouses, and each size up doubles the credits per hour.',
        'Billing is per second, with a 60-second minimum each time a warehouse starts.',
        'Spilling means the warehouse ran out of memory and wrote to local, then remote, disk.',
        "The warehouse's local cache is lost on suspend.",
        'Tag each pipeline run so its costs can be attributed in QUERY_HISTORY.',
      ],
    },
    {
      "heading": "SQLAlchemy Core",
      "cite": "SF-SQLA",
      "points": [
        "snowflake-sqlalchemy provides a snowflake:// dialect.",
        "the engine pools connections (QueuePool by default, verified) and engine.dispose() closes them.",
        "Use SQLAlchemy Core (text() with named binds, insert()) for portable SQL",
        "snowflake-sqlalchemy 2.1 requires connector ≥ 5.1 (found while installing)."
      ]
    },
  ],
  flashcards: [
    { front: 'What does write_pandas do under the hood?', back: 'write_pandas writes the DataFrame to Parquet files, PUTs them to a temporary stage, then runs COPY INTO the table.' },
    { front: 'What happens if you run COPY twice?', back: 'Running COPY again, even at the same moment, skips files already loaded, and retries files that failed.' },
    { front: 'How long is load metadata kept?', back: 'This metadata is kept for 64 days.' },
    { front: 'What is the default ON_ERROR for bulk COPY? For Snowpipe?', back: "ABORT_STATEMENT stops at the first error. It's the default for bulk COPY" },
    { front: 'What happens when two source rows match one target row in MERGE?', back: 'With ERROR_ON_NONDETERMINISTIC_MERGE = TRUE, the default, Snowflake raises an error.' },
    { front: 'How is a warehouse billed?', back: 'Billing is per second, with a 60-second minimum each time a warehouse starts.' },
    { front: 'What size of file loads best in parallel?', back: 'aim for roughly 100–250 MB compressed per file.' },
  ],
  quiz: [
    {
      q: 'A file landed 70 days ago and was never loaded. COPY skips it. Which option attempts it?',
      options: ['PURGE=TRUE', 'LOAD_UNCERTAIN_FILES=TRUE', 'ON_ERROR=CONTINUE', 'AUTO_COMPRESS=TRUE'],
      answer: 1,
      evidence: 'LOAD_UNCERTAIN_FILES=TRUE attempts files whose metadata has expired.',
    },
    {
      q: 'Which write_pandas mode never shows readers an empty table?',
      options: ['overwrite=True alone', 'overwrite=False', 'overwrite=True with auto_create_table=True', 'chunk_size=None'],
      answer: 2,
      evidence: 'overwrite=True with auto_create_table=True: load into a temporary table, then swap it in, dropping the temporary table if anything fails. Readers never see an empty table.',
    },
    {
      q: 'A Large warehouse finishes in 5 minutes what a Small does in 20. Which costs more credits?',
      options: ['The Large', 'The Small', 'costs the same credits', 'It depends on the result cache'],
      answer: 2,
      evidence: 'a 4x bigger warehouse that finishes 4x faster costs the same credits',
    },
    {
      q: 'Which setting deletes staged files after a load, without telling you if it failed to?',
      options: ['PURGE=TRUE', 'FORCE=TRUE', 'SKIP_FILE', 'AUTO_COMPRESS'],
      answer: 0,
      evidence: 'PURGE=TRUE deletes files after a successful load. Check yourself that they were removed: if the stage can\'t delete them, it still reports no error.',
    },
  ],
  reels: [
    { hook: 'COPY remembers', lines: ['For each table, Snowflake records which files it has loaded', 'Running COPY again, even at the same moment, skips files already loaded', 'This metadata is kept for 64 days.'] },
    { hook: 'MERGE without surprises', lines: ['When several source rows match one target row for an UPDATE or DELETE, the result is nondeterministic.', 'Always deduplicate the source first', 'A rerun must not create duplicates or gaps.'] },
  ],
}
