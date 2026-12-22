---
section: "7. System Design (Python Data Engineering context)"
status: "7.1–7.8 complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. Design guidance comes from the books; service limits
  and defaults come from vendor docs. Code blocks are self-checking: AWS parts
  run against moto (no account), the wheel is really built with pip and
  setuptools, and everything else is plain Python 3.14. The code shows the
  patterns at small scale; it is not a production framework.
sources:
  DDIA2: "Martin Kleppmann & Chris Riccomini, Designing Data-Intensive Applications, 2nd ed. (O'Reilly, 2026). https://learning.oreilly.com/library/view/-/9781098119058/"
  FODE: "Joe Reis & Matt Housley, Fundamentals of Data Engineering (O'Reilly, 2022). https://learning.oreilly.com/library/view/-/9781098108298/"
  DPPR: "James Densmore, Data Pipelines Pocket Reference (O'Reilly, 2021). https://learning.oreilly.com/library/view/-/9781492087823/"
  CEDP: "Sev Leonard, Cost-Effective Data Pipelines (O'Reilly, 2023). https://learning.oreilly.com/library/view/-/9781492098638/"
  HPP3: "Micha Gorelick & Ian Ozsvald, High Performance Python, 3rd ed. (O'Reilly, 2025). https://learning.oreilly.com/library/view/-/9781098165956/"
  SFDE: "Maja Ferle, Snowflake Data Engineering (Manning, 2024). https://learning.oreilly.com/library/view/-/9781633436855/"
  SQS-DLQ: "AWS docs, Using dead-letter queues in Amazon SQS. https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html"
  SQS-VIS: "AWS docs, Amazon SQS visibility timeout. https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html"
  DDB-COND: "AWS docs, DynamoDB condition expressions. https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Expressions.ConditionExpressions.html"
  APIGW-THROTTLE: "AWS docs, Throttle requests to your REST APIs (token bucket). https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html"
  PY-LOGCOOK: "Python docs, Logging Cookbook §Implementing structured logging, §Use of contextvars. https://docs.python.org/3/howto/logging-cookbook.html"
  OTEL-PY: "OpenTelemetry docs, Python instrumentation. https://opentelemetry.io/docs/languages/python/instrumentation/"
  PYPA-PYPROJECT: "Python Packaging User Guide, Writing your pyproject.toml. https://packaging.python.org/en/latest/guides/writing-pyproject-toml/"
  PYPA-WHEEL: "PyPA spec, Binary distribution format (wheel). https://packaging.python.org/en/latest/specifications/binary-distribution-format/"
---

# 7. System Design (Python Data Engineering context)

Designing Python pipelines that survive reruns and failures: idempotent ingestion, watermarks and CDC, batch vs streaming, dead-letter queues and checkpoints, leases and rate limits, data contracts, observability and packaging.

## 7.1 Idempotent ingestion pipelines and deduplication strategies

**Idempotency** means you can rerun a pipeline on the same source data and get **exactly the same result**. It's what makes retries safe. [CEDP ch4 §Idempotency]

**Ways to get it** [CEDP ch4 §Preventing Data Duplication]
1. **Transactions**: no partial writes, so a retry starts from a clean state.
2. **Sinks that reject duplicates**: use a truly unique key, or a hash of the record in columnar stores and lakes. Unique constraints slow inserts. Lakes offer merge keys (e.g. Delta `MERGE`; Snowflake `MERGE` in [[04-snowflake-loading]] 4.5, where SFDE adds hash-based dedup and watermark timestamps [SFDE ch12 §12.2.3]).
3. **Delete-then-write per partition**: a daily job clears today's folder before writing.
4. **Streaming**: producers emit a **stable message ID**, and consumers keep a **durable** record of IDs already processed.

**When duplicates are acceptable.** Sometimes you can live with them: "does X exist?" questions, or keeping only the latest run via run-time metadata. Counting questions can't. [CEDP ch4 §Tolerating Data Duplication]

**Naturally idempotent vs made idempotent** [DDIA2 ch12 §Idempotence]
- Deleting a key is naturally idempotent. Incrementing a counter isn't.
- You can make a write idempotent by storing the **offset** of the message that caused it, then skipping any offset at or below it.
- This assumes **replay in the same order**, **deterministic processing**, and **no concurrent writer** to that value (otherwise you need fencing, see 7.5).

