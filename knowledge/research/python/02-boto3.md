---
section: "2. Boto3 Features"
status: "2.1–2.10 complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below. Every claim carries a
  [source §section] tag. Code blocks run offline against moto (an AWS mock) or
  botocore's Stubber, are self-checking, and passed on CPython 3.14.3 with
  boto3 1.45.5 / moto 5.2.7. Numbers marked (verified) were printed by the code itself.
  O'Reilly has no current boto3-focused book, so the primary sources are the
  official AWS docs; O'Reilly's Cost-Effective Data Pipelines is used for the
  pipeline-retry context.
sources:
  B3-CLIENTS: "Boto3 docs, Low-level clients. https://docs.aws.amazon.com/boto3/latest/guide/clients.html"
  B3-RES: "Boto3 docs, Resources. https://docs.aws.amazon.com/boto3/latest/guide/resources.html"
  B3-SESSION: "Boto3 docs, Session. https://docs.aws.amazon.com/boto3/latest/guide/session.html"
  B3-PAGE: "Boto3 docs, Paginators. https://docs.aws.amazon.com/boto3/latest/guide/paginators.html"
  B3-UPLOAD: "Boto3 docs, Uploading files. https://docs.aws.amazon.com/boto3/latest/guide/s3-uploading-files.html"
  B3-TRANSFER: "Boto3 docs, S3 customization reference (TransferConfig). https://docs.aws.amazon.com/boto3/latest/reference/customizations/s3.html"
  B3-PRESIGN: "Boto3 docs, Presigned URLs. https://docs.aws.amazon.com/boto3/latest/guide/s3-presigned-urls.html"
  B3-CREDS: "Boto3 docs, Credentials. https://docs.aws.amazon.com/boto3/latest/guide/credentials.html"
  B3-RETRY: "Boto3 docs, Retries. https://docs.aws.amazon.com/boto3/latest/guide/retries.html"
  B3-EVENTS: "Boto3 docs, Extensibility guide (event system). https://docs.aws.amazon.com/boto3/latest/guide/events.html"
  B3-ERRORS: "Boto3 docs, Error handling. https://docs.aws.amazon.com/boto3/latest/guide/error-handling.html"
  S3-MPU: "Amazon S3 User Guide, Uploading and copying objects using multipart upload. https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html"
  S3-LIMITS: "Amazon S3 User Guide, Amazon S3 multipart upload limits. https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html"
  S3-PERF: "Amazon S3 User Guide, Performance guidelines (byte-range fetches). https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance-guidelines.html"
  STS: "AWS STS API Reference, AssumeRole. https://docs.aws.amazon.com/STS/latest/APIReference/API_AssumeRole.html"
  SM-CACHE: "Secrets Manager User Guide, client-side caching in Python. https://docs.aws.amazon.com/secretsmanager/latest/userguide/retrieving-secrets_cache-python.html"
  SSM: "Systems Manager API Reference, GetParameter. https://docs.aws.amazon.com/systems-manager/latest/APIReference/API_GetParameter.html"
  GLUE-PYSHELL: "AWS Glue Developer Guide, Python shell jobs. https://docs.aws.amazon.com/glue/latest/dg/add-job-python.html"
  GLUE-CRAWLER: "AWS Glue Developer Guide, Using crawlers. https://docs.aws.amazon.com/glue/latest/dg/add-crawler.html"
  SFN: "Step Functions API Reference, StartExecution. https://docs.aws.amazon.com/step-functions/latest/apireference/API_StartExecution.html"
  EB: "EventBridge API Reference, PutEvents. https://docs.aws.amazon.com/eventbridge/latest/APIReference/API_PutEvents.html"
  SQS-VIS: "SQS Developer Guide, Visibility timeout. https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html"
  SQS-POLL: "SQS Developer Guide, Short and long polling. https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-short-and-long-polling.html"
  SQS-DLQ: "SQS Developer Guide, Dead-letter queues. https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html"
  SQS-BATCH: "SQS API Reference, SendMessageBatch. https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_SendMessageBatch.html"
  SNS: "SNS API Reference, Publish. https://docs.aws.amazon.com/sns/latest/api/API_Publish.html"
  LAMBDA-INVOKE: "Lambda API Reference, Invoke. https://docs.aws.amazon.com/lambda/latest/api/API_Invoke.html"
  LAMBDA-ASYNC: "Lambda Developer Guide, Asynchronous invocation. https://docs.aws.amazon.com/lambda/latest/dg/invocation-async.html"
  LAMBDA-LAYERS: "Lambda Developer Guide, Layers. https://docs.aws.amazon.com/lambda/latest/dg/chapter-layers.html"
  CEDP: "Sev Leonard, Cost-Effective Data Pipelines (O'Reilly, 2023), ch4. https://learning.oreilly.com/library/view/-/9781492098638/"
---

# 2. Boto3 Features

Boto3 is the AWS SDK for Python: clients and sessions, paginators and waiters, S3 transfers, STS credentials, secrets, queues and events, Lambda invocation and retry configuration.

