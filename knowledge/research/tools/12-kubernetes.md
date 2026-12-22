---
topic: "Kubernetes for data engineering"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. No cluster is available here (no Docker/kind), so
  nothing was applied to Kubernetes. Manifests are shown in text blocks.
  The Python blocks parse example manifests with PyYAML and apply rules the
  books state (QoS class from requests/limits, Job restartPolicy, rolling-
  update arithmetic, indexed-job partitioning). They model those rules and
  are not a Kubernetes API server.
sources:
  KUR: "Brendan Burns, Joe Beda et al., Kubernetes: Up and Running, 3rd ed. (O'Reilly, 2022). https://learning.oreilly.com/library/view/-/9781098110192/"
  KP: "Bilgin Ibryam & Roland Huß, Kubernetes Patterns, 2nd ed. (O'Reilly, 2023). https://learning.oreilly.com/library/view/-/9781098131678/"
  BDK: "Neylson Crepalde, Big Data on Kubernetes (Packt, 2024). https://learning.oreilly.com/library/view/-/9781835462140/"
---

# Kubernetes for data engineering

Kubernetes runs data workloads as declared objects: Pods with requests, limits and probes, batch Jobs and CronJobs, rolling Deployments, configuration, autoscaling and operators.

## 1. Architecture and core objects

**Control plane** [BDK ch2 §Control plane, §Node components, §Pods, §Deployments, §StatefulSets, §Jobs, §Services, §Persistent Volumes, §ConfigMaps and Secrets]
- **kube-apiserver**: the front door.
- **etcd**: the cluster state store.
- **kube-scheduler**: places Pods on nodes.
- **kube-controller-manager**: runs the reconciliation loops.
- **cloud-controller-manager**: talks to the cloud provider.

**Node components**
- The **container runtime**.
- **kubelet**: runs and checks Pods.
- **kube-proxy**: Service networking.

**Workload objects**
- **Pods**: one or more containers scheduled together.
- **Deployments**: stateless replicas with rollouts.
- **StatefulSets**: stable identity and storage, e.g. Kafka or databases.
- **Jobs and CronJobs**: batch work.

**Networking**
- **Services**: ClusterIP, NodePort, LoadBalancer.
- **Ingress / Gateway**: HTTP routing.

**Storage.** PersistentVolumes and StorageClasses.

**Configuration.** ConfigMaps and Secrets.

## 2. Resources: requests, limits, QoS — the part that bites data jobs

**Requests and limits** [KP ch2 §Resource Profiles, §Recommendations for CPU and Memory Resources, §Pod Priority, §Capacity Planning; KUR ch5 §Resource Requests, §Capping Resource Usage with Limits]
- **CPU is compressible.** Over-use is **throttled**.
- **Memory is incompressible.** Over the limit, the container is **killed**, because there's no way to ask a process to give memory back. Ephemeral storage over its limit also gets the Pod **evicted**.
- **Requests** (not limits) decide **scheduling**: the scheduler sums the requests of the Pod's containers against what's free on each node.
- **Limits** are enforced by the kernel.

**QoS classes** (who gets killed first under memory pressure)
- **Best-Effort**: no requests or limits. Killed first.
- **Burstable**: limits greater than requests. Killed next.
- **Guaranteed**: requests equal limits.

**KP's recommendation**
- **Memory**: set requests **equal to** limits.
- **CPU**: set requests but **no limits**, so containers can use spare CPU instead of being throttled.

**PriorityClass** sets scheduling order and preemption.

**Worker sizing.** For the Python side (OOM exit code 137, cgroup memory, choosing worker counts), see [[06-memory-management]] 6.7.