```python
import hashlib, json, shutil, tempfile
from pathlib import Path

# 1) partition overwrite: rerunning the same date replaces, never appends
root = Path(tempfile.mkdtemp())
def write_partition(ds, rows):
    part = root / f"ds={ds}"
    tmp = root / f".tmp-ds={ds}"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir()
    (tmp / "part-0.jsonl").write_text("".join(json.dumps(r) + "\n" for r in rows))
    shutil.rmtree(part, ignore_errors=True)          # delete-then-write
    tmp.rename(part)                                 # swap in complete data only
rows = [{"id": 1, "amt": 5}, {"id": 2, "amt": 7}]
write_partition("2026-12-21", rows)
write_partition("2026-12-21", rows)                  # retry / rerun
files = list(root.glob("ds=*/*.jsonl"))
assert len(files) == 1 and len(files[0].read_text().splitlines()) == 2

# 2) content hash for dedup when there is no natural key
def row_hash(r):
    return hashlib.sha256(json.dumps(r, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
seen = set()
batch = [{"a": 1, "b": 2}, {"b": 2, "a": 1}, {"a": 1, "b": 3}]   # first two are the same record
fresh = [r for r in batch if not (h := row_hash(r)) in seen and not seen.add(h)]
assert fresh == [{"a": 1, "b": 2}, {"a": 1, "b": 3}]

# 3) offset-guarded writes turn a non-idempotent increment into an idempotent one [DDIA2]
store = {}                                           # key -> (value, last_offset)
def apply(key, delta, offset):
    value, last = store.get(key, (0, -1))
    if offset <= last:
        return False                                 # already applied: skip
    store[key] = (value + delta, offset)
    return True
log = [("acct-1", 10, 0), ("acct-1", -3, 1), ("acct-1", 5, 2)]
for m in log: apply(*m)
for m in log: apply(*m)                              # full replay after a crash
assert store["acct-1"] == (12, 2)
```

## 7.2 Incremental processing, watermarking and CDC consumers

**Full vs differential extraction.** Full snapshots stay common because they're simple. Differential (incremental) pulls only what changed and saves network and storage. [FODE ch7 §Snapshot or Differential Extraction]

**Watermarks for incremental extraction** [DPPR ch4 §Caching Last Updated Dates; FODE ch7 §Batch-oriented CDC]
- Store `MAX(updated_at)` **from the destination table**, not the time the job started or finished. Even small clock lag causes missed or duplicated rows.
- Incremental pulls **don't see deletes**.
- They need a reliable `updated_at`.
- They capture only the **latest** state per row: five withdrawals in a day show up as one final balance.

**Log-based CDC (continuous)** [DDIA2 ch12 §Change Data Capture, §Initial snapshot; FODE ch7 §CDC considerations]
- CDC reads the database's change log and replicates every change, deletes included, in order.
- Since the log is truncated, start from a **consistent snapshot tied to a known log offset**, then apply changes after that offset.
- CDC costs the source database resources. Run batch CDC queries on a replica or off-hours.

**Event time vs processing time** [DDIA2 ch12 §Event time versus processing time, §Handling straggler events, §Types of windows]
- Queueing, restarts and replays separate the two.
- You can't know whether a window is complete. For **stragglers**, either drop them (and count drops as a metric) or **publish a correction**.
- Windows can be **tumbling** (fixed and disjoint: round the timestamp down), **hopping**, **sliding** or **session**.
- FoDE adds: set a **cutoff** after which late data is no longer processed. [FODE ch7 §Late-Arriving Data]

