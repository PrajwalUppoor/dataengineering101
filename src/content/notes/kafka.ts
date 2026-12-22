import type { Module } from '../types'
import { KAFKA_OFFSETS, KAFKA_COMPACTION } from './engine-labs'

export const kafka: Module = {
    num: 31,
    slug: 'apache-kafka',
    title: 'Apache Kafka',
    file: 'research/tools/03-apache-kafka.md',
    books: ['Gwen Shapira, Todd Palino, Rajini Sivaram & Krit Petty, Kafka: The Definitive Guide, 2nd ed. (O\'Reilly, 2021)', 'Anatoly Zelenin & Alexander Kropp, Apache Kafka in Action (Manning, 2025)'],
    summary: 'Kafka is a partitioned, replicated log: producers append records and consumer groups read them by offset.',
    minutes: 15,
    sections: [
      {
        heading: 'Topics, partitions and keys',
        cite: 'KTDG ch3 §Ordering Guarantees',
        viz: 'kafka-partitions',
        points: [
          'A topic is split into partitions. Each partition is an append-only, ordered log.',
          'Producers write records (key, value, headers). Consumers read by offset.',
          'Order is guaranteed only within a partition.',
          'Same key → same partition, which keeps per-key order. A null key spreads records across partitions.',
          'Partitions can be increased but never decreased.',
          'Increasing them changes the key→partition mapping for new records, which breaks per-key ordering across the change.',
        ],
      },
      {
        heading: 'Sizing partitions',
        cite: 'KIA §6.1.2',
        points: [
          'Derive the partition count from the consumer parallelism you need.',
          "The book's example: 100 ms per message is 10 msg/s per consumer, so a 100 msg/s peak needs at least 10 consumers, and therefore at least 10 partitions.",
        ],
        callout: 'More consumers than partitions means the extras sit idle.',
      },
      {
        heading: 'Producers: acks, retries and idempotence',
        cite: 'KIA §5.1.3',
        points: [
          'Since Kafka 3.0 the default is acks=all; before that it was acks=1.',
          'A broker can persist a record, then the ACK gets lost. The producer retries, and the record is in the log twice.',
          'Each record carries a producer ID and sequence number. The broker drops duplicates and keeps order with up to 5 in-flight requests.',
          "it only removes duplicates from the producer's own internal retries.",
          'Retries with more than 1 in-flight request and no idempotence can reorder batches. Idempotence fixes this.',
        ],
        table: {
          head: ['acks', 'Meaning'],
          rows: [
            ['0', "don't wait for any reply. Fastest, but messages can be lost."],
            ['1', 'the leader has written it. Lost if the leader dies before the followers copy it.'],
            ['all', 'every in-sync replica has it.'],
          ],
        },
      },
      {
        heading: 'Consumer groups and rebalances',
        cite: 'KTDG ch4 §Consumers and Consumer Groups',
        viz: 'kafka-groups',
        points: [
          'Consumers sharing a group.id split the partitions between them.',
          'More consumers than partitions means the extras sit idle. This is why the partition count caps your parallelism.',
          'Different groups each get all the data independently.',
        ],
        exercise: {
          kind: 'match',
          prompt: 'Match each rebalance style to what happens.',
          pairs: [
            { left: 'Eager', right: 'every consumer gives up all partitions, a stop-the-world pause.' },
            { left: 'Cooperative / incremental', right: 'only the partitions that move are paused.' },
            { left: 'Static membership', right: 'lets a restarting consumer reclaim its partitions without a rebalance, as long as it returns within the session timeout.' },
          ],
        },
      },
      {
        heading: 'Offsets and delivery semantics',
        pylab: KAFKA_OFFSETS,
        cite: 'KTDG ch4 §Commits and Offsets',
        viz: 'kafka-offsets',
        points: [
          'auto.offset.reset decides where a group with no committed offset starts. The default is latest (only new records); earliest reads from the beginning.',
          'Commit an offset after the record is processed. That gives at-least-once: a crash between processing and commit means reprocessing, not loss.',
          'Committing more often means fewer duplicates after a crash but more overhead.',
          "Kafka transactions can't cover an external database.",
          'Store the offsets in the database, in the same transaction as the results. On restart, seek to the stored offset.',
        ],
      },
      {
        heading: 'Transactions (cited, not tested)',
        cite: "KTDG ch8 §What Problems Aren't Solved by Transactions?",
        points: [
          'Output records and consumer offsets commit together, or not at all.',
          'Consumers see only committed transactional data with isolation.level=read_committed.',
          "The librdkafka mock cluster accepted transactional calls but didn't hide aborted records or fence a zombie producer.",
        ],
        exercise: {
          kind: 'sort',
          prompt: 'Does a Kafka transaction solve it?',
          buckets: ['Solved', 'Not solved'],
          items: [
            { text: 'Output records and consumer offsets commit together, or not at all.', bucket: 0 },
            { text: 'A new producer with the same ID fences off the old "zombie" instance.', bucket: 0 },
            { text: 'Side effects outside Kafka, such as emails or API calls.', bucket: 1 },
            { text: 'Writes to external databases', bucket: 1 },
            { text: 'Copying data between clusters.', bucket: 1 },
          ],
        },
      },
      {
        heading: 'Reliability and retention',
        pylab: KAFKA_COMPACTION,
        cite: 'KTDG ch7 §Using Producers in a Reliable System',
        points: [
          'A record is "committed" once every ISR has it.',
          'Example: replication factor 3 with min.insync.replicas=2. Writes are refused when fewer than 2 replicas are in sync. That trades availability for durability.',
          'Common reliable setup. RF=3, min.insync.replicas=2, acks=all, idempotence on, and commits only after processing.',
          'Keeps at least the latest value per key. Good for changelog or "current state" topics.',
          'A record with a null value deletes its key during compaction.',
        ],
        table: {
          head: ['Setting', 'Default'],
          rows: [
            ['retention.ms', '7 days'],
            ['retention.bytes', '-1, meaning disabled'],
            ['delete.retention.ms', '1 day'],
            ['unclean.leader.election.enable', 'false'],
          ],
        },
      },
    {
      "heading": "Cluster metadata: ZooKeeper to KRaft",
      "cite": "KTDG ch6 §KRaft",
      "points": [
        "Kafka replaced ZooKeeper with KRaft, a Raft-based controller quorum.",
        "ZooKeeper-era metadata could become inconsistent between the controller, brokers and ZooKeeper.",
        "Controller restarts were also slow on large clusters.",
        "ZooKeeper support is removed in Kafka 4.",
        "Upgrade to the last ZooKeeper-capable version.",
        "Migrate to a dedicated KRaft controller cluster."
      ]
    },
    {
      "heading": "Pipelines and governance",
      "cite": "KTDG ch9 §Kafka Connect",
      "points": [
        "Runs source and sink connectors with workers, converters and managed offsets.",
        "CDC from database transaction logs (e.g. Debezium) is more accurate and efficient than JDBC polling on timestamps or incrementing keys.",
        "Sink connectors can send bad records to a dead letter queue topic via errors.tolerance.",
        "Backward: new consumers can read old data. Upgrade consumers first.",
        "Forward: old consumers can read new data.",
        "A schema registry stores the versions and enforces the chosen level.",
        "TLS in transit, SASL authentication, ACL authorization.",
        "Quotas protect the cluster from overload."
      ]
    },
    ],
    flashcards: [
      { front: 'Where is ordering guaranteed in Kafka?', back: 'Order is guaranteed only within a partition.' },
      { front: 'What happens to a consumer beyond the partition count?', back: 'More consumers than partitions means the extras sit idle.' },
      { front: 'Why can retries create duplicates?', back: 'A broker can persist a record, then the ACK gets lost. The producer retries, and the record is in the log twice.' },
      { front: 'What does committing after processing give you?', back: 'That gives at-least-once: a crash between processing and commit means reprocessing, not loss.' },
      { front: 'Exactly-once into a database: how?', back: 'Store the offsets in the database, in the same transaction as the results.' },
      { front: 'What is the producer acks default since Kafka 3.0?', back: 'Since Kafka 3.0 the default is acks=all; before that it was acks=1.' },
      { front: 'What does a tombstone do?', back: 'A record with a null value deletes its key during compaction.' },
    ],
    quiz: [
      {
        q: 'A topic has 4 partitions and a group has 6 consumers. What happens?',
        options: ['Kafka adds 2 partitions', 'More consumers than partitions means the extras sit idle.', 'Each partition is read twice', 'The group refuses to start'],
        answer: 1,
        evidence: 'More consumers than partitions means the extras sit idle. This is why the partition count caps your parallelism.',
      },
      {
        q: 'A new group has no committed offset and sets nothing. Where does it start?',
        options: ['latest', 'earliest', 'offset 0 of partition 0 only', 'the last committed offset of another group'],
        answer: 0,
        evidence: 'The default is latest (only new records); earliest reads from the beginning.',
      },
      {
        q: 'What can partitions do over a topic\'s life?',
        options: ['shrink and grow freely', 'never change', 'only shrink', 'Partitions can be increased but never decreased.'],
        answer: 3,
        evidence: 'Partitions can be increased but never decreased.',
      },
      {
        q: 'What does the idempotent producer NOT protect against?',
        options: ['broker-side duplicates from its own retries', 'reordering with 5 in-flight requests', "your code calls send() twice with the same data", 'lost ACKs'],
        answer: 2,
        evidence: "it only removes duplicates from the producer's own internal retries.",
      },
    ],
    reels: [
      { hook: 'Keys keep order', lines: ['Order is guaranteed only within a partition.', 'Same key → same partition, which keeps per-key order.', 'A null key spreads records across partitions.'] },
      { hook: 'Commit after you process', lines: ['Commit an offset after the record is processed.', 'a crash between processing and commit means reprocessing, not loss.', 'Committing more often means fewer duplicates after a crash but more overhead.'] },
    ],
  }
