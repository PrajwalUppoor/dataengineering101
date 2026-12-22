import type { Module } from '../types'

export const pyDesign: Module = {
  num: 48,
  slug: 'python-system-design',
  title: 'Python: system design',
  file: 'research/python/07-system-design.md',
  books: [
    "Martin Kleppmann & Chris Riccomini, Designing Data-Intensive Applications, 2nd ed. (O'Reilly, 2026)",
    "Joe Reis & Matt Housley, Fundamentals of Data Engineering (O'Reilly, 2022)",
    "James Densmore, Data Pipelines Pocket Reference (O'Reilly, 2021)",
    "Sev Leonard, Cost-Effective Data Pipelines (O'Reilly, 2023)",
  ],
  summary: 'Designing Python pipelines that survive reruns and failures: idempotent ingestion, watermarks and CDC, batch vs streaming, dead-letter queues and checkpoints, leases and rate limits, data contracts, observability and packaging.',
  minutes: 18,
  sections: [
    {
      heading: 'Idempotent ingestion',
      cite: 'CEDP ch4 §Preventing Data Duplication',
      viz: 'sd-rerun',
      points: [
        "Idempotency means you can rerun a pipeline on the same source data and get exactly the same result. It's what makes retries safe.",
        'Transactions: no partial writes, so a retry starts from a clean state.',
        'Delete-then-write per partition: a daily job clears today\'s folder before writing.',
        'Streaming: producers emit a stable message ID, and consumers keep a durable record of IDs already processed.',
        "Deleting a key is naturally idempotent. Incrementing a counter isn't.",
        'You can make a write idempotent by storing the offset of the message that caused it, then skipping any offset at or below it.',
      ],
      pylab: {
        title: 'Make an increment idempotent',
        task: 'After a crash the whole log is replayed, so the balance is counted twice. Store the last applied offset with each value and skip any message at or below it.',
        setup: `log = [("acct-1", 10, 0), ("acct-1", -3, 1), ("acct-1", 5, 2)]`,
        start: `store = {}
def apply(key, delta, offset):
    store[key] = store.get(key, 0) + delta

for m in log: apply(*m)
for m in log: apply(*m)   # full replay after a crash
print(store["acct-1"])`,
        solution: `store = {}
def apply(key, delta, offset):
    value, last = store.get(key, (0, -1))
    if offset <= last:
        return
    store[key] = (value + delta, offset)

for m in log: apply(*m)
for m in log: apply(*m)   # full replay after a crash
print(store["acct-1"][0])`,
        expect: '12',
      },
    },
    {
      heading: 'Incremental loads, CDC and late data',
      cite: 'DPPR ch4 §Caching Last Updated Dates; FODE ch7 §Batch-oriented CDC',
      points: [
        'Store MAX(updated_at) from the destination table, not the time the job started or finished. Even small clock lag causes missed or duplicated rows.',
        "Incremental pulls don't see deletes.",
        'CDC reads the database\'s change log and replicates every change, deletes included, in order.',
        'Since the log is truncated, start from a consistent snapshot tied to a known log offset, then apply changes after that offset.',
        'For stragglers, either drop them (and count drops as a metric) or publish a correction.',
        'Windows can be tumbling (fixed and disjoint: round the timestamp down), hopping, sliding or session.',
      ],
      lab: {
        title: 'Pull only what changed',
        task: 'Load new and changed source rows into dest. Use the watermark from the destination table, MAX(updated_at), not the job time. Then show dest.',
        setup: `CREATE TABLE dest (id INT, amt INT, updated_at TIMESTAMP);
INSERT INTO dest VALUES (1, 10, '2026-12-20 09:00'), (2, 20, '2026-12-20 10:00');
CREATE TABLE src (id INT, amt INT, updated_at TIMESTAMP);
INSERT INTO src VALUES (1, 10, '2026-12-20 09:00'), (2, 20, '2026-12-20 10:00'), (3, 30, '2026-12-21 08:00'), (4, 40, '2026-12-21 09:00');`,
        start: `INSERT INTO dest SELECT * FROM src;
SELECT id, amt FROM dest ORDER BY id;`,
        solution: `INSERT INTO dest SELECT * FROM src WHERE updated_at > (SELECT MAX(updated_at) FROM dest);
SELECT id, amt FROM dest ORDER BY id;`,
        expect: [[1, 10], [2, 20], [3, 30], [4, 40]],
      },
    },
    {
      heading: 'Batch, micro-batch or streaming',
      cite: 'FODE ch2 §Batch versus streaming, §Key considerations for batch versus stream ingestion',
      points: [
        'Do you need millisecond latency, or would micro-batches every minute do?',
        'All data is unbounded until you bound it.',
        'Smaller batches mean more scheduling overhead. Larger batches mean more delay before results appear.',
        'Inside the framework both give exactly-once semantics. Once output leaves the framework (DB writes, emails), you need idempotence or atomic commit.',
        'Write the transformation as a pure function over a batch.',
      ],
    },
    {
      heading: 'Dead-letter queues and checkpoints',
      cite: 'FODE ch7 §Error Handling and Dead-Letter Queues',
      points: [
        "Events that can't be ingested (bad topic, too large, past TTL, unparseable) go to a DLQ, so they don't block good messages.",
        "For standard queues, expiry is based on the original enqueue time, so set the DLQ retention longer than the source queue's.",
        'If the ack is lost, the message is delivered again. With load balancing, redelivery also reorders messages.',
        'Save state periodically so you can resume from the last known point.',
        'Clean up checkpoints afterwards: the author saw terabytes left behind by a DAG that checkpointed after every task.',
      ],
    },
    {
      heading: 'Leases, fencing and rate limits',
      cite: 'DDIA2 ch9 §Distributed Locks and Leases, §Fencing off zombies and delayed requests',
      viz: 'sd-fencing',
      points: [
        'A lease is a lock that expires. A client that pauses (GC, VM stall, network delay) can wake up believing it still holds the lease after someone else got it.',
        "Killing the old node (STONITH) doesn't protect against delayed requests.",
        'Fencing tokens do: the lock service returns a number that increases on every grant, and storage rejects writes carrying a lower token than one it has already seen.',
        'A conditional write with attribute_not_exists(pk) succeeds only if no item with that key exists.',
      ],
    },
    {
      heading: 'Token buckets',
      cite: 'APIGW-THROTTLE; HPP3 ch9',
      viz: 'sd-bucket',
      points: [
        "AWS throttles with a token bucket: a steady-state rate refills it, and the burst is the bucket's capacity.",
        'Client-side, use the same algorithm, plus a semaphore to cap concurrency (5.4) and batched flushes against a database\'s throughput cap.',
      ],
      pylab: {
        title: 'Write a token bucket',
        task: 'Finish try_acquire: refill tokens at rate per second since the last call (never above burst), then take one if available. The fake clock lets you check it: 8 tries, wait 0.3 s, 8 tries, wait 10 s, 8 tries.',
        setup: `fake = [0.0]
clock = lambda: fake[0]`,
        start: `class TokenBucket:
    def __init__(self, rate, burst):
        self.rate, self.cap = rate, burst
        self.tokens, self.t = float(burst), clock()
    def try_acquire(self):
        return True

tb = TokenBucket(rate=10, burst=5)
for wait in (0, 0.3, 10):
    fake[0] += wait
    print(sum(tb.try_acquire() for _ in range(8)))`,
        solution: `class TokenBucket:
    def __init__(self, rate, burst):
        self.rate, self.cap = rate, burst
        self.tokens, self.t = float(burst), clock()
    def try_acquire(self):
        now = clock()
        self.tokens = min(self.cap, self.tokens + (now - self.t) * self.rate)
        self.t = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False

tb = TokenBucket(rate=10, burst=5)
for wait in (0, 0.3, 10):
    fake[0] += wait
    print(sum(tb.try_acquire() for _ in range(8)))`,
        expect: `5
3
5`,
      },
    },
    {
      heading: 'Contracts and quality gates',
      cite: 'DPPR ch9 §Maintain Data Contracts, §Data Contracts, §Limits of Schema-on-Read',
      points: [
        'A data contract is a written agreement between the source-system owner and the ingesting team.',
        'Schema-on-read postpones the schema problem rather than removing it.',
        'Backward compatibility: new readers can read old data. Forward compatibility: old readers can read new data.',
        'In Avro you may add or remove only fields that have a default',
        'Validate early and often: right after ingestion, not just at the end.',
        'DPPR\'s rule: "stale data is better than incorrect data". Warn for informational drift.',
      ],
      exercise: {
        kind: 'sort',
        prompt: 'Halt the pipeline or warn and continue?',
        buckets: ['Halt', 'Warn'],
        items: [
          { text: 'wrong data would mislead users', bucket: 0 },
          { text: 'informational drift', bucket: 1 },
        ],
      },
    },
    {
      heading: 'Observability and packaging',
      cite: 'FODE ch2 §Observability and monitoring, §Incident response',
      points: [
        '"Data is a silent killer": bad data can sit in reports for months, and silent pipeline stalls get found by stakeholders before the data team.',
        'Monitor both systems and data.',
        'contextvars give context-local storage for both threads and asyncio, a good place for a run_id that every log line should carry.',
        'One trace per pipeline run, with a span per stage, shows where the time went.',
        'A wheel is a ZIP archive that installs by extraction, with no build step on the target.',
        'Pure-Python packages produce py3-none-any. Ship the same tested wheel to Airflow workers, Glue jobs, Lambda layers and containers.',
        'Never commit credentials',
      ],
    },
  ],
  flashcards: [
    { front: 'What is idempotency?', back: 'Idempotency means you can rerun a pipeline on the same source data and get exactly the same result.' },
    { front: 'Where should an incremental watermark come from?', back: 'Store MAX(updated_at) from the destination table, not the time the job started or finished.' },
    { front: 'What do incremental pulls miss?', back: "Incremental pulls don't see deletes." },
    { front: 'How does storage stop a zombie writer?', back: 'storage rejects writes carrying a lower token than one it has already seen.' },
    { front: 'What is the burst of a token bucket?', back: "the burst is the bucket's capacity." },
    { front: 'When should a pipeline halt?', back: 'Halt when wrong data would mislead users.' },
    { front: 'Which Avro fields can you add or remove?', back: 'In Avro you may add or remove only fields that have a default' },
  ],
  quiz: [
    {
      q: 'A worker pauses for 40 s on GC, its lease expires, another worker takes over. The first one wakes and writes. What stops the write?',
      options: ['Killing the old node', 'A longer lease', 'Fencing tokens', 'A bigger GC heap'],
      answer: 2,
      evidence: 'Fencing tokens do: the lock service returns a number that increases on every grant, and storage rejects writes carrying a lower token than one it has already seen.',
    },
    {
      q: 'Your incremental job uses the time it last finished as its watermark. What can go wrong?',
      options: ['Even small clock lag causes missed or duplicated rows.', 'Nothing', 'Deletes get replicated twice', 'It becomes a full load'],
      answer: 0,
      evidence: 'Store MAX(updated_at) from the destination table, not the time the job started or finished. Even small clock lag causes missed or duplicated rows.',
    },
    {
      q: 'Which write is naturally idempotent?',
      options: ['Incrementing a counter', 'Deleting a key is naturally idempotent.', 'Appending a row', 'Sending an email'],
      answer: 1,
      evidence: "Deleting a key is naturally idempotent. Incrementing a counter isn't.",
    },
    {
      q: 'You add a field without a default to an Avro schema. What breaks?',
      options: ['Forward compatibility', 'Nothing', 'The schema registry', 'Adding a field without a default breaks backward compatibility.'],
      answer: 3,
      evidence: 'Adding a field without a default breaks backward compatibility.',
    },
  ],
  reels: [
    { hook: 'Reruns without fear', lines: ["Idempotency means you can rerun a pipeline on the same source data and get exactly the same result.", "Delete-then-write per partition: a daily job clears today's folder before writing.", 'You can make a write idempotent by storing the offset of the message that caused it'] },
    { hook: 'Zombie workers', lines: ['A client that pauses (GC, VM stall, network delay) can wake up believing it still holds the lease after someone else got it.', "Killing the old node (STONITH) doesn't protect against delayed requests.", 'Fencing tokens do'] },
  ],
}