```python
import datetime as dt

# --- watermark from the destination, with a small overlap re-read for safety -----------------
source = [{"id": i, "updated_at": dt.datetime(2026, 12, 21, 0, i)} for i in range(10)]
dest = {}
def incremental_load(lookback=dt.timedelta(minutes=2)):
    wm = max((r["updated_at"] for r in dest.values()), default=dt.datetime.min)
    since = wm - lookback if wm > dt.datetime.min else wm
    changed = [r for r in source if r["updated_at"] > since]
    for r in changed:
        dest[r["id"]] = r                            # upsert makes the overlap harmless
    return len(changed)
assert incremental_load() == 10
source.append({"id": 3, "updated_at": dt.datetime(2026, 12, 21, 0, 30)})   # row 3 updated
source.append({"id": 99, "updated_at": dt.datetime(2026, 12, 21, 0, 31)})  # new row
assert incremental_load() == 4                       # rows > 00:07: overlap re-reads 8, 9 + the 2 changes
assert dest[3]["updated_at"].minute == 30 and len(dest) == 11
del source[0]                                        # a hard delete in the source...
incremental_load()
assert 0 in dest                                     # ...is invisible to timestamp CDC

# --- log-based CDC consumer: snapshot at offset N, then apply ops after N ----------------------
snapshot = {"offset": 2, "rows": {1: {"id": 1, "v": "a"}, 2: {"id": 2, "v": "b"}}}
changelog = [
    {"offset": 1, "op": "c", "after": {"id": 2, "v": "b"}},        # already in snapshot
    {"offset": 3, "op": "u", "after": {"id": 1, "v": "a2"}},
    {"offset": 4, "op": "d", "before": {"id": 2}},
    {"offset": 5, "op": "c", "after": {"id": 3, "v": "c"}},
]
def apply_cdc(state, events):
    table, pos = dict(state["rows"]), state["offset"]
    for e in events:
        if e["offset"] <= pos:
            continue                                  # idempotent on replay
        if e["op"] in ("c", "u", "r"):
            table[e["after"]["id"]] = e["after"]
        elif e["op"] == "d":
            table.pop(e["before"]["id"], None)
        pos = e["offset"]
    return {"offset": pos, "rows": table}
s1 = apply_cdc(snapshot, changelog)
assert s1["rows"] == {1: {"id": 1, "v": "a2"}, 3: {"id": 3, "v": "c"}} and s1["offset"] == 5
assert apply_cdc(s1, changelog) == s1               # replaying the whole log changes nothing

# --- tumbling event-time windows with allowed lateness ----------------------------------------
def window_start(ts, size=dt.timedelta(minutes=1)):
    return ts - (ts - dt.datetime.min) % size        # round down
counts, dropped, corrections = {}, 0, []
allowed_lateness = dt.timedelta(minutes=2)
max_event_time = dt.datetime.min
def on_event(ts):
    global dropped, max_event_time
    max_event_time = max(max_event_time, ts)
    w = window_start(ts)
    if w + dt.timedelta(minutes=1) + allowed_lateness < max_event_time:
        dropped += 1                                 # past the cutoff: count it, alert on rate
        return
    if w in counts and w + dt.timedelta(minutes=1) <= max_event_time:
        corrections.append(w)                        # late but allowed: publish a correction
    counts[w] = counts.get(w, 0) + 1
T = dt.datetime(2026, 12, 21, 10, 37)
for ts in [T, T + dt.timedelta(seconds=30), T + dt.timedelta(minutes=1, seconds=5),
           T + dt.timedelta(seconds=50),                # straggler for 10:37 -> correction
           T + dt.timedelta(minutes=6),                 # time moves on
           T + dt.timedelta(seconds=10)]:               # far too late -> dropped
    on_event(ts)
assert counts[T] == 3 and corrections == [T] and dropped == 1
```

## 7.3 Batch vs micro-batch vs event-driven Python architectures

**Questions to ask before going streaming-first** [FODE ch2 §Batch versus streaming, §Key considerations for batch versus stream ingestion]
- Can downstream storage handle the rate?
- Do you need millisecond latency, or would **micro-batches every minute** do?
- What action can you take on real-time data that batch can't support?
- What does streaming cost in time, money, maintenance and downtime?
- Who will run the infrastructure, managed or self-hosted?

**Bounded vs unbounded.** All data is unbounded until you bound it. Batch ingestion processes a bounded chunk on a schedule or size threshold. [FODE ch7 §Bounded Versus Unbounded Data, §Frequency]

**Micro-batching** [DDIA2 ch12 §Microbatching and checkpointing]
- Splits a stream into small batches, typically about **1 second** in Spark Streaming.
- Smaller batches mean more scheduling overhead. Larger batches mean more delay before results appear.
- It implicitly gives a processing-time tumbling window.
- Flink instead takes periodic checkpoints triggered by barriers in the stream.
- Inside the framework both give exactly-once semantics. Once output leaves the framework (DB writes, emails), you need idempotence or atomic commit.

**Python shape.** Write the transformation as a **pure function over a batch**. Then the same code runs under a daily batch, a micro-batch loop or an event handler (an SQS/Lambda event is a batch of up to 10 records; see [[02-boto3]] 2.4).

```python
import itertools, time

def transform(records):                               # pure, batch-in -> batch-out
    return [{"id": r["id"], "amt_cents": round(r["amt"] * 100)} for r in records if r["amt"] >= 0]

events = [{"id": i, "amt": (i % 5) - 1 + 0.25} for i in range(23)]

# 1) batch: whole bounded dataset at once
batch_out = transform(events)

# 2) micro-batch: flush on size OR age, whichever first
def micro_batches(stream, max_size=5, max_age_s=1.0, clock=time.monotonic):
    buf, started = [], None
    for e in stream:
        if not buf:
            started = clock()
        buf.append(e)
        if len(buf) >= max_size or clock() - started >= max_age_s:
            yield buf
            buf = []
    if buf:
        yield buf
micro_out = list(itertools.chain.from_iterable(transform(b) for b in micro_batches(events)))

# 3) event-driven: handler receives a small batch (e.g. an SQS -> Lambda event)
def handler(event, context=None):
    return transform([r["body"] for r in event["Records"]])
event_out = []
for chunk in itertools.batched(events, 10):
    event_out += handler({"Records": [{"body": e} for e in chunk]})

assert batch_out == micro_out == event_out            # same logic, three triggers
sizes = [len(b) for b in micro_batches(events)]
assert sizes == [5, 5, 5, 5, 3]
```

