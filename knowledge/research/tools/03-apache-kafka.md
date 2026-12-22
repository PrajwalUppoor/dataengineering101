---
topic: "Apache Kafka"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. Code blocks run against librdkafka's built-in mock
  cluster (confluent-kafka 2.16, `test.mock.num.brokers`), so partitioning,
  consumer groups, commits and offset-reset behaviour are real client
  behaviour. The mock does NOT enforce transaction isolation or zombie fencing
  (we tested: an aborted record was still visible under read_committed), so
  transaction claims below are cited from the books only and not shown as
  verified. Broker-side features (replication, compaction, retention, KRaft)
  are cited, not executed.
sources:
  KTDG: "Gwen Shapira, Todd Palino, Rajini Sivaram & Krit Petty, Kafka: The Definitive Guide, 2nd ed. (O'Reilly, 2021). https://learning.oreilly.com/library/view/-/9781492043072/"
  KIA: "Anatoly Zelenin & Alexander Kropp, Apache Kafka in Action (Manning, 2025). https://learning.oreilly.com/library/view/-/9781633437593/"
version_note: >
  KTDG was written before Kafka 3.0, and some of its defaults are now out of
  date. Where KIA (2025) states a newer default, we use KIA and say so.
---

# Apache Kafka

Kafka is a partitioned, replicated log: producers append records and consumer groups read them by offset.

## 1. The model: a partitioned, replicated log

**Topics and partitions** [KIA §4.1–4.3; KTDG ch3 §Partitions]
- A **topic** is split into **partitions**. Each partition is an append-only, ordered log.
- Producers write records (key, value, headers). Consumers read by **offset**.
- **Order is guaranteed only within a partition.** [KTDG ch3 §Ordering Guarantees]
- **Same key → same partition**, which keeps per-key order. A null key spreads records across partitions.

**Changing the partition count** [KIA §6.1.3]
- Partitions can be **increased but never decreased**.
- Increasing them changes the key→partition mapping for new records, which breaks per-key ordering across the change. New partitions also start empty.

**Sizing** [KIA §6.1.2]
- Derive the partition count from the consumer parallelism you need.
- The book's example: 100 ms per message is 10 msg/s per consumer, so a 100 msg/s peak needs at least 10 consumers, and therefore at least 10 partitions.

```python
import warnings; warnings.filterwarnings("ignore")
from confluent_kafka import Producer

mock = Producer({"test.mock.num.brokers": 3, "log_level": 0})        # in-process 3-broker cluster
boot = ",".join(f"{b.host}:{b.port}" for b in mock.list_topics(timeout=5).brokers.values())

p = Producer({"bootstrap.servers": boot, "acks": "all", "enable.idempotence": True, "linger.ms": 5})
placed = {}
def on_delivery(err, msg):                       # async send: result arrives in a callback
    assert err is None, err
    placed.setdefault(msg.key().decode(), set()).add(msg.partition())

for i in range(30):
    p.produce("orders", key=f"cust-{i % 5}", value=f"order-{i}", on_delivery=on_delivery)
assert p.flush(10) == 0                          # 0 messages still queued
assert len(placed) == 5
assert all(len(parts) == 1 for parts in placed.values())   # every key always lands on ONE partition
```

## 2. Producers: durability, retries, ordering

**`acks`** [KTDG ch3 §acks; KIA §5.1.1, §5.1.3]
- `0`: don't wait for any reply. Fastest, but messages can be lost. This gives **at-most-once** delivery.
- `1`: the leader has written it. Lost if the leader dies before the followers copy it.
- `all`: every in-sync replica has it.

**Current default.** Since Kafka 3.0 the default is **`acks=all`**; before that it was `acks=1`. [KIA §5.1.1 note] KTDG still describes the older leader-only default. [KTDG ch3 §acks]

**Retries create duplicates.** A broker can persist a record, then the ACK gets lost. The producer retries, and the record is in the log twice. [KTDG ch3 §enable.idempotence; KIA §5.1.3]

