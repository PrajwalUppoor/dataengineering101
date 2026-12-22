import type { Module } from '../types'

export const kubernetes: Module = {
  num: 39,
  slug: 'kubernetes',
  title: 'Kubernetes',
  file: 'research/tools/12-kubernetes.md',
  books: [
    "Brendan Burns, Joe Beda et al., Kubernetes: Up and Running, 3rd ed. (O'Reilly, 2022)",
    "Bilgin Ibryam & Roland Huß, Kubernetes Patterns, 2nd ed. (O'Reilly, 2023)",
    'Neylson Crepalde, Big Data on Kubernetes (Packt, 2024)',
  ],
  summary: 'Kubernetes runs data workloads as declared objects: Pods with requests, limits and probes, batch Jobs and CronJobs, rolling Deployments, configuration, autoscaling and operators.',
  minutes: 14,
  sections: [
    {
      heading: 'Architecture and core objects',
      cite: 'BDK ch2 §Control plane, §Node components, §Pods, §Deployments, §StatefulSets, §Jobs, §Services, §Persistent Volumes, §ConfigMaps and Secrets',
      points: [
        'Pods: one or more containers scheduled together.',
        'Deployments: stateless replicas with rollouts.',
        'StatefulSets: stable identity and storage, e.g. Kafka or databases.',
        'Jobs and CronJobs: batch work.',
        'Services: ClusterIP, NodePort, LoadBalancer.',
      ],
      exercise: {
        kind: 'match',
        prompt: 'Match each control-plane or node component to its job.',
        pairs: [
          { left: 'kube-apiserver', right: 'the front door.' },
          { left: 'etcd', right: 'the cluster state store.' },
          { left: 'kube-scheduler', right: 'places Pods on nodes.' },
          { left: 'kubelet', right: 'runs and checks Pods.' },
        ],
      },
    },
    {
      heading: 'Requests, limits and QoS',
      cite: 'KP ch2 §Resource Profiles, §Recommendations for CPU and Memory Resources, §Pod Priority, §Capacity Planning; KUR ch5 §Resource Requests, §Capping Resource Usage with Limits',
      viz: 'k8s-qos',
      points: [
        'CPU is compressible. Over-use is throttled.',
        "Memory is incompressible. Over the limit, the container is killed, because there's no way to ask a process to give memory back.",
        "Requests (not limits) decide scheduling: the scheduler sums the requests of the Pod's containers against what's free on each node.",
        'Best-Effort: no requests or limits. Killed first.',
        'Burstable: limits greater than requests. Killed next.',
        'Guaranteed: requests equal limits.',
        'Memory: set requests equal to limits.',
        'CPU: set requests but no limits, so containers can use spare CPU instead of being throttled.',
      ],
    },
    {
      heading: 'Health probes',
      cite: 'KP ch4 §Liveness Probes, §Readiness Probes, §Startup Probes; KUR ch5 §Health Checks',
      points: ['Probe methods: HTTP, TCP, exec, gRPC.'],
      exercise: {
        kind: 'match',
        prompt: 'What does a failing probe do?',
        pairs: [
          { left: 'Liveness', right: 'Failure restarts the container.' },
          { left: 'Readiness', right: 'Failure removes it from Service endpoints without restarting.' },
          { left: 'Startup', right: 'It holds off liveness checks until startup succeeds' },
        ],
      },
    },
    {
      heading: 'Batch: Jobs, indexed Jobs and CronJobs',
      cite: 'KP ch7 §Solution, §Partitioning the Work; KP ch8 §Solution; KUR ch12 §Job Patterns, §CronJobs',
      viz: 'k8s-cronjob',
      points: [
        'A Job runs Pods to successful completion, then stops.',
        'completions and parallelism control the count and concurrency. ttlSecondsAfterFinished garbage-collects the Pods.',
        "restartPolicy must be OnFailure or Never. Always (the ReplicaSet default) isn't allowed.",
        'An Indexed Job: each Pod reads JOB_COMPLETION_INDEX and processes its own slice.',
        "startingDeadlineSeconds: skip a run that starts too late. Don't set it below 10 s, because status is checked about every 10 s.",
        'Allow (the default) lets runs overlap.',
        'Forbid skips the new run while one is still going.',
        'Replace cancels the running one.',
      ],
      pylab: {
        title: 'Slice the work of an Indexed Job',
        task: 'An Indexed Job with completions: 4 backfills ten days. Each Pod gets its JOB_COMPLETION_INDEX. Write my_slice so that every day is processed exactly once and the Pods share the work evenly. The starting version gives every Pod all ten days.',
        setup: `days = [f"2025-01-{d:02d}" for d in range(1, 11)]
completions = 4`,
        start: `def my_slice(index, total, items):
    return items

for i in range(completions):
    print(i, my_slice(i, completions, days))`,
        solution: `def my_slice(index, total, items):
    return items[index::total]

for i in range(completions):
    print(i, my_slice(i, completions, days))`,
        expect: `0 ['2025-01-01', '2025-01-05', '2025-01-09']
1 ['2025-01-02', '2025-01-06', '2025-01-10']
2 ['2025-01-03', '2025-01-07']
3 ['2025-01-04', '2025-01-08']`,
      },
    },
    {
      heading: 'Deployments and rollouts',
      cite: 'KUR ch10 §Deployment Strategies, §Configuring a rolling update, §Rollout History',
      viz: 'k8s-rollout',
      points: [
        'Recreate: stop everything, then start the new version. Causes downtime.',
        'RollingUpdate: tuned with maxUnavailable (how much capacity may be missing) and maxSurge (how many extra Pods may exist). Both accept an absolute number or a percentage of desired replicas.',
        "KUR's example: 4 replicas with maxUnavailable: 50% finishes in four steps but runs at half capacity at times.",
        'Rollout history allows rollbacks.',
      ],
    },
    {
      heading: 'Configuration and secrets',
      cite: 'KUR ch13 §ConfigMaps, §Secrets, §Naming Constraints, §Live updates; KP ch19–22, ch25',
      points: [
        'Both can be used as environment variables or mounted files.',
        "Updates through the API are pushed to mounted volumes within seconds. There's no built-in signal, though: the app must watch the files and reload them.",
        "Secret values are base64-encoded. That's encoding, not encryption.",
        'Secure configuration: external secret stores.',
      ],
    },
    {
      heading: 'Scaling and the data stack',
      cite: 'KP ch29 §Manual Horizontal Scaling, §Kubernetes HorizontalPodAutoscaler, §KEDA, §Vertical Pod Autoscaling, §Cluster Autoscaling',
      points: [
        'Scale declaratively by changing replicas in the manifest, not with ad-hoc commands that cause drift.',
        'HPA scales replicas on metrics such as CPU utilization. It needs CPU requests on the Pods and the metrics server.',
        'KEDA scales on external metrics pulled from systems such as Kafka lag or queue depth, and can scale to zero. A good fit for consumers.',
        'VPA adjusts requests.',
        'The Cluster Autoscaler adds and removes nodes.',
        'Operators (custom controllers) manage complex stateful apps declaratively, and expose metrics.',
      ],
    },
    {
      "heading": "Running the data stack on Kubernetes",
      "cite": "BDK ch8 §Deploying Spark on Kubernetes",
      "points": [
        "Helm charts package installs with defaults.",
        "Operators (custom controllers) manage complex stateful apps declaratively, and expose metrics.",
        "Spark through an operator.",
        "Airflow through its Helm chart, using the KubernetesExecutor",
        "Kafka through an operator.",
        "Controller and Operator, Sidecar, Init Container, Singleton Service (one active leader), Stateful Service."
      ]
    },
  ],
  flashcards: [
    { front: 'What happens when a container goes over its CPU limit? Its memory limit?', back: 'CPU is compressible. Over-use is throttled. Memory is incompressible. Over the limit, the container is killed' },
    { front: 'What decides where a Pod is scheduled?', back: 'Requests (not limits) decide scheduling' },
    { front: 'Which QoS class is killed first?', back: 'Best-Effort: no requests or limits. Killed first.' },
    { front: "What is KP's CPU recommendation?", back: 'CPU: set requests but no limits, so containers can use spare CPU instead of being throttled.' },
    { front: 'Which restartPolicy values does a Job allow?', back: "restartPolicy must be OnFailure or Never." },
    { front: 'What does concurrencyPolicy: Forbid do?', back: 'Forbid skips the new run while one is still going.' },
    { front: 'Are Secrets encrypted?', back: "Secret values are base64-encoded. That's encoding, not encryption." },
  ],
  quiz: [
    {
      q: 'A readiness probe fails. What happens to the container?',
      options: ['It is restarted', 'Failure removes it from Service endpoints without restarting.', 'The node is drained', 'The Pod is deleted'],
      answer: 1,
      evidence: 'Readiness: should it get traffic? Failure removes it from Service endpoints without restarting.',
    },
    {
      q: 'A Pod sets memory requests equal to limits and CPU requests with no CPU limit. What QoS class is it?',
      options: ['Guaranteed', 'Best-Effort', 'Burstable', 'Critical'],
      answer: 2,
      evidence: "KP's recommended shape: memory request == limit, CPU request only -> still Burstable",
    },
    {
      q: 'Last night\'s CronJob is still running when the next run is due. Which policy cancels the old run?',
      options: ['Allow', 'Forbid', 'Suspend', 'Replace cancels the running one.'],
      answer: 3,
      evidence: 'Replace cancels the running one.',
    },
    {
      q: 'What can KEDA do that HPA on CPU cannot?',
      options: ['scale to zero', 'Add nodes', 'Change requests', 'Roll back a Deployment'],
      answer: 0,
      evidence: 'KEDA scales on external metrics pulled from systems such as Kafka lag or queue depth, and can scale to zero.',
    },
  ],
  reels: [
    { hook: 'Why your Spark pod died', lines: ['CPU is compressible. Over-use is throttled.', "Memory is incompressible. Over the limit, the container is killed, because there's no way to ask a process to give memory back.", 'Memory: set requests equal to limits.'] },
    { hook: 'CronJobs that overlap', lines: ['Allow (the default) lets runs overlap.', 'Forbid skips the new run while one is still going.', 'Replace cancels the running one.'] },
  ],
}