## 7.4 Fault tolerance: dead-letter queues, checkpointing and replayability

**Dead-letter queues** [FODE ch7 §Error Handling and Dead-Letter Queues]
- Events that can't be ingested (bad topic, too large, past TTL, unparseable) go to a **DLQ**, so they don't **block** good messages.
- Engineers diagnose them and **reprocess** after a fix.

**SQS specifics** [SQS-DLQ; SQS-VIS]
- A redrive policy's **`maxReceiveCount`** sets how many receives before a message moves to the DLQ.
- The DLQ must be in the **same account and Region**.
- For standard queues, expiry is based on the **original enqueue time**, so set the **DLQ retention longer than the source queue's**.
- DLQ redrive moves messages back once the problem is fixed.
- The **visibility timeout defaults to 30 seconds** and can't exceed **12 hours** from first receive. A message not deleted in time becomes visible again.

**Acks and redelivery** [DDIA2 ch12 §Acknowledgments and redelivery, §Replaying old messages; FODE ch7 §Ordering and Multiple Delivery, §Replay]
- If the ack is lost, the message is delivered again. With load balancing, redelivery also **reorders** messages.
- So consumers must be idempotent (7.1).
- Log-based brokers (Kafka, Kinesis, Pub/Sub) keep messages and let you **replay** from an offset. RabbitMQ-style queues delete after consumption.

**Checkpointing** [CEDP ch4 §Checkpointing, §Retry Considerations]
- Save state periodically so you can resume from the last known point. Essential for streams; useful for batch, e.g. keep extracted source data so a failed transform doesn't re-extract.
- **Clean up checkpoints afterwards**: the author saw terabytes left behind by a DAG that checkpointed after every task.
- Retry only errors you **expect to clear** (connectivity), not ones that need a code change (missing table).
- Log every retry: repeated retries suggest under-provisioning.

```python
import json, os, tempfile
os.environ.update(AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing", AWS_DEFAULT_REGION="us-east-1")
import boto3
from moto import mock_aws

@mock_aws
def run():
    sqs = boto3.client("sqs")
    dlq_url = sqs.create_queue(QueueName="orders-dlq",
                               Attributes={"MessageRetentionPeriod": str(14 * 86400)})["QueueUrl"]
    dlq_arn = sqs.get_queue_attributes(QueueUrl=dlq_url, AttributeNames=["QueueArn"])["Attributes"]["QueueArn"]
    src_url = sqs.create_queue(QueueName="orders", Attributes={
        "MessageRetentionPeriod": str(4 * 86400),            # DLQ keeps messages longer
        "VisibilityTimeout": "0",                           # 0 only to make the test instant
        "RedrivePolicy": json.dumps({"deadLetterTargetArn": dlq_arn, "maxReceiveCount": "3"}),
    })["QueueUrl"]
    assert sqs.get_queue_attributes(QueueUrl=dlq_url, AttributeNames=["VisibilityTimeout"]) \
              ["Attributes"]["VisibilityTimeout"] == "30"     # documented default

    for body in ['{"id": 1}', "not-json", '{"id": 2}']:
        sqs.send_message(QueueUrl=src_url, MessageBody=body)

    processed = []
    for _ in range(6):                                       # poll loop
        for m in sqs.receive_message(QueueUrl=src_url, MaxNumberOfMessages=10).get("Messages", []):
            try:
                processed.append(json.loads(m["Body"])["id"])
            except json.JSONDecodeError:
                continue                                     # no delete -> redelivered -> DLQ
            sqs.delete_message(QueueUrl=src_url, ReceiptHandle=m["ReceiptHandle"])
    dead = sqs.receive_message(QueueUrl=dlq_url, MaxNumberOfMessages=10).get("Messages", [])
    return sorted(processed), [m["Body"] for m in dead]

ok, dead = run()
assert ok == [1, 2] and dead == ["not-json"]                 # poison message isolated

# durable checkpoint: atomic replace so a crash never leaves a half-written file
ckpt = os.path.join(tempfile.mkdtemp(), "orders.ckpt.json")
def save_checkpoint(state):
    tmp = ckpt + ".tmp"
    with open(tmp, "w") as f:
        json.dump(state, f); f.flush(); os.fsync(f.fileno())
    os.replace(tmp, ckpt)                                    # atomic on POSIX and Windows
def load_checkpoint():
    try:
        with open(ckpt) as f: return json.load(f)
    except FileNotFoundError:
        return {"offset": -1}

stream = list(range(10))
out = []
def consume(crash_at=None):
    pos = load_checkpoint()["offset"]
    for off in stream:
        if off <= pos: continue
        if off == crash_at: raise RuntimeError("worker died")
        out.append(off)
        save_checkpoint({"offset": off})
try:
    consume(crash_at=6)
except RuntimeError:
    pass
consume()                                                    # resume, no reprocessing
assert out == list(range(10))
os.remove(ckpt)                                              # clean up when done [CEDP]
```