## 2.1 Clients vs resources, and session management

**Clients** are the low-level interface. Their methods map almost one-to-one to service API operations, every operation is supported, and they are generated at runtime from JSON service definitions. Arguments must be passed as keywords, and responses are plain dicts that may leave out keys, so read them with `.get()`. [B3-CLIENTS §Low-level clients, §Service operations, §Handling responses]

**Resources** are an object-oriented layer (`s3.Bucket`, `sqs.Queue`) with identifiers, attributes, actions and collections. **The SDK team has stopped adding features to resources.** Existing ones keep working, but newer service features only reach clients. Default to clients in new code. [B3-RES §Overview]

**Sessions** hold credentials, region and profile configuration. `boto3.client(...)` uses a shared default session behind the scenes. [B3-SESSION §Overview, §Default session]

**Thread and process safety** [B3-SESSION §Multithreading or multiprocessing with sessions; B3-CLIENTS §Multithreading or multiprocessing with clients]
- Sessions and resources are **not** thread-safe. Create one per thread or process.
- Clients are generally thread-safe, but **never share a client across processes**: responses can come back in the wrong order.
- Calling `boto3.client()` (the default session) from many threads at once can cause problems. Create clients from your own `Session` first, then share the client between threads.
- Custom botocore event hooks (2.10) can break thread-safety, so review them carefully.

```python
import os
os.environ.update(AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing",
                  AWS_DEFAULT_REGION="us-east-1")
from concurrent.futures import ThreadPoolExecutor
import boto3
from moto import mock_aws

with mock_aws():
    session = boto3.session.Session(region_name="us-east-1")
    s3 = session.client("s3")                       # one client, created up front...
    s3.create_bucket(Bucket="raw")

    def put(i):                                      # ...shared safely across threads
        s3.put_object(Bucket="raw", Key=f"k{i}", Body=b"x")
        return i
    with ThreadPoolExecutor(max_workers=8) as ex:
        assert sorted(ex.map(put, range(20))) == list(range(20))

    resp = s3.list_objects_v2(Bucket="raw", Prefix="nothing-here/")
    assert "Contents" not in resp                    # keys can be absent...
    assert resp.get("Contents", []) == []            # ...so use .get()

    bucket = session.resource("s3").Bucket("raw")   # resource: OO, but feature-frozen
    assert bucket.name == "raw"
    assert bucket.meta.client.meta.service_model.service_name == "s3"  # drop to the client
```

## 2.2 Paginators

List APIs return results in pages (for example, S3 `ListObjectsV2` returns at most 1,000 keys per call). `client.get_paginator(op).paginate(**params)` returns an iterable of pages and handles the continuation tokens for you. `PaginationConfig` accepts `MaxItems` (cap on total items), `PageSize` (a hint; services may return more or fewer) and `StartingToken` (resume a previous run). Filters such as `Prefix` run on the server; `.search("JMESPath")` filters on the client across pages. [B3-PAGE §Paginators, §Customizing page iterators, §Filtering results]

```python
import os
os.environ.update(AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing",
                  AWS_DEFAULT_REGION="us-east-1")
import boto3
from moto import mock_aws

with mock_aws():
    s3 = boto3.client("s3")
    s3.create_bucket(Bucket="lake")
    for i in range(25):
        s3.put_object(Bucket="lake", Key=f"orders/dt=2026-12-{i % 3 + 1:02d}/p{i}.json", Body=b"{}")
    s3.put_object(Bucket="lake", Key="other/x", Body=b"")

    raw = s3.list_objects_v2(Bucket="lake", MaxKeys=10)
    assert raw["IsTruncated"] and len(raw["Contents"]) == 10   # one call != all data

    pages = list(s3.get_paginator("list_objects_v2").paginate(
        Bucket="lake", Prefix="orders/", PaginationConfig={"PageSize": 10}))
    assert [p["KeyCount"] for p in pages] == [10, 10, 5]

    it = s3.get_paginator("list_objects_v2").paginate(Bucket="lake", Prefix="orders/")
    keys = list(it.search("Contents[?Size == `2`].Key"))       # JMESPath across pages
    assert len(keys) == 25

    first = s3.get_paginator("list_objects_v2").paginate(
        Bucket="lake", PaginationConfig={"MaxItems": 7, "PageSize": 5}).build_full_result()
    assert len(first["Contents"]) == 7 and "NextToken" in first   # resumable
    rest = s3.get_paginator("list_objects_v2").paginate(
        Bucket="lake", PaginationConfig={"StartingToken": first["NextToken"]}).build_full_result()
    assert len(first["Contents"]) + len(rest["Contents"]) == 26
```

## 2.3 Waiters

Waiters call a describe or head operation repeatedly until a resource reaches the wanted state, or raise if it reaches a failure state or runs out of attempts. `client.waiter_names` lists what's available. S3 has `bucket_exists`, `bucket_not_exists`, `object_exists` and `object_not_exists`; SQS has none (verified). `WaiterConfig={"Delay": s, "MaxAttempts": n}` controls the polling. [B3-CLIENTS §Waiters]