**Idempotent producer** [KTDG ch8 §How Does the Idempotent Producer Work?, §Limitations of the Idempotent Producer; KIA §5.1.3]
- Each record carries a **producer ID and sequence number**. The broker drops duplicates and keeps order with up to **5 in-flight requests**.
- KIA: idempotence was off by default until 3.0 and costs almost nothing. Keep it on.
- **Limit:** it only removes duplicates from the producer's *own internal retries*. If your code calls `send()` twice with the same data, you still get two records. Rely on the client's retries rather than retrying in application code.

**Ordering trap.** Retries with more than 1 in-flight request and *no* idempotence can **reorder** batches. Idempotence fixes this. [KTDG ch3 §Ordering Guarantees]

**Throughput levers** [KTDG ch3 §linger.ms, §batch.size, §compression.type; KIA §6.2]
- `linger.ms` waits briefly to fill batches.
- `batch.size` sets the batch size.
- `compression.type` compresses batches.

## 3. Consumers and consumer groups

**Consumer groups** [KTDG ch4 §Consumers and Consumer Groups]
- Consumers sharing a `group.id` **split the partitions** between them.
- **More consumers than partitions means the extras sit idle.** This is why the partition count caps your parallelism.
- Different groups each get **all** the data independently.

**Rebalances** [KTDG ch4 §Consumer Groups and Partition Rebalance, §Static Group Membership]
- **Eager**: every consumer gives up all partitions, a stop-the-world pause.
- **Cooperative / incremental**: only the partitions that move are paused.
- **Static membership** (`group.instance.id`) lets a restarting consumer reclaim its partitions without a rebalance, as long as it returns within the session timeout.

**Liveness and starting position** [KTDG ch4 §max.poll.interval.ms, §auto.offset.reset]
- `max.poll.interval.ms` catches a consumer whose heartbeat thread is alive but whose processing loop is stuck.
- `auto.offset.reset` decides where a group **with no committed offset** starts. The default is `latest` (only new records); `earliest` reads from the beginning.

```python
import time, warnings; warnings.filterwarnings("ignore")
from confluent_kafka import Consumer, Producer

mock = Producer({"test.mock.num.brokers": 3, "log_level": 0})
boot = ",".join(f"{b.host}:{b.port}" for b in mock.list_topics(timeout=5).brokers.values())
p = Producer({"bootstrap.servers": boot})
for i in range(8):
    p.produce("clicks", key=str(i), value="v")
p.flush(10)
n_partitions = len(p.list_topics("clicks", timeout=5).topics["clicks"].partitions)

group = [Consumer({"bootstrap.servers": boot, "group.id": "scale", "auto.offset.reset": "earliest",
                   "partition.assignment.strategy": "cooperative-sticky"}) for _ in range(n_partitions + 1)]
for c in group:
    c.subscribe(["clicks"])
deadline = time.time() + 25
while time.time() < deadline:
    for c in group:
        c.poll(0.1)
    sizes = sorted(len(c.assignment()) for c in group)
    if sum(sizes) == n_partitions and sizes[-1] == 1:
        break
for c in group:
    c.close()
assert sizes == [0] + [1] * n_partitions        # one consumer more than partitions -> it is idle

fresh = Consumer({"bootstrap.servers": boot, "group.id": "new-group"})   # no auto.offset.reset given
fresh.subscribe(["clicks"])
old = 0; deadline = time.time() + 6
while time.time() < deadline:
    m = fresh.poll(0.5)
    old += bool(m and not m.error())
fresh.close()
assert old == 0                                  # default 'latest': existing records are skipped
```

## 4. Offsets, commits and delivery semantics

**Commit after processing** [KTDG ch4 §Commits and Offsets; KTDG ch7 §Always commit offsets after messages were processed, §Commit frequency is a trade-off]
- Commit an offset **after** the record is processed. That gives **at-least-once**: a crash between processing and commit means reprocessing, not loss.
- Committing more often means fewer duplicates after a crash but more overhead. All of a group's commits go to one broker.