## 7.5 Distributed locking, rate limiting and concurrency control

**Leases and zombies** [DDIA2 ch9 §Distributed Locks and Leases, §Fencing off zombies and delayed requests]
- A lease is a lock that expires. A client that pauses (GC, VM stall, network delay) can **wake up believing it still holds the lease** after someone else got it. DDIA2 calls such a client a **zombie**; HBase had this bug.
- Killing the old node (STONITH) doesn't protect against delayed requests.
- **Fencing tokens** do: the lock service returns a number that **increases on every grant**, and **storage rejects writes carrying a lower token** than one it has already seen. Kafka calls these epoch numbers; Chubby calls them sequencers.
- A new holder should write immediately, which fences off zombies.

**DynamoDB as a lock table** [DDB-COND]
- A conditional write with `attribute_not_exists(pk)` succeeds only if no item with that key exists.
- Conditional updates let you implement lease takeover plus token increment **atomically**.

**Rate limiting** [APIGW-THROTTLE; HPP3 ch9]
- AWS throttles with a **token bucket**: a steady-state rate refills it, and the **burst is the bucket's capacity**.
- Client-side, use the same algorithm, plus a semaphore to cap concurrency (5.4) and batched flushes against a database's throughput cap.

```python
import os, time
os.environ.update(AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing", AWS_DEFAULT_REGION="us-east-1")
import boto3
from botocore.exceptions import ClientError
from moto import mock_aws

@mock_aws
def run():
    ddb = boto3.client("dynamodb")
    ddb.create_table(TableName="locks", BillingMode="PAY_PER_REQUEST",
                     AttributeDefinitions=[{"AttributeName": "pk", "AttributeType": "S"}],
                     KeySchema=[{"AttributeName": "pk", "KeyType": "HASH"}])

    def acquire(resource, owner, now, ttl=30):
        """Take the lease if free or expired; returns a monotonically increasing fencing token."""
        try:
            r = ddb.update_item(
                TableName="locks", Key={"pk": {"S": resource}},
                UpdateExpression="SET #o = :me, expires_at = :exp ADD fence :one",
                ConditionExpression="attribute_not_exists(pk) OR expires_at < :now",
                ExpressionAttributeNames={"#o": "owner"},
                ExpressionAttributeValues={":me": {"S": owner}, ":exp": {"N": str(now + ttl)},
                                           ":now": {"N": str(now)}, ":one": {"N": "1"}},
                ReturnValues="ALL_NEW")
            return int(r["Attributes"]["fence"]["N"])
        except ClientError as e:
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return None
            raise

    t1 = acquire("orders-file", "worker-1", now=1000)
    assert t1 == 1
    assert acquire("orders-file", "worker-2", now=1010) is None      # still held
    t2 = acquire("orders-file", "worker-2", now=1031)                # worker-1 paused, lease expired
    assert t2 == 2

    # storage enforces fencing: highest token seen wins, zombies are rejected
    class Storage:
        def __init__(self): self.max_token, self.data = 0, []
        def write(self, token, value):
            if token < self.max_token:
                raise PermissionError(f"stale fencing token {token} < {self.max_token}")
            self.max_token = token
            self.data.append(value)
    s = Storage()
    s.write(t2, "from worker-2")
    try:
        s.write(t1, "from zombie worker-1")                          # woke up after the pause
    except PermissionError:
        pass
    assert s.data == ["from worker-2"]
run()

class TokenBucket:
    """rate tokens/sec refill, capacity = burst. Same model AWS uses to throttle."""
    def __init__(self, rate, burst, clock=time.monotonic):
        self.rate, self.cap, self.clock = rate, burst, clock
        self.tokens, self.t = float(burst), clock()
    def try_acquire(self, n=1):
        now = self.clock()
        self.tokens = min(self.cap, self.tokens + (now - self.t) * self.rate)
        self.t = now
        if self.tokens >= n:
            self.tokens -= n
            return True
        return False

fake = [0.0]
tb = TokenBucket(rate=10, burst=5, clock=lambda: fake[0])
assert sum(tb.try_acquire() for _ in range(8)) == 5        # burst drains the bucket
fake[0] += 0.3                                             # 0.3 s * 10/s = 3 tokens back
assert sum(tb.try_acquire() for _ in range(8)) == 3
fake[0] += 10                                              # refill caps at burst
assert sum(tb.try_acquire() for _ in range(8)) == 5
```