```python
import os
os.environ.update(AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing",
                  AWS_DEFAULT_REGION="us-east-1")
import boto3
from botocore.exceptions import WaiterError
from moto import mock_aws

with mock_aws():
    s3 = boto3.client("s3")
    assert s3.waiter_names == ["bucket_exists", "bucket_not_exists",
                               "object_exists", "object_not_exists"]
    assert boto3.client("sqs").waiter_names == []
    s3.create_bucket(Bucket="landing")
    s3.get_waiter("bucket_exists").wait(Bucket="landing")
    s3.put_object(Bucket="landing", Key="_SUCCESS", Body=b"")
    s3.get_waiter("object_exists").wait(Bucket="landing", Key="_SUCCESS")  # wait for a marker file
    try:
        s3.get_waiter("object_exists").wait(
            Bucket="landing", Key="never", WaiterConfig={"Delay": 0, "MaxAttempts": 2})
    except WaiterError as e:
        assert "Max attempts exceeded" in str(e)
```

## 2.4 S3 multipart uploads, streaming, byte-range reads and presigned URLs

**Managed transfers.** `upload_file` and `upload_fileobj` split large objects into parts automatically and upload them in parallel; `upload_fileobj` needs a file opened in **binary** mode. `ExtraArgs` sets metadata, encryption and similar options; `Callback` receives bytes-transferred counts for progress. [B3-UPLOAD §Uploading files, §The ExtraArgs parameter, §The Callback parameter]

**`TransferConfig`** sets `multipart_threshold`, `multipart_chunksize`, `max_concurrency`, `use_threads`, `max_bandwidth` and `num_download_attempts`. The last one covers only errors *while streaming the body*; throttling and 5xx errors are already retried by botocore. Defaults are an 8 MiB threshold, 8 MiB parts and 10 threads (verified). Where available, the CRT-based transfer manager may be used instead (`preferred_transfer_client`), and it ignores some of these settings. [B3-TRANSFER §TransferConfig]

**Multipart limits** [S3-LIMITS; S3-MPU]
- Up to 10,000 parts, numbered 1–10,000.
- Each part is 5 MiB to 5 GiB, except the last, which can be any size.
- Maximum object size is 48.8 TiB. The current docs give this figure; older material says 5 TiB.
- AWS suggests switching to multipart at around 100 MB.
- **Incomplete multipart uploads keep their parts, and you pay storage for them, until aborted.** Add a lifecycle rule with `AbortIncompleteMultipartUpload`.

**Byte-range reads.** `get_object(Range="bytes=a-b")` fetches only part of an object. Concurrent range GETs raise total throughput and make retries cheaper. Aligning ranges to the upload's part size, or using `PartNumber=N`, works best. [S3-PERF §Use byte-range fetches] This is how Parquet readers fetch just the footer and the columns they need.

**Streaming.** `get_object()["Body"]` is a `StreamingBody`, a file-like object (see 1.9) that you can read in chunks (`iter_chunks`, `iter_lines`) without loading the whole object into memory.

**Presigned URLs** give someone without AWS credentials time-limited access using the *signer's* permissions (`ExpiresIn` seconds). AWS recommends SigV4 (`s3v4`), the bucket's region and virtual-hosted addressing. [B3-PRESIGN §Presigned URLs]

