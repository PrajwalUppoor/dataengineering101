import type { More } from '../more'

export const p44_48: Record<number, More> = {
  44: {
    'pandas 3.0 changed two defaults': {
      q: [['Does chained assignment work in pandas 3.0?', 'never works', 'works with a warning', 'works only with .copy()', 'Chained assignment (df[df.x > 0]["y"] = 1) never works, SettingWithCopyWarning is gone, and defensive .copy() calls are unnecessary.']],
    },
    'Indexing and masks': {
      q: [['What do label slices with .loc include?', 'both ends', 'the start only', 'neither end', '.loc takes labels, and label slices include both ends.']],
      x: { kind: 'sort', prompt: '.iloc or .loc?', buckets: ['.iloc', '.loc'], items: [
        { text: 'for position', bucket: 0 }, { text: 'slices exclude the end', bucket: 0 },
        { text: 'for label', bucket: 1 }, { text: 'label slices include both ends', bucket: 1 },
      ] },
    },
    'Nullable dtypes': {
      q: [['What happens to an int64 column with one missing value?', 'into float64', 'into int32', 'it raises an error', 'One missing value turns an int64 column into float64.']],
      x: { kind: 'match', prompt: 'Match the case with the effect.', pairs: [
        { left: 'Missing int', right: 'turns an int64 column into float64' },
        { left: 'Missing boolean', right: 'turns a boolean column into object' },
        { left: 'Nullable dtypes', right: 'use pd.NA without changing the column' },
        { left: 'Fill with 0', right: 'changes the data' },
      ] },
    },
    'Big files: chunks and Parquet': {
      c: [['How do you stream a big CSV in pandas?', 'Stream with chunksize=, which returns an iterator of DataFrames, and aggregate as you go.']],
    },
  },
  45: {
    'Connections and key-pair auth': {
      c: [['How can you rotate keys without downtime?', 'The older RSA_PUBLIC_KEY and RSA_PUBLIC_KEY_2 properties allow two keys at once']],
      q: [['Which key format is generated for key-pair auth?', 'PKCS#8', 'PEM certificate chain', 'an SSH ed25519 key', 'Generate a 2048-bit RSA key in PKCS#8 format, encrypted with a passphrase.']],
      x: { kind: 'order', prompt: 'Order setting up key-pair auth.', steps: ['Generate a 2048-bit RSA key in PKCS#8 format', 'Use it for service users', 'reuse it across queries rather than reconnecting'] },
    },
    write_pandas: {
      x: { kind: 'order', prompt: 'Order what write_pandas does.', steps: ['writes the DataFrame to Parquet files', 'PUTs them to a temporary stage', 'runs COPY INTO the table'] },
    },
    'Stages and PUT': {
      q: [['What compressed file size should you aim for in parallel loads?', '100–250 MB', '1–5 MB', '2–4 GB', 'For parallel loads, aim for roughly 100–250 MB compressed per file.']],
    },
    'MERGE upserts and incremental loads': {
      q: [['Several source rows match one target row in MERGE. What happens by default?', 'Snowflake raises an error', 'one row is picked silently', 'all of them are inserted', 'With ERROR_ON_NONDETERMINISTIC_MERGE = TRUE, the default, Snowflake raises an error.']],
    },
    'Async queries and binding': {
      c: [['What does execute_async return?', 'cur.execute_async(sql) returns at once with cur.sfqid.']],
      q: [['Which paramstyle binds on the client?', 'pyformat', 'qmark', 'numeric', 'The default paramstyle is pyformat (%s, %(name)s), verified. It binds on the client.']],
    },
    'Snowpark, warehouses and query tags': {
      q: [['What is the minimum billed each time a warehouse starts?', 'a 60-second minimum', 'a one-hour minimum', 'no minimum', 'Billing is per second, with a 60-second minimum each time a warehouse starts.']],
    },
    'SQLAlchemy Core': {
      c: [['Which dialect does snowflake-sqlalchemy provide?', 'snowflake-sqlalchemy provides a snowflake:// dialect.']],
      q: [["What is the engine's default pool?", 'QueuePool', 'NullPool', 'StaticPool', 'the engine pools connections (QueuePool by default, verified) and engine.dispose() closes them.']],
      x: { kind: 'match', prompt: 'Match the SQLAlchemy piece.', pairs: [
        { left: 'Dialect', right: 'a snowflake:// dialect' },
        { left: 'Closing the pool', right: 'engine.dispose() closes them' },
        { left: 'Portable SQL', right: 'text() with named binds' },
        { left: 'Version check', right: 'requires connector ≥ 5.1' },
      ] },
    },
  },
  46: {
    'Profile first': {
      q: [['Which timeit result should you take?', 'Take the min()', 'Take the max()', 'Take the first run', 'Take the min(): higher values come from other processes interfering, not from your code varying.']],
    },
    'Data structures and complexity': {
      c: [['When do the docs suggest collections.deque?', 'when you add or remove at both ends']],
      q: [['What gives O(log n) search on a sorted list?', 'bisect', 'list.index', 'the in operator', 'On a sorted list, bisect gives O(log n) search. Sort once and search many times.']],
    },
    'Streaming and backpressure': {
      q: [['What does backpressure do?', 'stops a fast producer from swamping a slow consumer', 'speeds up the slow consumer', 'drops the oldest messages', 'Backpressure stops a fast producer from swamping a slow consumer.']],
    },
    'I/O batching and serialization': {
      q: [['What does orjson.dumps return?', 'bytes, not str', 'str, not bytes', 'a dict', 'orjson.dumps returns bytes, not str.']],
      x: { kind: 'match', prompt: 'Match the serialization tip.', pairs: [
        { left: 'Network calls', right: 'costs a fixed round-trip, so batch requests' },
        { left: 'Non-str dict keys', right: 'need OPT_NON_STR_KEYS' },
        { left: 'Unpacker', right: 'can read a stream incrementally' },
        { left: 'Zero-copy source', right: 'batches without allocating new memory' },
      ] },
    },
    'Avoiding copies': {
      q: [['How much peak RAM does the book suggest expecting for DataFrame work?', '3–5× your data size', 'exactly your data size', '10–100× your data size', 'The book suggests expecting 3–5× your data size in peak RAM while manipulating DataFrames']],
      x: { kind: 'sort', prompt: 'Shares data, or may copy it?', buckets: ['Shallow', 'Conditions for zero-copy'], items: [
        { text: 'list(x)', bucket: 0 }, { text: 'Nested mutables are still shared', bucket: 0 }, { text: 'copy.copy', bucket: 0 },
        { text: 'one-chunk integer or float columns with no nulls', bucket: 1 },
      ] },
    },
  },
  47: {
    'Reference counting and the cycle collector': {
      q: [['What does del remove?', 'a name, not the object', 'the object immediately', 'the module', 'del removes a name, not the object.']],
    },
    'Per-object overhead': {
      q: [['How many bytes is an int in Python 3.12?', '28 bytes', '4 bytes', '8 bytes', 'An int costs 28 bytes in Python 3.12, growing in 4-byte steps for larger values.']],
      x: { kind: 'match', prompt: 'Match the measuring tool.', pairs: [
        { left: 'sys.getsizeof', right: 'measures the object itself, not what it references' },
        { left: 'get_traced_memory()', right: 'returns (current, peak)' },
        { left: 'compare_to()', right: 'show which lines grew' },
        { left: '__slots__', right: 'about 56 B with __slots__' },
      ] },
    },
    'Leaks and weak references': {
      c: [['Which types do not support weak references?', "int, str, tuple and list instances don't"]],
    },
    'Streaming instead of materializing': {
      c: [['How does a generator differ from a list in memory?', 'A list holds the whole dataset at once. A generator or chunked reader holds one item or chunk.']],
      q: [['How do you read only some Parquet columns?', 'columns=', 'chunksize=', 'usememory=', 'Load less data: columns= on Parquet reads only those columns.']],
      x: { kind: 'order', prompt: 'Order chunked processing.', steps: ['Use chunking', 'Aggregate per chunk', 'then combine'] },
    },
    'mmap and Arrow buffers': {
      c: [['Which mmap mode is private copy-on-write?', 'ACCESS_COPY is private copy-on-write']],
      q: [['Does memory mapping reduce resident memory once data is touched?', "doesn't reduce resident memory", 'halves resident memory', 'removes resident memory', "Memory mapping doesn't reduce resident memory once the data is actually touched."]],
      x: { kind: 'match', prompt: 'Match the mmap access mode.', pairs: [
        { left: 'ACCESS_READ', right: 'ACCESS_READ is read-only' },
        { left: 'ACCESS_WRITE', right: 'writes through to the file' },
        { left: 'ACCESS_COPY', right: 'private copy-on-write' },
      ] },
    },
  },
  48: {
    'Batch, micro-batch or streaming': {
      c: [['What do smaller micro-batches cost?', 'Smaller batches mean more scheduling overhead.']],
      q: [['Once output leaves the framework, what do you need?', 'idempotence or atomic commit', 'larger batches', 'more partitions', 'Once output leaves the framework (DB writes, emails), you need idempotence or atomic commit.']],
      x: { kind: 'sort', prompt: 'Effect of smaller or larger batches?', buckets: ['Smaller batches', 'Larger batches'], items: [
        { text: 'more scheduling overhead', bucket: 0 },
        { text: 'more delay before results appear', bucket: 1 },
      ] },
    },
    'Dead-letter queues and checkpoints': {
      c: [['What goes to a dead-letter queue?', "Events that can't be ingested (bad topic, too large, past TTL, unparseable) go to a DLQ, so they don't block good messages."]],
      q: [['What happens if the ack is lost?', 'the message is delivered again', 'the message is dropped', 'the queue is purged', 'If the ack is lost, the message is delivered again.']],
      x: { kind: 'order', prompt: 'Order what follows a lost ack with load balancing.', steps: ['If the ack is lost', 'the message is delivered again', 'redelivery also reorders messages'] },
    },
    'Token buckets': {
      q: [["In AWS's token bucket, what is the burst?", "the bucket's capacity", 'the refill rate', 'the number of consumers', "AWS throttles with a token bucket: a steady-state rate refills it, and the burst is the bucket's capacity."]],
    },
    'Observability and packaging': {
      c: [['Why is data called a silent killer?', 'bad data can sit in reports for months']],
      q: [['What is a wheel?', 'a ZIP archive that installs by extraction', 'a compiled container image', 'a source tarball that must be built', 'A wheel is a ZIP archive that installs by extraction, with no build step on the target.']],
      x: { kind: 'match', prompt: 'Match the observability idea.', pairs: [
        { left: 'What to monitor', right: 'Monitor both systems and data.' },
        { left: 'contextvars', right: 'context-local storage for both threads and asyncio' },
        { left: 'Tracing', right: 'One trace per pipeline run' },
        { left: 'Pure-Python wheel', right: 'py3-none-any' },
      ] },
    },
  },
}
