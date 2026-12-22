import type { Module } from '../types'

export const pyBoto3: Module = {
  num: 43,
  slug: 'python-boto3',
  title: 'Python: boto3',
  file: 'research/python/02-boto3.md',
  books: ["Sev Leonard, Cost-Effective Data Pipelines (O'Reilly, 2023), ch4"],
  summary: 'Boto3 is the AWS SDK for Python: clients and sessions, paginators and waiters, S3 transfers, STS credentials, secrets, queues and events, Lambda invocation and retry configuration.',
  minutes: 16,
  sections: [
    {
      heading: 'Clients, resources and sessions',
      cite: 'B3-SESSION §Multithreading or multiprocessing with sessions; B3-CLIENTS §Multithreading or multiprocessing with clients',
      points: [
        'Clients are the low-level interface. Their methods map almost one-to-one to service API operations, every operation is supported, and they are generated at runtime from JSON service definitions.',
        'responses are plain dicts that may leave out keys, so read them with .get().',
        'The SDK team has stopped adding features to resources. Existing ones keep working, but newer service features only reach clients. Default to clients in new code.',
        'Sessions and resources are not thread-safe. Create one per thread or process.',
        'Clients are generally thread-safe, but never share a client across processes: responses can come back in the wrong order.',
        'Create clients from your own Session first, then share the client between threads.',
      ],
    },
    {
      heading: 'Paginators and waiters',
      cite: 'B3-CLIENTS §Waiters',
      viz: 'b3-paginate',
      points: [
        'List APIs return results in pages (for example, S3 ListObjectsV2 returns at most 1,000 keys per call).',
        'client.get_paginator(op).paginate(**params) returns an iterable of pages and handles the continuation tokens for you.',
        'PaginationConfig accepts MaxItems (cap on total items), PageSize (a hint; services may return more or fewer) and StartingToken (resume a previous run).',
        'Filters such as Prefix run on the server; .search("JMESPath") filters on the client across pages.',
        'Waiters call a describe or head operation repeatedly until a resource reaches the wanted state, or raise if it reaches a failure state or runs out of attempts.',
      ],
      pylab: {
        title: 'Follow the continuation token',
        task: 'list_objects_v2 returns at most 1,000 keys per call. The starting code reads only the first page. Loop until IsTruncated is false, passing NextContinuationToken back, and print the page count and total keys.',
        setup: `KEYS = [f"orders/p{i:05d}.json" for i in range(2500)]
def list_objects_v2(Bucket, Prefix="", ContinuationToken=None):
    start = int(ContinuationToken or 0)
    page = [k for k in KEYS if k.startswith(Prefix)][start:start + 1000]
    more = start + 1000 < len(KEYS)
    resp = {"Contents": [{"Key": k} for k in page], "IsTruncated": more}
    if more:
        resp["NextContinuationToken"] = str(start + 1000)
    return resp`,
        start: `pages, keys = 0, []
resp = list_objects_v2(Bucket="lake", Prefix="orders/")
pages += 1
keys += [o["Key"] for o in resp.get("Contents", [])]
print(pages, len(keys))`,
        solution: `pages, keys, token = 0, [], None
while True:
    kwargs = {"ContinuationToken": token} if token else {}
    resp = list_objects_v2(Bucket="lake", Prefix="orders/", **kwargs)
    pages += 1
    keys += [o["Key"] for o in resp.get("Contents", [])]
    if not resp["IsTruncated"]:
        break
    token = resp["NextContinuationToken"]
print(pages, len(keys))`,
        expect: '3 2500',
      },
    },
    {
      heading: 'S3 transfers',
      cite: 'S3-LIMITS; S3-MPU',
      viz: 'b3-multipart',
      points: [
        'upload_file and upload_fileobj split large objects into parts automatically and upload them in parallel; upload_fileobj needs a file opened in binary mode.',
        'Defaults are an 8 MiB threshold, 8 MiB parts and 10 threads (verified).',
        'Up to 10,000 parts, numbered 1–10,000.',
        'Each part is 5 MiB to 5 GiB, except the last, which can be any size.',
        'Maximum object size is 48.8 TiB. The current docs give this figure; older material says 5 TiB.',
        'Incomplete multipart uploads keep their parts, and you pay storage for them, until aborted. Add a lifecycle rule with AbortIncompleteMultipartUpload.',
        'get_object(Range="bytes=a-b") fetches only part of an object.',
        'This is how Parquet readers fetch just the footer and the columns they need.',
        "Presigned URLs give someone without AWS credentials time-limited access using the signer's permissions (ExpiresIn seconds).",
      ],
      pylab: {
        title: 'Pick a part size',
        task: 'S3 allows at most 10,000 parts, each at least 5 MiB (except the last). Write part_size_mib(object_mib): the smallest whole number of MiB, at least 8 (the boto3 default), that fits the object in 10,000 parts. Print it for a 1 GiB, a 100 GiB and a 1 TiB object.',
        setup: `import math
sizes_mib = [1024, 100 * 1024, 1024 * 1024]`,
        start: `def part_size_mib(object_mib):
    return 8

for s in sizes_mib:
    p = part_size_mib(s)
    print(p, math.ceil(s / p))`,
        solution: `def part_size_mib(object_mib):
    return max(8, math.ceil(object_mib / 10_000))

for s in sizes_mib:
    p = part_size_mib(s)
    print(p, math.ceil(s / p))`,
        expect: `8 128
11 9310
105 9987`,
      },
    },
    {
      heading: 'Credentials and AssumeRole',
      cite: 'STS §AssumeRole',
      points: [
        'Boto3 checks these places in order and stops at the first that has credentials',
        'DurationSeconds can be 900 s (15 min) up to the role\'s maximum session duration, which is set between 1 and 12 hours. Asking for more than that maximum fails.',
        'Role chaining (assuming a role from a role session) is capped at 1 hour.',
        'ExternalId guards against the "confused deputy" problem when a third party assumes roles in its customers\' accounts.',
        'The pipeline assumes that role and builds a new session from the temporary credentials.',
        'Every API call costs money and adds latency, so AWS provides a Python client-side cache (aws-secretsmanager-caching, SecretCache) with LRU eviction.',
        "Load config and secrets once per process, cache them with a TTL, and don't log them.",
      ],
      exercise: {
        kind: 'order',
        prompt: 'Put the first places boto3 looks for credentials in order.',
        steps: ['Arguments passed to client().', 'Arguments passed to Session().', 'Environment variables.', 'The assume-role provider.'],
      },
    },
    {
      heading: 'Queues, topics and events',
      cite: 'SQS-VIS; SQS-POLL; SQS-DLQ; SQS-BATCH',
      viz: 'b3-sqs',
      points: [
        "A received message stays in the queue and is only hidden for the visibility timeout (30 s by default). If the consumer doesn't delete it in time, it becomes visible again and is redelivered.",
        'Standard queues are at-least-once, so consumers must be idempotent.',
        'Long polling (WaitTimeSeconds up to 20) cuts down empty and false-empty responses, which lowers cost.',
        'A dead-letter queue gets a message after maxReceiveCount failed receives (redrive policy).',
        'The response lists Successful and Failed separately, so always check Failed: a batch call can partly fail and still return HTTP 200.',
        "The response's FailedEntryCount and per-entry ErrorCode must be checked, just like SQS batches",
        'For STANDARD workflows it is idempotent on the execution name',
      ],
      pylab: {
        title: 'A batch that partly failed',
        task: 'send_message_batch returned HTTP 200, but two entries failed. Resend only the failed entries (up to 3 attempts in total) and print the ids that were finally sent, sorted.',
        setup: `attempts = {}
def send_message_batch(QueueUrl, Entries):
    ok, failed = [], []
    for e in Entries:
        attempts[e["Id"]] = attempts.get(e["Id"], 0) + 1
        if e["Id"] in {"2", "4"} and attempts[e["Id"]] == 1:
            failed.append({"Id": e["Id"], "Code": "InternalError", "SenderFault": False})
        else:
            ok.append({"Id": e["Id"]})
    return {"Successful": ok, "Failed": failed, "ResponseMetadata": {"HTTPStatusCode": 200}}
entries = [{"Id": str(i), "MessageBody": f"order {i}"} for i in range(1, 6)]`,
        start: `resp = send_message_batch(QueueUrl="q", Entries=entries)
if resp["ResponseMetadata"]["HTTPStatusCode"] == 200:
    print(sorted(e["Id"] for e in entries))`,
        solution: `sent, pending = set(), entries
for _ in range(3):
    resp = send_message_batch(QueueUrl="q", Entries=pending)
    sent |= {s["Id"] for s in resp["Successful"]}
    failed = {f["Id"] for f in resp["Failed"]}
    pending = [e for e in pending if e["Id"] in failed]
    if not pending:
        break
print(sorted(sent), "resent:", sorted(i for i, n in attempts.items() if n > 1))`,
        expect: `['1', '2', '3', '4', '5'] resent: ['2', '4']`,
      },
    },
    {
      heading: 'Lambda invocation',
      cite: 'LAMBDA-INVOKE §Invoke',
      points: [
        'A function error still returns HTTP 200. The failure shows up in the FunctionError field (X-Amz-Function-Error), and the payload holds the error details. Check this field, not just the status code.',
        'Lambda extracts them into /opt, and native runtimes put /opt subfolders on their search paths (Python looks in /opt/python). A function can use up to 5 layers.',
      ],
      exercise: {
        kind: 'match',
        prompt: 'Match each InvocationType to its behaviour.',
        pairs: [
          { left: 'RequestResponse', right: 'synchronous: payloads up to 6 MB, and you get the function\'s response.' },
          { left: 'Event', right: 'asynchronous: payloads up to 1 MB. Lambda queues the event and replies at once (status 202).' },
          { left: 'DryRun', right: 'only checks parameters and permissions (status 204).' },
        ],
      },
    },
    {
      heading: 'Retries and errors',
      cite: 'B3-RETRY §Available retry modes, §Available configuration options',
      points: [
        'standard is now the default (verified',
        'It makes 3 total attempts (4 for DynamoDB) and includes circuit breaking during outages.',
        'adaptive (experimental) adds client-side rate limiting with a token bucket that adjusts to throttling responses.',
        'In ~/.aws/config or the AWS_MAX_ATTEMPTS variable, max_attempts counts total requests. In a Config object it counts retries only, excluding the first request.',
        'total_max_attempts, which exists only in Config, always means total requests, so prefer it.',
        'AWS service errors arrive as botocore.exceptions.ClientError.',
        'Let botocore handle low-level throttling and 5xx errors.',
      ],
    },
    {
      "heading": "Glue Data Catalog and Python shell jobs",
      "cite": "GLUE-PYSHELL §Limitations",
      "points": [
        "Crawlers scan data stores and create or update tables (schemas) in the Glue Data Catalog.",
        "ETL jobs then use those catalog tables as sources and targets.",
        "Python shell jobs run plain Python 3 scripts with no Spark, suited to light tasks such as calling APIs, running SQL or moving small files.",
        "Limitations: no job bookmarks",
        "start_crawler and get_crawler (poll State until READY)",
        "job arguments use a -- prefix",
        "Catalog reads such as get_tables are paginated."
      ]
    },
  ],
  flashcards: [
    { front: 'Clients or resources for new code?', back: 'Default to clients in new code.' },
    { front: 'Can you share a boto3 client between processes?', back: 'never share a client across processes: responses can come back in the wrong order.' },
    { front: 'How many keys does ListObjectsV2 return per call?', back: 'at most 1,000 keys per call' },
    { front: 'What are the S3 multipart part limits?', back: 'Each part is 5 MiB to 5 GiB, except the last, which can be any size.' },
    { front: 'What happens to an incomplete multipart upload?', back: 'Incomplete multipart uploads keep their parts, and you pay storage for them, until aborted.' },
    { front: 'How long can role chaining last?', back: 'Role chaining (assuming a role from a role session) is capped at 1 hour.' },
    { front: 'Why must SQS consumers be idempotent?', back: 'Standard queues are at-least-once, so consumers must be idempotent.' },
    { front: 'What does max_attempts count in a Config object?', back: 'In a Config object it counts retries only, excluding the first request.' },
  ],
  quiz: [
    {
      q: 'send_message_batch returns HTTP 200. Are all your messages sent?',
      options: ['Yes, 200 means success', 'a batch call can partly fail and still return HTTP 200', 'Only if WaitTimeSeconds was 20', 'Only for FIFO queues'],
      answer: 1,
      evidence: 'The response lists Successful and Failed separately, so always check Failed: a batch call can partly fail and still return HTTP 200.',
    },
    {
      q: 'A Lambda function raised an exception during a synchronous invoke. What status code does invoke return?',
      options: ['500', '202', '204', 'A function error still returns HTTP 200.'],
      answer: 3,
      evidence: 'A function error still returns HTTP 200. The failure shows up in the FunctionError field (X-Amz-Function-Error)',
    },
    {
      q: 'Your consumer takes 45 s per message and the queue uses the default visibility timeout. What happens?',
      options: ['it becomes visible again and is redelivered', 'The message is deleted', 'SQS waits for you', 'The message moves to the DLQ at once'],
      answer: 0,
      evidence: "A received message stays in the queue and is only hidden for the visibility timeout (30 s by default). If the consumer doesn't delete it in time, it becomes visible again and is redelivered.",
    },
    {
      q: 'Which setting always means total requests?',
      options: ['max_attempts in Config', 'AWS_RETRY_MODE', 'total_max_attempts', 'num_download_attempts'],
      answer: 2,
      evidence: 'total_max_attempts, which exists only in Config, always means total requests, so prefer it.',
    },
  ],
  reels: [
    { hook: 'HTTP 200 is not success', lines: ['a batch call can partly fail and still return HTTP 200.', 'A function error still returns HTTP 200.', "The response's FailedEntryCount and per-entry ErrorCode must be checked"] },
    { hook: 'Multipart, briefly', lines: ['Up to 10,000 parts, numbered 1–10,000.', 'Each part is 5 MiB to 5 GiB, except the last, which can be any size.', 'Add a lifecycle rule with AbortIncompleteMultipartUpload.'] },
  ],
}