**Exactly-once into a database** [KTDG ch8 §Reading from a Kafka topic and writing to a database]
- Kafka transactions **can't** cover an external database.
- Store the **offsets in the database**, in the same transaction as the results. On restart, seek to the stored offset.

```python
import sqlite3, time, warnings; warnings.filterwarnings("ignore")
from confluent_kafka import Consumer, Producer, TopicPartition

mock = Producer({"test.mock.num.brokers": 1, "log_level": 0})
boot = ",".join(f"{b.host}:{b.port}" for b in mock.list_topics(timeout=5).brokers.values())
p = Producer({"bootstrap.servers": boot})
for i in range(10):
    p.produce("payments", value=str(i), partition=0)
p.flush(10)

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE totals (id INTEGER PRIMARY KEY, amount INTEGER)")
db.execute("CREATE TABLE offsets (topic TEXT, part INTEGER, next_offset INTEGER, PRIMARY KEY (topic, part))")
db.execute("INSERT INTO totals VALUES (1, 0)")

def run(max_records):
    row = db.execute("SELECT next_offset FROM offsets WHERE topic='payments' AND part=0").fetchone()
    start = row[0] if row else 0
    c = Consumer({"bootstrap.servers": boot, "group.id": "sink", "enable.auto.commit": False})
    c.assign([TopicPartition("payments", 0, start)])      # position comes from OUR database
    done, deadline = 0, time.time() + 10
    while done < max_records and time.time() < deadline:
        m = c.poll(0.5)
        if m is None or m.error():
            continue
        with db:                                           # result + offset in ONE transaction
            db.execute("UPDATE totals SET amount = amount + ? WHERE id = 1", (int(m.value()),))
            db.execute("INSERT INTO offsets VALUES ('payments', 0, ?) ON CONFLICT DO UPDATE "
                       "SET next_offset = excluded.next_offset", (m.offset() + 1,))
        done += 1
    c.close()

run(max_records=4)                    # "crash" after 4 records
run(max_records=100)                  # restart resumes at offset 4: no double counting
assert db.execute("SELECT amount FROM totals").fetchone()[0] == sum(range(10))
assert db.execute("SELECT next_offset FROM offsets").fetchone()[0] == 10
```

**Commits and restarts within a group.** Committed offsets live in the cluster. A restarted member of the **same group** continues from them and re-reads nothing that was committed. Verified in the mock below.

```python
import time, warnings; warnings.filterwarnings("ignore")
from confluent_kafka import Consumer, Producer

mock = Producer({"test.mock.num.brokers": 3, "log_level": 0})
boot = ",".join(f"{b.host}:{b.port}" for b in mock.list_topics(timeout=5).brokers.values())
p = Producer({"bootstrap.servers": boot})
for i in range(12):
    p.produce("orders", key=str(i), value=str(i))
p.flush(10)
cfg = {"bootstrap.servers": boot, "group.id": "billing", "auto.offset.reset": "earliest",
       "enable.auto.commit": False}

c1 = Consumer(cfg); c1.subscribe(["orders"]); seen = []; deadline = time.time() + 20
while len(seen) < 12 and time.time() < deadline:
    m = c1.poll(0.5)
    if m is None or m.error():
        continue
    seen.append(m.value())                      # "process"
    c1.commit(message=m, asynchronous=False)    # then commit (at-least-once)
c1.close()
assert len(seen) == 12

c2 = Consumer(cfg); c2.subscribe(["orders"]); again = 0; deadline = time.time() + 6
while time.time() < deadline:
    m = c2.poll(0.5)
    again += bool(m and not m.error())
c2.close()
assert again == 0                               # same group resumes after its committed offsets
```

## 5. Transactions and exactly-once (cited, not verified here)

**Transactions** [KTDG ch8 §Transactions, §How Do Transactions Guarantee Exactly-Once?, §Transactional IDs and Fencing; KIA §5.2]
- They make "consume → process → produce" atomic. Output records **and** consumer offsets commit together, or not at all.
- **Fencing:** a `transactional.id` must stay the same for one app instance across restarts and differ between instances. A new producer with the same ID fences off the old "zombie" instance.
- Consumers see only committed transactional data with `isolation.level=read_committed`. The default, `read_uncommitted`, also returns records from open or aborted transactions.