```python
import os, io, gzip, hashlib
os.environ.update(AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing",
                  AWS_DEFAULT_REGION="us-east-1")
from urllib.parse import urlparse, parse_qs
import boto3
from boto3.s3.transfer import TransferConfig
from botocore.config import Config
from moto import mock_aws

MiB = 1024 * 1024
assert (TransferConfig().multipart_threshold, TransferConfig().multipart_chunksize,
        TransferConfig().max_concurrency) == (8 * MiB, 8 * MiB, 10)

with mock_aws():
    s3 = boto3.client("s3")
    s3.create_bucket(Bucket="lake")
    data = os.urandom(12 * MiB)

    # managed upload: crosses the 5 MiB threshold -> multipart, parts of 5 MiB
    seen = []
    cfg = TransferConfig(multipart_threshold=5 * MiB, multipart_chunksize=5 * MiB,
                         max_concurrency=4, preferred_transfer_client="classic")
    s3.upload_fileobj(io.BytesIO(data), "lake", "big.bin", Config=cfg, Callback=seen.append,
                      ExtraArgs={"Metadata": {"source": "crm"}})
    head = s3.head_object(Bucket="lake", Key="big.bin")
    assert head["ContentLength"] == len(data) and sum(seen) == len(data)
    assert head["ETag"].strip('"').endswith("-3")             # 3 parts: 5 + 5 + 2 MiB
    assert head["Metadata"] == {"source": "crm"}

    # low-level multipart, with abort on failure
    mpu = s3.create_multipart_upload(Bucket="lake", Key="manual.bin")
    try:
        parts = []
        for n, start in enumerate(range(0, len(data), 5 * MiB), start=1):
            r = s3.upload_part(Bucket="lake", Key="manual.bin", UploadId=mpu["UploadId"],
                               PartNumber=n, Body=data[start:start + 5 * MiB])
            parts.append({"PartNumber": n, "ETag": r["ETag"]})
        s3.complete_multipart_upload(Bucket="lake", Key="manual.bin", UploadId=mpu["UploadId"],
                                     MultipartUpload={"Parts": parts})
    except Exception:
        s3.abort_multipart_upload(Bucket="lake", Key="manual.bin", UploadId=mpu["UploadId"])
        raise
    assert s3.list_multipart_uploads(Bucket="lake").get("Uploads", []) == []

    # byte-range read: only the last 8 bytes (like a Parquet footer)
    tail = s3.get_object(Bucket="lake", Key="big.bin", Range="bytes=-8")
    assert tail["Body"].read() == data[-8:] and tail["ContentRange"].startswith("bytes ")
    part2 = s3.get_object(Bucket="lake", Key="big.bin", PartNumber=2)["Body"].read()
    assert part2 == data[5 * MiB:10 * MiB]

    # streaming download in chunks: constant memory
    h = hashlib.sha256()
    for chunk in s3.get_object(Bucket="lake", Key="big.bin")["Body"].iter_chunks(1 * MiB):
        h.update(chunk)
    assert h.hexdigest() == hashlib.sha256(data).hexdigest()

    s3.put_object(Bucket="lake", Key="events.jsonl.gz",
                  Body=gzip.compress(b'{"id":1}\n{"id":2}\n'))
    body = s3.get_object(Bucket="lake", Key="events.jsonl.gz")["Body"]
    with gzip.GzipFile(fileobj=body) as gz:                    # StreamingBody is file-like
        assert gz.read().count(b"\n") == 2

    # presigned URL: generated locally, signed with SigV4
    signer = boto3.client("s3", region_name="us-east-1",
                          config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}))
    url = signer.generate_presigned_url("get_object", Params={"Bucket": "lake", "Key": "big.bin"},
                                        ExpiresIn=900)
    q = parse_qs(urlparse(url).query)
    assert urlparse(url).netloc.startswith("lake.s3")          # virtual-hosted style
    assert q["X-Amz-Expires"] == ["900"] and q["X-Amz-Algorithm"] == ["AWS4-HMAC-SHA256"]
```

## 2.5 IAM AssumeRole, STS temporary credentials and cross-account access

**The credential chain.** Boto3 checks these places in order and stops at the first that has credentials:
1. Arguments passed to `client()`.
2. Arguments passed to `Session()`.
3. Environment variables.
4. The assume-role provider.
5. Web identity.
6. IAM Identity Center (SSO).
7. `~/.aws/credentials`.
8. Console login credentials.
9. `~/.aws/config`.
10. The old boto2 config.
11. The container credential provider.
12. EC2 instance metadata.

Hard-coding keys is only justified for cases like credentials you just got from STS or from an OS keychain. [B3-CREDS §Configuring credentials, §Passing credentials as parameters]

**Profiles that assume a role.** In `~/.aws/config`, set `role_arn` plus `source_profile` (or `credential_source`), and optionally `external_id`, `mfa_serial`, `role_session_name` and `duration_seconds`. Boto3 then calls STS for you, caches the credentials in memory and refreshes them automatically. [B3-CREDS §Assume role provider]

**`sts.assume_role`** returns an `AccessKeyId`, `SecretAccessKey` and `SessionToken` that expire [STS §AssumeRole]:
- `DurationSeconds` can be 900 s (15 min) up to the role's maximum session duration, which is set between 1 and 12 hours. Asking for more than that maximum fails.
- **Role chaining** (assuming a role from a role session) is capped at 1 hour.
- `ExternalId` guards against the "confused deputy" problem when a third party assumes roles in its customers' accounts.

**Cross-account pattern.** The target account's role trusts the source account's principal. The pipeline assumes that role and builds a *new session* from the temporary credentials. For long jobs, use a refreshable profile or re-assume before the credentials expire.

```python
import os
os.environ.update(AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing",
                  AWS_DEFAULT_REGION="us-east-1")
import json, datetime as dt
import boto3
from moto import mock_aws

with mock_aws():
    iam = boto3.client("iam")
    trust = {"Version": "2012-10-17", "Statement": [{"Effect": "Allow",
             "Principal": {"AWS": "arn:aws:iam::123456789012:root"},
             "Action": "sts:AssumeRole",
             "Condition": {"StringEquals": {"sts:ExternalId": "vendor-42"}}}]}
    role = iam.create_role(RoleName="lake-reader", AssumeRolePolicyDocument=json.dumps(trust),
                           MaxSessionDuration=3600)["Role"]

    creds = boto3.client("sts").assume_role(
        RoleArn=role["Arn"], RoleSessionName="nightly-load", ExternalId="vendor-42",
        DurationSeconds=900)["Credentials"]
    assert {"AccessKeyId", "SecretAccessKey", "SessionToken", "Expiration"} <= creds.keys()
    lifetime = creds["Expiration"] - dt.datetime.now(dt.timezone.utc)
    assert dt.timedelta(minutes=14) < lifetime <= dt.timedelta(minutes=15)

    target = boto3.session.Session(                       # a NEW session for the other account
        aws_access_key_id=creds["AccessKeyId"],
        aws_secret_access_key=creds["SecretAccessKey"],
        aws_session_token=creds["SessionToken"],
        region_name="us-east-1")
    who = target.client("sts").get_caller_identity()
    assert ":assumed-role/lake-reader/nightly-load" in who["Arn"]
```