```python
import yaml

def qos_class(pod):
    """QoS rule as KP ch2 states it (simplified to the Pod's containers)."""
    containers = pod["spec"]["containers"]
    reqs = [c.get("resources", {}).get("requests", {}) for c in containers]
    lims = [c.get("resources", {}).get("limits", {}) for c in containers]
    if not any(reqs) and not any(lims):
        return "BestEffort"
    guaranteed = all(l.get("cpu") and l.get("memory") and
                     r.get("cpu", l["cpu"]) == l["cpu"] and r.get("memory", l["memory"]) == l["memory"]
                     for r, l in zip(reqs, lims))
    return "Guaranteed" if guaranteed else "Burstable"

def pod(resources):
    return yaml.safe_load(f"""
spec:
  containers:
    - name: etl
      image: example/etl:1.0
      resources: {resources}
""")

assert qos_class(pod("{}")) == "BestEffort"
# KP's recommended shape: memory request == limit, CPU request only -> still Burstable
assert qos_class(pod("{requests: {cpu: 500m, memory: 2Gi}, limits: {memory: 2Gi}}")) == "Burstable"
assert qos_class(pod("{requests: {cpu: '1', memory: 2Gi}, limits: {cpu: '1', memory: 2Gi}}")) == "Guaranteed"

def mem_bytes(q):                                   # binary suffixes used in the books' examples
    units = {"Ki": 2**10, "Mi": 2**20, "Gi": 2**30}
    return int(q[:-2]) * units[q[-2:]] if q[-2:] in units else int(q)
assert mem_bytes("128Mi") == 134_217_728 and mem_bytes("2Gi") == 2 * 1024**3
```

## 3. Health probes

**Probe types** [KP ch4 §Liveness Probes, §Readiness Probes, §Startup Probes; KUR ch5 §Health Checks]
- **Liveness**: is the app alive (catches deadlocks)? Failure **restarts** the container. It's checked from outside the app.
- **Readiness**: should it get traffic? Failure **removes it from Service endpoints** without restarting. Use it while warming up, waiting on a dependency, or overloaded.
- **Startup**: for slow starters. It holds off liveness checks until startup succeeds, so liveness timings don't have to be stretched for the whole run.
- Probe methods: HTTP, TCP, exec, gRPC.

## 4. Batch: Jobs, indexed Jobs, CronJobs

**Jobs** [KP ch7 §Solution, §Partitioning the Work; KP ch8 §Solution; KUR ch12 §Job Patterns, §CronJobs]
- A Job runs Pods **to successful completion**, then stops.
- `completions` and `parallelism` control the count and concurrency. `ttlSecondsAfterFinished` garbage-collects the Pods.
- **`restartPolicy` must be `OnFailure` or `Never`.** `Always` (the ReplicaSet default) isn't allowed.
- Jobs are persisted, so they survive cluster restarts.

**Splitting work across Pods**
- A **work queue**: an external system hands out items.
- An **Indexed Job**: each Pod reads **`JOB_COMPLETION_INDEX`** and processes its own slice.

**CronJobs**
- `schedule` uses crontab syntax or `@daily`/`@hourly`.
- `startingDeadlineSeconds`: skip a run that starts too late. Don't set it below 10 s, because status is checked about every 10 s.
- **`concurrencyPolicy`**:
  - `Allow` (the default) lets runs overlap.
  - `Forbid` skips the new run while one is still going.
  - `Replace` cancels the running one.
- `suspend` pauses future runs.
- `successfulJobsHistoryLimit` and `failedJobsHistoryLimit` keep run history.

```python
import yaml

job = yaml.safe_load("""
apiVersion: batch/v1
kind: Job
metadata: {name: backfill}
spec:
  completions: 4
  parallelism: 2
  completionMode: Indexed
  ttlSecondsAfterFinished: 300
  template:
    spec:
      restartPolicy: OnFailure
      containers:
        - name: worker
          image: example/backfill:1.0
""")
assert job["spec"]["template"]["spec"]["restartPolicy"] in {"OnFailure", "Never"}   # 'Always' not allowed

# Indexed Job: each Pod derives its slice from JOB_COMPLETION_INDEX (KP ch7 §Partitioning the Work)
days = [f"2025-01-{d:02d}" for d in range(1, 11)]
def my_slice(index, total, items):
    return items[index::total]
slices = [my_slice(i, job["spec"]["completions"], days) for i in range(job["spec"]["completions"])]
assert sorted(sum(slices, [])) == days                           # every day exactly once
assert all(not set(a) & set(b) for i, a in enumerate(slices) for b in slices[i + 1:])

cron = yaml.safe_load("""
apiVersion: batch/v1
kind: CronJob
metadata: {name: nightly-load}
spec:
  schedule: "0 2 * * *"
  concurrencyPolicy: Forbid
  startingDeadlineSeconds: 600
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: OnFailure
          containers: [{name: load, image: example/load:1.0}]
""")
assert cron["spec"]["concurrencyPolicy"] in {"Allow", "Forbid", "Replace"}
assert cron["spec"]["startingDeadlineSeconds"] >= 10
```