**What transactions don't solve** [KTDG ch8 §What Problems Aren't Solved by Transactions?]
- Side effects outside Kafka, such as emails or API calls.
- Writes to external databases (see §4).
- Copying data between clusters.

**In these tests.** The librdkafka mock cluster accepted transactional calls but didn't hide aborted records or fence a zombie producer. Test this against a real broker, e.g. a container.

## 6. Brokers: replication and reliability settings

**Replication** [KTDG ch7 §Replication, §Replication Factor, §Minimum In-Sync Replicas, §Unclean Leader Election; KIA §5.1.2, §5.3]
- Each partition has a **leader** and followers. **In-sync replicas (ISR)** are the followers that are caught up.
- A record is "committed" once every ISR has it.

**`min.insync.replicas`**
- Used together with `acks=all`.
- Example: replication factor 3 with `min.insync.replicas=2`. Writes are **refused** when fewer than 2 replicas are in sync. That trades availability for durability.

**`unclean.leader.election.enable`** (default **false**)
- Stops an out-of-sync replica from becoming leader, which would lose committed data.
- Turning it on favours availability over consistency.

**Common reliable setup.** RF=3, `min.insync.replicas=2`, `acks=all`, idempotence on, and commits only after processing. [KTDG ch7 §Using Producers in a Reliable System, §Using Consumers in a Reliable System]

## 7. Cleanup: retention, compaction, tombstones, tiered storage

**Retention** [KIA §10.3.1]
- Deletes whole **segments**.
- `retention.ms` defaults to **7 days**, measured against the newest message in the segment.
- `retention.bytes` defaults to **-1**, meaning disabled.

**Compaction** [KIA §10.4; KTDG ch6 §Compaction]
- Keeps at least the **latest value per key**. Good for changelog or "current state" topics.

**Tombstones** [KIA §10.4.3]
- A record with a **null value** deletes its key during compaction.
- The tombstone itself is removed later: `delete.retention.ms` defaults to **1 day**, which gives consumers time to see the delete.

**Tiered storage.** Moves older segments to cheaper remote storage, so retention isn't limited by broker disks. KTDG describes it as still being planned. [KTDG ch6 §Tiered Storage]

## 8. Cluster metadata: ZooKeeper → KRaft

**KRaft** [KTDG ch6 §KRaft: Kafka's New Raft-Based Controller; KIA ch7 §7.1–7.3]
- Kafka replaced ZooKeeper with **KRaft**, a Raft-based controller quorum.
- **Why:** ZooKeeper-era metadata could become inconsistent between the controller, brokers and ZooKeeper. Controller restarts were also slow on large clusters.

**Migration**
- **ZooKeeper support is removed in Kafka 4.**
- Migration runs without downtime, in this order:
  1. Upgrade to the last ZooKeeper-capable version.
  2. Migrate to a **dedicated** KRaft controller cluster.
  3. Upgrade again.

## 9. Pipelines and governance

**Kafka Connect** [KTDG ch9 §Kafka Connect, §Change Data Capture and Debezium Project, §Error Handling and Dead Letter Queues, §Single Message Transformations]
- Runs source and sink connectors with workers, converters and managed offsets.
- **CDC** from database transaction logs (e.g. **Debezium**) is more accurate and efficient than JDBC polling on timestamps or incrementing keys.
- Sink connectors can send bad records to a **dead letter queue** topic via `errors.tolerance`.

**Schemas and compatibility** [KIA §13.1]
- Compatibility levels are judged from the **consumer's** side:
  - **Backward**: new consumers can read old data. Upgrade consumers first.
  - **Forward**: old consumers can read new data.
  - **Full**: both.
  - Each level also has a **transitive** variant covering all versions, not just the adjacent one.
- A **schema registry** stores the versions and enforces the chosen level.

**Security and quotas** [KIA §13.2–13.3]
- TLS in transit, SASL authentication, ACL authorization.
- Quotas protect the cluster from overload.