## 2.6 Secrets Manager and Systems Manager Parameter Store

**Secrets Manager.** Fetch with `get_secret_value(SecretId=...)` and read `SecretString`, which is often JSON. Every API call costs money and adds latency, so AWS provides a Python client-side cache (`aws-secretsmanager-caching`, `SecretCache`) with LRU eviction. It's faster and cheaper than calling the API every time. [SM-CACHE]

**Parameter Store.** `get_parameter(Name=..., WithDecryption=True)` decrypts `SecureString` values. Ask for a specific version with `name:version` or a label with `name:label`. [SSM §GetParameter] `get_parameters_by_path` (paginated) loads a whole config tree such as `/pipeline/prod/`.

**Pattern.** Load config and secrets once per process, cache them with a TTL, and don't log them. (The cache below stands in for `SecretCache` so the example runs offline.)

```python
import os
os.environ.update(AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing",
                  AWS_DEFAULT_REGION="us-east-1")
import json, time
import boto3
from moto import mock_aws

class TTLSecretCache:
    """Minimal stand-in for aws-secretsmanager-caching's SecretCache."""
    def __init__(self, client, ttl=300):
        self.client, self.ttl, self._store, self.calls = client, ttl, {}, 0
    def get_json(self, secret_id):
        value, fetched = self._store.get(secret_id, (None, 0))
        if time.monotonic() - fetched > self.ttl:
            self.calls += 1
            value = json.loads(self.client.get_secret_value(SecretId=secret_id)["SecretString"])
            self._store[secret_id] = (value, time.monotonic())
        return value

with mock_aws():
    sm = boto3.client("secretsmanager")
    sm.create_secret(Name="prod/snowflake", SecretString=json.dumps({"user": "LOADER", "pw": "s3cr3t"}))
    cache = TTLSecretCache(sm)
    for _ in range(100):
        assert cache.get_json("prod/snowflake")["user"] == "LOADER"
    assert cache.calls == 1                                  # 1 API call, not 100

    ssm = boto3.client("ssm")
    ssm.put_parameter(Name="/pipeline/prod/batch_size", Value="500", Type="String")
    ssm.put_parameter(Name="/pipeline/prod/api_key", Value="k-123", Type="SecureString")
    ssm.put_parameter(Name="/pipeline/prod/batch_size", Value="1000", Type="String", Overwrite=True)

    enc = ssm.get_parameter(Name="/pipeline/prod/api_key")["Parameter"]["Value"]
    dec = ssm.get_parameter(Name="/pipeline/prod/api_key", WithDecryption=True)["Parameter"]["Value"]
    assert enc != "k-123" and dec == "k-123"
    assert ssm.get_parameter(Name="/pipeline/prod/batch_size:1")["Parameter"]["Value"] == "500"

    params = {}
    for page in ssm.get_paginator("get_parameters_by_path").paginate(
            Path="/pipeline/prod/", WithDecryption=True):
        params.update({p["Name"].rsplit("/", 1)[1]: p["Value"] for p in page["Parameters"]})
    assert params == {"batch_size": "1000", "api_key": "k-123"}
```

## 2.7 Glue Data Catalog, crawlers and job triggers (Python shell)

**Crawlers** scan data stores and create or update tables (schemas) in the Glue Data Catalog. ETL jobs then use those catalog tables as sources and targets. [GLUE-CRAWLER]

**Python shell jobs** run plain Python 3 scripts with no Spark, suited to light tasks such as calling APIs, running SQL or moving small files. Python 3.9 is the default. Limitations: no job bookmarks, and libraries can't be packaged as `.egg` on 3.9+. [GLUE-PYSHELL §Limitations] The job type is `Command.Name = "pythonshell"`, with `MaxCapacity` of 0.0625 or 1 DPU.

**From boto3:** `start_crawler` and `get_crawler` (poll `State` until `READY`), `start_job_run(Arguments={"--key": "v"})` (job arguments use a `--` prefix), `get_job_run` (poll `JobRunState`), and `create_trigger` for scheduled, on-demand or conditional triggers. Catalog reads such as `get_tables` are paginated.