## 7.6 Data contracts, schema evolution and data quality gates

**Data contracts** [DPPR ch9 §Maintain Data Contracts, §Data Contracts, §Limits of Schema-on-Read]
- A data contract is a **written agreement** between the source-system owner and the ingesting team.
- It states **what** data, **how** (full or incremental), **how often**, and **who** the contacts are on both sides.
- Keep it somewhere easy to find, such as a Git repo, ideally as **machine-readable** config so CI can check it. DPPR's example is JSON.
- Schema-on-read postpones the schema problem rather than removing it.

**Compatibility rules** [DDIA2 ch5 §Schema evolution rules, §Modes of Dataflow]
- **Backward compatibility**: new readers can read old data. **Forward compatibility**: old readers can read new data.
- In Avro you may **add or remove only fields that have a default**:
  - Adding a field without a default breaks backward compatibility.
  - Removing one without a default breaks forward compatibility.
- Null must be allowed explicitly with a union type.
- Schema registries manage this on the wire. [FODE ch7 §Schema registries]

**Quality gates** [DPPR ch8 §Validate Early, Validate Often, §When to Halt a Pipeline, When to Warn and Continue, §Duplicate Records After Ingestion, §Unexpected Change in Row Count; CEDP ch4 §Validating Data Characteristics, §Schemas]
- Validate **early and often**: right after ingestion, not just at the end.
- Cheap checks catch most problems: shape and column count, types, nulls, duplicates, and row count compared with history.
- **Halt** when wrong data would mislead users. DPPR's rule: "**stale data is better than incorrect data**". **Warn** for informational drift.
- The pydantic model in [[01-native-features]] 1.10 is the record-level gate.

```python
import statistics

contract = {                                   # machine-readable contract (DPPR-style)
    "dataset": "orders", "source": "postgres.public.orders", "method": "incremental",
    "frequency": "hourly", "owner": "orders-team", "consumer": "data-eng",
    "schema": [
        {"name": "id", "type": "long"},
        {"name": "amount", "type": "double"},
        {"name": "currency", "type": "string", "default": "EUR"},
    ],
}

def compatibility(old, new):
    """Avro-style rules: only add/remove fields that carry a default."""
    o, n = {f["name"]: f for f in old}, {f["name"]: f for f in new}
    added, removed = n.keys() - o.keys(), o.keys() - n.keys()
    changed = {k for k in o.keys() & n.keys() if o[k]["type"] != n[k]["type"]}
    backward = not changed and all("default" in n[k] for k in added)
    forward = not changed and all("default" in o[k] for k in removed)
    return {"backward": backward, "forward": forward}

v1 = contract["schema"]
assert compatibility(v1, v1 + [{"name": "channel", "type": "string", "default": "web"}]) == \
       {"backward": True, "forward": True}                   # add with default: full
assert compatibility(v1, v1 + [{"name": "channel", "type": "string"}])["backward"] is False
assert compatibility(v1, [f for f in v1 if f["name"] != "amount"])["forward"] is False
assert compatibility(v1, [f for f in v1 if f["name"] != "currency"]) == \
       {"backward": True, "forward": True}                   # removing a defaulted field is fine

HALT, WARN = "halt", "warn"
def run_gates(rows, history_counts):
    results = []
    cols = {c["name"] for c in contract["schema"]}
    results.append(("columns match contract", HALT, all(set(r) <= cols and "id" in r for r in rows)))
    ids = [r["id"] for r in rows]
    results.append(("no duplicate ids", HALT, len(ids) == len(set(ids))))
    results.append(("amount not null", HALT, all(r.get("amount") is not None for r in rows)))
    mu, sd = statistics.mean(history_counts), statistics.pstdev(history_counts)
    results.append(("row count within 3 sd of history", WARN, abs(len(rows) - mu) <= 3 * sd))
    failed = [(name, level) for name, level, ok in results if not ok]
    if any(level == HALT for _, level in failed):
        raise RuntimeError(f"quality gate failed, keeping last good data: {failed}")
    return failed                                          # warnings to log / alert

good = [{"id": i, "amount": 1.0, "currency": "EUR"} for i in range(100)]
assert run_gates(good, history_counts=[98, 101, 99, 102, 100]) == []
assert run_gates(good[:60], [98, 101, 99, 102, 100]) == [("row count within 3 sd of history", WARN)]
try:
    run_gates(good + [good[0]], [98, 101, 99, 102, 100])   # duplicate -> halt
except RuntimeError as e:
    assert "no duplicate ids" in str(e)
```