## 5. Deployments and rollouts

**Strategies** [KUR ch10 §Deployment Strategies, §Configuring a rolling update, §Rollout History]
- **Recreate**: stop everything, then start the new version. Causes downtime.
- **RollingUpdate**: tuned with **`maxUnavailable`** (how much capacity may be missing) and **`maxSurge`** (how many extra Pods may exist). Both accept an absolute number or a percentage of desired replicas.
- KUR's example: 4 replicas with `maxUnavailable: 50%` finishes in four steps but runs at **half capacity** at times.

**Rollback.** Rollout history allows rollbacks.

```python
import math

def rolling_bounds(replicas, max_unavailable, max_surge):
    pct = lambda v, up: (math.ceil if up else math.floor)(replicas * int(v[:-1]) / 100) if isinstance(v, str) else v
    min_available = replicas - pct(max_unavailable, up=False)
    max_total = replicas + pct(max_surge, up=True)
    return min_available, max_total

assert rolling_bounds(4, "50%", 0) == (2, 4)          # KUR example: half capacity during rollout
assert rolling_bounds(4, 0, 1) == (4, 5)              # no capacity loss, one extra Pod at a time
```

## 6. Configuration and secrets

**ConfigMaps and Secrets** [KUR ch13 §ConfigMaps, §Secrets, §Naming Constraints, §Live updates; KP ch19–22, ch25]
- Both can be used as **environment variables** or **mounted files**.
- Updates through the API are **pushed to mounted volumes** within seconds. There's **no built-in signal**, though: the app must watch the files and reload them.
- Secret values are **base64-encoded**. That's encoding, not encryption.
- Key names must be valid environment-variable-style names, matching the regex in KUR ch13.

**Patterns (KP)**
- EnvVar configuration.
- Configuration resources.
- **Immutable configuration**: config baked into versioned images or volumes.
- Configuration templates.
- **Secure configuration**: external secret stores.

```python
import base64, re

secret_value = base64.b64encode(b"s3cr3t-password").decode()
assert base64.b64decode(secret_value) == b"s3cr3t-password"     # anyone with read access can decode

KEY = re.compile(r"^[.]?[a-zA-Z0-9]([.]?[a-zA-Z0-9]+[-_a-zA-Z0-9]?)*$")   # KUR ch13 regex (A-Z fixed)
assert KEY.match(".auth_token") and KEY.match("Key.pem") and KEY.match("config_file")
assert not KEY.match("Token..properties") and not KEY.match("auth file.json") and not KEY.match("_password.txt")
```

## 7. Scaling

**Autoscaling** [KP ch29 §Manual Horizontal Scaling, §Kubernetes HorizontalPodAutoscaler, §KEDA, §Vertical Pod Autoscaling, §Cluster Autoscaling]
- Scale **declaratively** by changing replicas in the manifest, not with ad-hoc commands that cause drift.
- **HPA** scales replicas on metrics such as CPU utilization. It needs **CPU requests** on the Pods and the **metrics server**. Example: `kubectl autoscale deployment … --cpu-percent=50 --min=1 --max=5`.
- **KEDA** scales on **external** metrics pulled from systems such as Kafka lag or queue depth, and can **scale to zero**. A good fit for consumers.
- **VPA** adjusts requests.
- The **Cluster Autoscaler** adds and removes nodes.

## 8. Running the data stack on Kubernetes

**Deployment tools** [BDK ch8 §Deploying Spark on Kubernetes, §Deploying Airflow on Kubernetes, §Deploying Kafka on Kubernetes]
- **Helm** charts package installs with defaults.
- **Operators** (custom controllers) manage complex stateful apps declaratively, and expose metrics.

**BDK's stack**
- Spark through an operator.
- Airflow through its Helm chart, using the KubernetesExecutor ([[01-airflow]]).
- Kafka through an operator.

**Patterns behind the tooling.** Controller and Operator, Sidecar, Init Container, Singleton Service (one active leader), Stateful Service. [KP ch10, ch12, ch15–16, ch27–28]