```python
import os
os.environ.update(AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing",
                  AWS_DEFAULT_REGION="us-east-1")
import boto3
from moto import mock_aws

with mock_aws():
    glue = boto3.client("glue")
    glue.create_database(DatabaseInput={"Name": "raw"})
    glue.create_table(DatabaseName="raw", TableInput={
        "Name": "orders",
        "StorageDescriptor": {"Columns": [{"Name": "id", "Type": "bigint"},
                                          {"Name": "amount", "Type": "double"}],
                              "Location": "s3://lake/orders/"},
        "PartitionKeys": [{"Name": "dt", "Type": "string"}]})
    tables = [t["Name"] for p in glue.get_paginator("get_tables").paginate(DatabaseName="raw")
              for t in p["TableList"]]
    assert tables == ["orders"]
    cols = glue.get_table(DatabaseName="raw", Name="orders")["Table"]["StorageDescriptor"]["Columns"]
    assert [c["Name"] for c in cols] == ["id", "amount"]

    glue.create_crawler(Name="orders-crawler", Role="arn:aws:iam::123456789012:role/glue",
                        DatabaseName="raw", Targets={"S3Targets": [{"Path": "s3://lake/orders/"}]})
    glue.start_crawler(Name="orders-crawler")
    assert glue.get_crawler(Name="orders-crawler")["Crawler"]["State"] in {"RUNNING", "READY"}

    glue.create_job(Name="refresh-dim", Role="arn:aws:iam::123456789012:role/glue",
                    Command={"Name": "pythonshell", "ScriptLocation": "s3://code/refresh.py",
                             "PythonVersion": "3.9"},
                    MaxCapacity=0.0625)
    run_id = glue.start_job_run(JobName="refresh-dim",
                                Arguments={"--run_date": "2026-12-21"})["JobRunId"]
    run = glue.get_job_run(JobName="refresh-dim", RunId=run_id)["JobRun"]
    assert run["Arguments"]["--run_date"] == "2026-12-21"
    assert glue.get_job(JobName="refresh-dim")["Job"]["Command"]["Name"] == "pythonshell"
```

## 2.8 Step Functions, EventBridge, SQS and SNS orchestration

**SQS** [SQS-VIS; SQS-POLL; SQS-DLQ; SQS-BATCH]
- A received message stays in the queue and is only hidden for the *visibility timeout* (30 s by default). If the consumer doesn't delete it in time, it becomes visible again and is redelivered. Standard queues are at-least-once, so **consumers must be idempotent**.
- **Long polling** (`WaitTimeSeconds` up to 20) cuts down empty and false-empty responses, which lowers cost.
- A **dead-letter queue** gets a message after `maxReceiveCount` failed receives (redrive policy). Messages can later be redriven back to the source queue.
- `SendMessageBatch` sends up to 10 messages; each message and the batch total can be up to 1 MiB (the current API reference figure; older docs say 256 KiB). **The response lists `Successful` and `Failed` separately, so always check `Failed`**: a batch call can partly fail and still return HTTP 200.

**SNS** `publish` fans one message out to subscribers such as SQS queues and Lambda functions. FIFO topics need a `MessageDeduplicationId`, which deduplicates within at least 5 minutes. [SNS §Publish]

**EventBridge** `put_events` sends custom events to a bus, where rules route them to targets. The response's `FailedEntryCount` and per-entry `ErrorCode` must be checked, just like SQS batches, and the total size of the entries must be under 1 MB. [EB §PutEvents]

**Step Functions** `start_execution` runs a state machine. For STANDARD workflows it is **idempotent on the execution `name`**: calling again with the same name and input while that execution runs returns the same response. Use a deterministic name, such as job plus date, to avoid double runs. [SFN §StartExecution]