## 7.7 Observability: structured logging, metrics, tracing and alerting

**Why monitor** [FODE ch2 §Observability and monitoring, §Incident response]
- "**Data is a silent killer**": bad data can sit in reports for months, and silent pipeline stalls get found by stakeholders before the data team.
- Monitor **both systems and data**.
- Incident response needs that observability plus blameless communication.

**What to track** [DPPR ch10 §Key Pipeline Metrics, §Logging and Ingesting Performance Data, §Performance Transparency]
- Validation tests run and their pass rate.
- DAG success rate.
- Runtime trends over weeks and months.
- Land these metrics in the warehouse and make them visible.

**Structured logs** [PY-LOGCOOK §Implementing structured logging, §Use of contextvars]
- The logging cookbook shows emitting **JSON** log events that programs can parse.
- `contextvars` give context-local storage for **both threads and asyncio**, a good place for a `run_id` that every log line should carry.

**Tracing** [OTEL-PY]
- OpenTelemetry **spans** model an operation and its nested sub-operations, created with `with tracer.start_as_current_span(...)` or a decorator.
- One trace per pipeline run, with a span per stage, shows where the time went.
- The example below uses only the stdlib, so the trace shape is shown without the OTel SDK.

```python
import contextvars, io, json, logging, time
from contextlib import contextmanager

run_id = contextvars.ContextVar("run_id", default="-")
span_stack = contextvars.ContextVar("span_stack", default=())

class JsonFormatter(logging.Formatter):
    def format(self, record):
        doc = {"ts": round(record.created, 3), "level": record.levelname, "logger": record.name,
               "msg": record.getMessage(), "run_id": run_id.get(),
               "span": "/".join(span_stack.get()) or None}
        doc.update(getattr(record, "fields", {}))
        return json.dumps(doc, default=str)

buf = io.StringIO()
h = logging.StreamHandler(buf); h.setFormatter(JsonFormatter())
log = logging.getLogger("pipeline.orders"); log.handlers[:] = [h]; log.setLevel(logging.INFO)
log.propagate = False

metrics = {}                                                  # stand-in for a metrics backend
def emit(name, value, **tags):
    metrics.setdefault(name, []).append((value, tags))

@contextmanager
def span(name):
    token = span_stack.set(span_stack.get() + (name,))
    t0 = time.perf_counter()
    try:
        yield
        emit("stage_seconds", time.perf_counter() - t0, stage=name, status="ok")
    except Exception:
        emit("stage_seconds", time.perf_counter() - t0, stage=name, status="error")
        log.exception("stage failed")
        raise
    finally:
        span_stack.reset(token)

run_id.set("orders-2026-12-21T02")
with span("run"):
    with span("extract"):
        log.info("extracted", extra={"fields": {"rows": 1200, "source": "pg.orders"}})
    with span("load"):
        log.info("loaded", extra={"fields": {"rows": 1198, "rejected": 2}})
emit("rows_rejected", 2, dataset="orders")

lines = [json.loads(l) for l in buf.getvalue().splitlines()]
assert [l["span"] for l in lines] == ["run/extract", "run/load"]
assert all(l["run_id"] == "orders-2026-12-21T02" for l in lines)
assert lines[1]["rejected"] == 2
assert {t["stage"] for _, t in metrics["stage_seconds"]} == {"extract", "load", "run"}

def alerts(m, max_reject_ratio=0.01, rows_in=1200):           # simple rule, page on breach
    rejected = sum(v for v, _ in m.get("rows_rejected", []))
    errors = [t for _, t in m["stage_seconds"] if t["status"] == "error"]
    out = []
    if rejected / rows_in > max_reject_ratio: out.append("reject ratio high")
    if errors: out.append(f"{len(errors)} stage error(s)")
    return out
assert alerts(metrics) == []
assert alerts(metrics, max_reject_ratio=0.001) == ["reject ratio high"]
```

## 7.8 Modularity, packaging (`pyproject.toml`, wheels), configuration management and CI/CD

**`pyproject.toml`** [PYPA-PYPROJECT]
- Always include a **`[build-system]`** table naming the build backend (Hatchling, setuptools, flit-core, PDM, ...).
- `[project]` holds the name, version, `requires-python`, `dependencies` and `optional-dependencies` (extras).
- `[project.scripts]` installs console commands.
- **`[dependency-groups]`** is for development needs like tests and linting.
- `[tool.*]` holds per-tool settings.

