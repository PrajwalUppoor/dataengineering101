import type { More } from '../more'

export const p39_43: Record<number, More> = {
  39: {
    'Architecture and core objects': {
      c: [['Which object gives stable identity and storage?', 'StatefulSets: stable identity and storage, e.g. Kafka or databases.']],
      q: [['What is a Pod?', 'one or more containers scheduled together', 'a node in the cluster', 'a rollout history entry', 'Pods: one or more containers scheduled together.']],
    },
    'Requests, limits and QoS': {
      q: [['What decides scheduling?', 'Requests (not limits)', 'Limits only', 'The image size', 'Requests (not limits) decide scheduling: the scheduler sums the requests of the Pod\'s containers against what\'s free on each node.']],
    },
    'Health probes': {
      c: [['Which probe methods exist?', 'HTTP, TCP, exec, gRPC']],
      q: [['Which is one of the probe methods?', 'gRPC', 'SMTP', 'FTP', 'Probe methods: HTTP, TCP, exec, gRPC.']],
    },
    'Batch: Jobs, indexed Jobs and CronJobs': {
      q: [['Which restartPolicy is not allowed for a Job?', 'Always', 'OnFailure', 'Never', "restartPolicy must be OnFailure or Never. Always (the ReplicaSet default) isn't allowed."]],
    },
    'Deployments and rollouts': {
      c: [['What is the cost of the Recreate strategy?', 'Recreate: stop everything, then start the new version. Causes downtime.']],
      q: [['What does maxSurge control?', 'how many extra Pods may exist', 'how much capacity may be missing', 'how many old revisions are kept', 'RollingUpdate: tuned with maxUnavailable (how much capacity may be missing) and maxSurge (how many extra Pods may exist).']],
    },
    'Configuration and secrets': {
      q: [['Is base64 in a Secret encryption?', "That's encoding, not encryption.", 'Yes, with a cluster key.', 'Yes, AES by default.', "Secret values are base64-encoded. That's encoding, not encryption."]],
      x: { kind: 'order', prompt: 'A mounted config changes. Order what happens.', steps: ['Updates through the API are pushed to mounted volumes', "There's no built-in signal", 'the app must watch the files and reload them'] },
    },
    'Scaling and the data stack': {
      c: [['Which autoscaler can scale to zero on Kafka lag?', 'KEDA scales on external metrics pulled from systems such as Kafka lag or queue depth, and can scale to zero.']],
      x: { kind: 'match', prompt: 'Match the autoscaler.', pairs: [
        { left: 'HPA', right: 'scales replicas on metrics such as CPU utilization' },
        { left: 'KEDA', right: 'scales on external metrics' },
        { left: 'VPA', right: 'adjusts requests' },
        { left: 'Cluster Autoscaler', right: 'adds and removes nodes' },
      ] },
    },
    'Running the data stack on Kubernetes': {
      c: [['What do Helm charts do?', 'Helm charts package installs with defaults.']],
      q: [["How does BDK's stack run Airflow?", 'through its Helm chart', 'through a Kafka operator', 'as a single StatefulSet by hand', 'Airflow through its Helm chart, using the KubernetesExecutor']],
      x: { kind: 'sort', prompt: "Operator or Helm chart, in BDK's stack?", buckets: ['Operator', 'Helm chart'], items: [
        { text: 'Spark', bucket: 0 }, { text: 'Kafka', bucket: 0 }, { text: 'Airflow', bucket: 1 },
      ] },
    },
  },
  40: {
    'Where Terraform fits': {
      c: [['What does "declarative" mean here?', 'Terraform is declarative: you describe the end state.']],
      q: [['What kind of tool is Terraform?', 'Provisioning', 'Server templating', 'Orchestration', 'Provisioning tools. Terraform is one.']],
      x: { kind: 'sort', prompt: 'Procedural or declarative: where does this belong?', buckets: ['Terraform', 'Often paired with it'], items: [
        { text: 'declarative', bucket: 0 }, { text: 'Provisioning tools', bucket: 0 },
        { text: 'server templating', bucket: 1 }, { text: 'orchestration', bucket: 1 },
      ] },
    },
    Modules: {
      c: [['Why pin module versions?', 'Environments can then run different versions, such as prod on the last stable release.']],
      q: [['What is a module?', 'A folder of .tf files', 'A single resource block', 'A state file', 'A folder of .tf files is a module.']],
      x: { kind: 'match', prompt: 'Match the module part.', pairs: [
        { left: 'Inputs', right: 'Inputs are variables' },
        { left: 'Internal names', right: 'locals are internal names' },
        { left: 'Exports', right: 'outputs are exported values' },
        { left: 'Paths', right: 'so use path.module' },
      ] },
    },
    Testing: {
      c: [['Where should Terraform tests run?', 'Test in isolated sandbox accounts, ideally one per developer, and clean them up regularly.']],
      q: [['What do Terraform "unit tests" do?', 'deploy real infrastructure', 'mock every provider by default', 'only check syntax', 'Its "unit tests" deploy real infrastructure, e.g. with Terratest.']],
    },
    'Team workflow': {
      q: [['What should terraform plan say in a random folder, as a health check?', 'no changes', 'apply required', 'state locked', 'Health check: terraform plan in random folders should say "no changes".']],
      x: { kind: 'sort', prompt: 'Good practice, or something to avoid?', buckets: ['Do', 'Avoid'], items: [
        { text: 'Promote the same versioned artifact', bucket: 0 },
        { text: 'Separate the modules repo', bucket: 0 },
        { text: 'out-of-band changes', bucket: 1 },
        { text: 'applying from long-lived branches', bucket: 1 },
      ] },
    },
  },
  41: {
    'Chunking and embeddings': {
      q: [['Which similarity does the author recommend for semantic search?', 'Cosine similarity', 'Euclidean distance', 'Hamming distance', 'Cosine similarity normalizes magnitude, and the author recommends it for semantic search.']],
    },
    'Text-to-SQL and RAG over tables': {
      c: [['Why should generated SQL run on a read-only connection?', 'a write is refused by the database itself']],
    },
    'Agents: tools, planning, failure modes': {
      c: [['What is an agent made of?', 'An agent = a model + tools (knowledge augmentation, capability extension, write actions) + planning.']],
    },
    'Agents doing data engineering work': {
      c: [['How should agent-built layers be reviewed?', 'under human review through pull requests']],
      q: [['What helps AI use the company\'s language correctly?', 'an ontology and data contracts', 'a larger context window', 'more retries', "Add an ontology and data contracts so AI uses the company's language correctly."]],
      x: { kind: 'order', prompt: 'Order the agent workflow.', steps: ['Profile data', 'let an agent analyse the profile', 'They produce medallion layers', 'human review through pull requests'] },
    },
    'Trust: evals, traces, guardrails and datasets': {
      q: [['When should evals be rerun?', 'whenever the model or a skill changes', 'only once, before release', 'never, if unit tests pass', 'Rerun evals whenever the model or a skill changes, to catch regressions.']],
      x: { kind: 'sort', prompt: 'A benefit of evals, or a dataset risk?', buckets: ['Evals', 'Dataset risk'], items: [
        { text: 'checks the answer and the path taken', bucket: 0 },
        { text: 'catch regressions', bucket: 0 },
        { text: 'Duplicates skew the distribution', bucket: 1 },
        { text: 'model collapse', bucket: 1 },
      ] },
    },
  },
  42: {
    'Iterators and generators': {
      q: [['What does calling a generator function do?', 'it returns a generator object', 'it runs the whole body', 'it returns a list', 'calling it does not run the body; it returns a generator object, which is an iterator.']],
      x: { kind: 'order', prompt: 'Order what a for loop does.', steps: ['A for loop calls iter() on the iterable', 'then calls next() until StopIteration', 'which the loop swallows'] },
    },
    'Context managers': {
      q: [['What happens when __exit__ returns a truthy value?', 'the exception is treated as handled and suppressed', 'the exception is raised twice', 'the block runs again', 'If __exit__ returns a truthy value, the exception is treated as handled and suppressed.']],
      x: { kind: 'match', prompt: 'Match the context manager idea.', pairs: [
        { left: 'with packages', right: 'the common try/finally pattern' },
        { left: 'as target', right: 'receives what __enter__ returns' },
        { left: 'ExitStack', right: 'exits them in LIFO order' },
        { left: 'Generator-based cleanup', right: 'cleanup must sit in try/finally' },
      ] },
    },
    'Decorators and closures': {
      q: [['When does a decorator run?', 'immediately after the decorated function is defined', 'only when the function is called', 'when the program exits', 'Decorators run immediately after the decorated function is defined, which is usually when the module is imported']],
    },
    'Threads, processes and the GIL': {
      q: [['What suits CPU-bound pure-Python work?', 'Use processes', 'Use more threads', 'Use a larger GIL', 'CPU-bound pure-Python work: threads are slower than sequential code (GIL contention plus context-switch cost). Use processes to use more than one core.']],
    },
    'Type hints, Protocols and dataclasses': {
      x: { kind: 'sort', prompt: 'Checked at run time, or not?', buckets: ['Not enforced', 'Happens at run time'], items: [
        { text: 'CPython doesn\'t enforce annotations', bucket: 0 },
        { text: 'check their signatures or return types', bucket: 0 },
        { text: 'raises ValueError at class definition', bucket: 1 },
        { text: '__post_init__ runs at the end', bucket: 1 },
      ] },
    },
    'functools and itertools': {
      q: [['What does itertools.groupby group?', 'only groups consecutive items', 'all equal keys, like SQL GROUP BY', 'items in random batches', 'groupby only groups consecutive items.']],
    },
    'Files, streams and pydantic': {
      c: [['What does pydantic guarantee?', 'the types and constraints of the output, not the input']],
      q: [['How are extra keys treated by default in pydantic?', 'ignored by default', 'rejected by default', 'stored as strings', 'Extra keys are ignored by default.']],
    },
  },
  43: {
    'Clients, resources and sessions': {
      q: [['Which interface should new code default to?', 'clients', 'resources', 'the console', 'Default to clients in new code.']],
      x: { kind: 'sort', prompt: 'Clients or resources?', buckets: ['Clients', 'Resources'], items: [
        { text: 'every operation is supported', bucket: 0 },
        { text: 'responses are plain dicts', bucket: 0 },
        { text: 'stopped adding features', bucket: 1 },
        { text: 'not thread-safe', bucket: 1 },
      ] },
    },
    'Paginators and waiters': {
      q: [['How many keys does S3 ListObjectsV2 return at most per call?', 'at most 1,000 keys per call', 'at most 100 keys per call', 'every key in the bucket', 'List APIs return results in pages (for example, S3 ListObjectsV2 returns at most 1,000 keys per call).']],
    },
    'S3 transfers': {
      q: [['What is the minimum part size, except for the last part?', '5 MiB', '1 MiB', '100 MiB', 'Each part is 5 MiB to 5 GiB, except the last, which can be any size.']],
    },
    'Credentials and AssumeRole': {
      q: [['What is role chaining capped at?', '1 hour', '12 hours', '15 minutes', 'Role chaining (assuming a role from a role session) is capped at 1 hour.']],
    },
    'Lambda invocation': {
      c: [['A Lambda function errors. What HTTP status comes back?', 'A function error still returns HTTP 200.']],
    },
    'Retries and errors': {
      x: { kind: 'match', prompt: 'Match the retry setting.', pairs: [
        { left: 'standard mode', right: 'It makes 3 total attempts' },
        { left: 'adaptive mode', right: 'adds client-side rate limiting' },
        { left: 'total_max_attempts', right: 'always means total requests' },
        { left: 'Service errors', right: 'botocore.exceptions.ClientError' },
      ] },
    },
    'Glue Data Catalog and Python shell jobs': {
      c: [['What do crawlers do?', 'Crawlers scan data stores and create or update tables (schemas) in the Glue Data Catalog.']],
      q: [['Which limitation do Python shell jobs have?', 'no job bookmarks', 'no network access', 'no job arguments', 'Limitations: no job bookmarks']],
      x: { kind: 'order', prompt: 'Order a crawl then an ETL run.', steps: ['Crawlers scan data stores', 'create or update tables', 'ETL jobs then use those catalog tables'] },
    },
  },
}