```python
import os
os.environ.update(AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing",
                  AWS_DEFAULT_REGION="us-east-1")
import json
import boto3
from moto import mock_aws

with mock_aws():
    sqs = boto3.client("sqs")
    dlq = sqs.create_queue(QueueName="orders-dlq")["QueueUrl"]
    dlq_arn = sqs.get_queue_attributes(QueueUrl=dlq, AttributeNames=["QueueArn"])["Attributes"]["QueueArn"]
    q = sqs.create_queue(QueueName="orders", Attributes={
        "VisibilityTimeout": "0",                    # 0 only to make redelivery instant in a test
        "RedrivePolicy": json.dumps({"deadLetterTargetArn": dlq_arn, "maxReceiveCount": "2"})})["QueueUrl"]

    res = sqs.send_message_batch(QueueUrl=q, Entries=[
        {"Id": str(i), "MessageBody": json.dumps({"order": i})} for i in range(3)])
    assert len(res["Successful"]) == 3 and not res.get("Failed")
    try:
        sqs.send_message_batch(QueueUrl=q, Entries=[{"Id": str(i), "MessageBody": "x"} for i in range(11)])
    except sqs.exceptions.TooManyEntriesInBatchRequest:
        pass                                         # hard limit: 10 per batch

    processed = set()
    for _ in range(3):
        msgs = sqs.receive_message(QueueUrl=q, MaxNumberOfMessages=10, WaitTimeSeconds=1)
        for m in msgs.get("Messages", []):
            order = json.loads(m["Body"])["order"]
            if order == 2:
                continue                             # poison message: never deleted
            processed.add(order)                     # idempotent: a set tolerates repeats
            sqs.delete_message(QueueUrl=q, ReceiptHandle=m["ReceiptHandle"])
    assert processed == {0, 1}
    dead = sqs.receive_message(QueueUrl=dlq, WaitTimeSeconds=1)["Messages"]
    assert json.loads(dead[0]["Body"]) == {"order": 2}   # moved after maxReceiveCount

    sns = boto3.client("sns")
    topic = sns.create_topic(Name="file-landed")["TopicArn"]
    fan = sqs.create_queue(QueueName="fanout")["QueueUrl"]
    fan_arn = sqs.get_queue_attributes(QueueUrl=fan, AttributeNames=["QueueArn"])["Attributes"]["QueueArn"]
    sns.subscribe(TopicArn=topic, Protocol="sqs", Endpoint=fan_arn,
                  Attributes={"RawMessageDelivery": "true"})
    sns.publish(TopicArn=topic, Message=json.dumps({"key": "orders/p1.parquet"}))
    got = sqs.receive_message(QueueUrl=fan, WaitTimeSeconds=1)["Messages"][0]["Body"]
    assert json.loads(got) == {"key": "orders/p1.parquet"}

    events = boto3.client("events")
    out = events.put_events(Entries=[{"Source": "pipeline.orders", "DetailType": "LoadFinished",
                                      "Detail": json.dumps({"rows": 3})}])
    assert out["FailedEntryCount"] == 0               # always check per-entry failures

    sfn = boto3.client("stepfunctions")
    sm = sfn.create_state_machine(name="nightly", roleArn="arn:aws:iam::123456789012:role/sfn",
        definition=json.dumps({"StartAt": "Done", "States": {"Done": {"Type": "Succeed"}}}))
    run = sfn.start_execution(stateMachineArn=sm["stateMachineArn"],
                              name="orders-2026-12-21",            # deterministic name
                              input=json.dumps({"date": "2026-12-21"}))
    desc = sfn.describe_execution(executionArn=run["executionArn"])
    assert desc["name"] == "orders-2026-12-21"
```

## 2.9 Lambda invocation, event payloads and layers

**`invoke`** [LAMBDA-INVOKE §Invoke]
- `InvocationType="RequestResponse"` (the default) is synchronous: payloads up to 6 MB, and you get the function's response.
- `"Event"` is asynchronous: payloads up to 1 MB. Lambda queues the event and replies at once (status 202).
- `"DryRun"` only checks parameters and permissions (status 204).
- **A function error still returns HTTP 200.** The failure shows up in the `FunctionError` field (`X-Amz-Function-Error`), and the payload holds the error details. Check this field, not just the status code.

**Async invocations** are queued by Lambda and processed separately. You configure how errors are handled and can send invocation records to destinations such as SQS or EventBridge. [LAMBDA-ASYNC]

**Event payloads.** Services such as S3, SNS and SQS invoke functions with service-specific JSON. An S3 notification, for example, has `Records[].s3.bucket.name` and `.object.key`, with the key URL-encoded.

**Layers** package shared dependencies. Lambda extracts them into `/opt`, and native runtimes put `/opt` subfolders on their search paths (Python looks in `/opt/python`). A function can use up to 5 layers. [LAMBDA-LAYERS]

The example uses botocore's **Stubber**, which fakes responses so code that calls Lambda can be unit-tested with no AWS (and no Docker, which moto needs to run Lambda code).

```python
import os
os.environ.update(AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing",
                  AWS_DEFAULT_REGION="us-east-1")
import io, json
from urllib.parse import unquote_plus
import boto3
from botocore.response import StreamingBody
from botocore.stub import Stubber

def invoke_transform(lam, payload):
    resp = lam.invoke(FunctionName="transform", InvocationType="RequestResponse",
                      Payload=json.dumps(payload).encode())
    body = json.loads(resp["Payload"].read())
    if resp.get("FunctionError"):                     # HTTP 200 does NOT mean success
        raise RuntimeError(f"Lambda failed: {body['errorMessage']}")
    return body

def fire_and_forget(lam, payload):
    return lam.invoke(FunctionName="audit", InvocationType="Event",
                      Payload=json.dumps(payload).encode())["StatusCode"]

def stream(obj):
    raw = json.dumps(obj).encode()
    return StreamingBody(io.BytesIO(raw), len(raw))

lam = boto3.client("lambda")
with Stubber(lam) as stub:
    stub.add_response("invoke", {"StatusCode": 200, "Payload": stream({"rows": 3})},
                      {"FunctionName": "transform", "InvocationType": "RequestResponse",
                       "Payload": json.dumps({"key": "a"}).encode()})
    stub.add_response("invoke", {"StatusCode": 200, "FunctionError": "Unhandled",
                                 "Payload": stream({"errorMessage": "KeyError: 'amount'"})})
    stub.add_response("invoke", {"StatusCode": 202})
    assert invoke_transform(lam, {"key": "a"}) == {"rows": 3}
    try:
        invoke_transform(lam, {"key": "b"})
    except RuntimeError as e:
        assert "KeyError" in str(e)
    assert fire_and_forget(lam, {"x": 1}) == 202
    stub.assert_no_pending_responses()

def handler(event, context=None):                     # S3 -> Lambda event shape
    return [(r["s3"]["bucket"]["name"], unquote_plus(r["s3"]["object"]["key"]))
            for r in event["Records"]]

s3_event = {"Records": [{"eventSource": "aws:s3", "s3": {
    "bucket": {"name": "lake"}, "object": {"key": "orders/dt%3D2026-12-21/my+file.json"}}}]}
assert handler(s3_event) == [("lake", "orders/dt=2026-12-21/my file.json")]
```