**Wheels** [PYPA-WHEEL]
- A wheel is a **ZIP archive** that installs by extraction, with no build step on the target.
- Its filename encodes compatibility: `{name}-{version}(-{build})?-{python}-{abi}-{platform}.whl`.
- Pure-Python packages produce **`py3-none-any`**. Ship the same tested wheel to Airflow workers, Glue jobs, Lambda layers and containers.

**Configuration** [DPPR ch4 §Don't Add Your Config Files to a Git Repo!; FODE ch2 §DataOps, §Automation]
- **Never commit credentials**: ignore config files in Git, or better, inject secrets at runtime (Secrets Manager or SSM; see [[02-boto3]] 2.6).
- Keep non-secret defaults in versioned config and override them per environment.
- DataOps automation mirrors DevOps: version control for environment, code and data; **CI/CD**; configuration as code.
- DataOps also adds data checks: quality, drift, metadata.

**Modularity.** Separate pure transforms (unit-testable, see 7.3) from I/O adapters and orchestration. Then CI can test transforms without cloud access, as every block in this knowledge base does with moto and local engines.

```python
import json, os, subprocess, sys, tempfile, tomllib, zipfile
from pathlib import Path

proj = Path(tempfile.mkdtemp()) / "orders_pipeline"
(proj / "src" / "orders_pipeline").mkdir(parents=True)
(proj / "pyproject.toml").write_text('''\
[build-system]
requires = ["setuptools>=68"]
build-backend = "setuptools.build_meta"

[project]
name = "orders-pipeline"
version = "1.4.0"
requires-python = ">=3.12"
dependencies = ["pandas>=2.2"]

[project.optional-dependencies]
snowflake = ["snowflake-connector-python[pandas]>=5.4"]

[project.scripts]
orders-run = "orders_pipeline.cli:main"

[dependency-groups]
test = ["pytest>=8", "moto[s3,sqs]>=5"]
''')
(proj / "src" / "orders_pipeline" / "__init__.py").write_text("")
(proj / "src" / "orders_pipeline" / "transform.py").write_text(
    "def cents(rows):\n    return [round(r * 100) for r in rows]\n")
(proj / "src" / "orders_pipeline" / "config.py").write_text('''\
import os, tomllib
DEFAULTS = {"batch_size": 500, "warehouse": "LOAD_WH", "env": "dev"}
def load(path=None, environ=os.environ):
    cfg = dict(DEFAULTS)
    if path:
        with open(path, "rb") as f:
            cfg.update(tomllib.load(f))
    for k in cfg:                                   # env vars win: ORDERS_BATCH_SIZE=...
        v = environ.get(f"ORDERS_{k.upper()}")
        if v is not None:
            cfg[k] = type(DEFAULTS[k])(v)
    if "password" in cfg:
        raise ValueError("secrets belong in a secret store, not config files")
    return cfg
''')
(proj / "src" / "orders_pipeline" / "cli.py").write_text(
    "def main():\n    print('ok')\n")

meta = tomllib.loads((proj / "pyproject.toml").read_text())
assert meta["build-system"]["build-backend"] == "setuptools.build_meta"
assert "test" in meta["dependency-groups"] and "snowflake" in meta["project"]["optional-dependencies"]

dist = proj / "dist"
r = subprocess.run([sys.executable, "-m", "pip", "wheel", "--no-deps", "--no-build-isolation",
                    "-q", "-w", str(dist), str(proj)], capture_output=True, text=True)
assert r.returncode == 0, r.stderr[-2000:]
wheel = next(dist.glob("*.whl"))
assert wheel.name == "orders_pipeline-1.4.0-py3-none-any.whl"      # pure Python: any platform
with zipfile.ZipFile(wheel) as z:                                     # a wheel is a zip
    names = z.namelist()
    assert "orders_pipeline/transform.py" in names
    ep = next(n for n in names if n.endswith("entry_points.txt"))
    assert "orders-run = orders_pipeline.cli:main" in z.read(ep).decode()
    md = z.read(next(n for n in names if n.endswith("METADATA"))).decode()
    assert "Requires-Python: >=3.12" in md and "Provides-Extra: snowflake" in md

sys.path.insert(0, str(proj / "src"))
from orders_pipeline import config, transform
assert transform.cents([1.25, 2.5]) == [125, 250]                     # unit-testable, no I/O
cfg_file = proj / "prod.toml"
cfg_file.write_text('env = "prod"\nwarehouse = "PROD_LOAD_WH"\n')
cfg = config.load(cfg_file, environ={"ORDERS_BATCH_SIZE": "2000"})
assert cfg == {"batch_size": 2000, "warehouse": "PROD_LOAD_WH", "env": "prod"}
bad = proj / "bad.toml"; bad.write_text('password = "hunter2"\n')
try:
    config.load(bad, environ={})
except ValueError:
    pass
```