## 2.10 Custom retry configs, backoff strategies and botocore event hooks

**Retry modes** [B3-RETRY §Available retry modes, §Available configuration options]
- **standard** is now the default (verified: `{'mode': 'standard'}`). It makes 3 total attempts (4 for DynamoDB) and includes circuit breaking during outages. It retries transient errors (`RequestTimeout`, connection errors), throttling (`Throttling`, `ThrottlingException`, `TooManyRequestsException`, `SlowDown`, `ProvisionedThroughputExceededException`, ...) and HTTP 500/502/503/504. Backoff is exponential with base 2, starting at 50 ms for transient errors and 1 s for throttling, capped at 20 s, and respects `x-amz-retry-after`.
- **adaptive** (experimental) adds client-side rate limiting with a token bucket that adjusts to throttling responses.
- **legacy** is the old v1 handler: 5 attempts and fewer error types.

**The `max_attempts` trap.** In `~/.aws/config` or the `AWS_MAX_ATTEMPTS` variable, `max_attempts` counts *total* requests. In a `Config` object it counts *retries only*, excluding the first request. `total_max_attempts`, which exists only in `Config`, always means total requests, so prefer it. [B3-RETRY §Available configuration options]

**Error handling.** AWS service errors arrive as `botocore.exceptions.ClientError`. Branch on `e.response["Error"]["Code"]` and `["ResponseMetadata"]["HTTPStatusCode"]`, or catch modeled exceptions through `client.exceptions.NoSuchKey` and similar. Client-side problems have their own static botocore exceptions (`ParamValidationError`, `EndpointConnectionError`, ...). [B3-ERRORS §Botocore exceptions, §Parsing error responses]

**Event hooks.** Boto3 classes are generated at runtime, so you can't subclass them to add behaviour. Instead you register functions on `client.meta.events` for named events, for example `provide-client-params.s3.ListObjectsV2` to inject or modify parameters, or `before-call` and `after-call` for logging and metrics. Handlers must accept `**kwargs`, and they run in the order they were registered. [B3-EVENTS §An introduction to the event system] They affect thread-safety (2.1).

**Where to retry.** Let botocore handle low-level throttling and 5xx errors. Add your own outer retry only for what it can't see, such as failures in a dependent service or task-level retries in the orchestrator. [CEDP ch4 §Retry Levels in Data Pipelines] Don't let retry layers multiply; see the jitter and single-layer advice in 1.8.

```python
import os
os.environ.update(AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing",
                  AWS_DEFAULT_REGION="us-east-1")
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
from moto import mock_aws

assert boto3.client("s3").meta.config.retries == {"mode": "standard"}   # default mode

cfg = Config(retries={"total_max_attempts": 6, "mode": "adaptive"},
             connect_timeout=5, read_timeout=60, max_pool_connections=50)
c = boto3.client("s3", config=cfg)
assert c.meta.config.retries == {"total_max_attempts": 6, "mode": "adaptive"}
assert c.meta.config.max_pool_connections == 50   # raise this when sharing a client across many threads

with mock_aws():
    s3 = boto3.client("s3")
    s3.create_bucket(Bucket="lake")

    calls, tags = [], []
    def default_prefix(params, **kwargs):            # **kwargs is mandatory
        params.setdefault("Prefix", "orders/")
    def audit(model, params, **kwargs):
        calls.append(model.name)
    s3.meta.events.register("provide-client-params.s3.ListObjectsV2", default_prefix)
    s3.meta.events.register("before-call.s3.*", audit)

    s3.put_object(Bucket="lake", Key="orders/a", Body=b"1")
    s3.put_object(Bucket="lake", Key="tmp/b", Body=b"2")
    keys = [o["Key"] for o in s3.list_objects_v2(Bucket="lake")["Contents"]]
    assert keys == ["orders/a"]                       # Prefix injected by the hook
    assert calls == ["PutObject", "PutObject", "ListObjectsV2"]

    try:
        s3.get_object(Bucket="lake", Key="missing")
    except s3.exceptions.NoSuchKey as e:             # modeled exception...
        assert isinstance(e, ClientError)             # ...is a ClientError subclass
        assert e.response["Error"]["Code"] == "NoSuchKey"
        assert e.response["ResponseMetadata"]["HTTPStatusCode"] == 404

    try:
        s3.head_object(Bucket="lake", Key="missing")
    except ClientError as e:                          # HEAD has no body: only the code
        assert e.response["Error"]["Code"] == "404"
```
