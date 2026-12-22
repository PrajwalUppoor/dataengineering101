import type { Module } from '../types'

export const adf: Module = {
  num: 37,
  slug: 'azure-data-factory',
  title: 'Azure Data Factory',
  file: 'research/tools/06-azure-data-factory.md',
  books: ['Richard Swinbank, Azure Data Factory by Example: Practical Implementation for Data Engineers (Apress, 2024)', 'Dmitry Foshin & Tonya Chernyshova, Azure Data Factory Cookbook, 2nd ed. (Packt, 2024)'],
  summary: 'Azure Data Factory is a managed integration service: pipelines of activities, expressions and parameters, control flow, integration runtimes, triggers and CI/CD.',
  minutes: 14,
  sections: [
    {
      heading: 'Building blocks',
      cite: 'ADFX ch3 Key Concepts; ch5 Key Concepts; ch8 Key Concepts',
      points: [
        'Pipelines contain activities.',
        'Datasets describe data, and they point at linked services, which hold connections.',
        'Integration runtimes (IRs) provide the compute.',
        'Triggers start pipeline runs.',
        'Values go source type → interim ADF type → sink type, which decouples the two type systems.',
        'Power is allocated in Data Integration Units (DIUs). Cost is DIUs × duration.',
        'The degree of parallelism can be set by hand, but the book advises against it.',
        "ADF's visual transformations, run on Spark. Their expression language differs from pipeline expressions.",
        'Debug clusters have a default 1-hour TTL.',
      ],
    },
    {
      heading: 'Expressions, variables and parameters',
      cite: 'ADFX ch4 Key Concepts',
      points: [
        'Evaluated at run time. Types: string, integer, float, boolean, array, dictionary.',
        'A literal string starting with @ must be escaped as @@.',
        "$$FILEPATH and $$COLUMN add lineage columns in Copy, but can't be used in pipeline expressions.",
        "Breakpoints run up to an activity in debug mode only. Execution can't be resumed from them.",
        'A default value makes a parameter optional. Parameterized datasets and linked services can be reused across many sources.',
        "Keep them in Azure Key Vault. ADF reads them with its managed identity.",
      ],
      table: {
        head: ['Scope', 'Syntax', 'When the value is set'],
        rows: [
          ['Pipeline', 'pipeline().parameters.X', 'At run time'],
          ['Dataset', 'dataset().X', 'At run time'],
          ['Linked service', 'linkedService().X', 'At run time'],
          ['Global', 'pipeline().globalParameters.X', 'Development time (a constant)'],
        ],
      },
    },
    {
      heading: "Control flow and a pipeline's outcome",
      cite: 'ADFX ch6 Key Concepts, §Understand Pipeline Outcome, §Ensure Parallelizability',
      viz: 'adf-outcome',
      points: [
        'With several predecessors, each must meet one of its conditions.',
        "Several conditions on the same predecessor are OR'd.",
        'Look at the leaf activities, those with no successors.',
        'A skipped leaf is replaced by its predecessor.',
        'If any leaf (after that replacement) failed, the pipeline failed.',
        'Switch: up to 25 cases plus a default.',
        'Until runs at least once and never in parallel.',
        "Nesting: loops can't contain loops, and conditionals can't contain conditionals. The workaround is Execute Pipeline.",
      ],
      pylab: {
        title: 'Decide the pipeline outcome',
        task: 'Implement the book\'s rule: look at the leaf activities, replace a skipped leaf by its predecessor, and fail the pipeline if any of those failed. The starting code fails whenever any activity failed, which gets the second example wrong.',
        setup: `examples = [
    ({"A1": ["A2", "A3"]}, {"A1": "Failed", "A2": "Succeeded", "A3": "Skipped"}),  # Fig 6-9
    ({"A1": ["A2"]}, {"A1": "Failed", "A2": "Succeeded"}),                         # Fig 6-10
    ({"A1": ["A2"]}, {"A1": "Succeeded", "A2": "Succeeded"}),
]`,
        start: `def pipeline_outcome(edges, status):
    return "Failed" if "Failed" in status.values() else "Succeeded"

for edges, status in examples:
    print(pipeline_outcome(edges, status))`,
        solution: `def pipeline_outcome(edges, status):
    preds = {a: [p for p, succ in edges.items() if a in succ] for a in status}
    leaves = [a for a in status if not edges.get(a)]
    effective = set()
    def resolve(a):
        if status[a] == "Skipped":
            for p in preds[a]:
                resolve(p)
        else:
            effective.add(a)
    for leaf in leaves:
        resolve(leaf)
    return "Failed" if any(status[a] == "Failed" for a in effective) else "Succeeded"

for edges, status in examples:
    print(pipeline_outcome(edges, status))`,
        expect: `Failed
Succeeded
Succeeded`,
      },
    },
    {
      heading: 'ForEach and parallel safety',
      cite: 'ADFX ch6 Key Concepts, §Understand Pipeline Outcome, §Ensure Parallelizability',
      viz: 'adf-foreach',
      points: [
        'ForEach runs iterations in parallel by default, but sequentially in debug mode, so race conditions can stay hidden during development.',
        'A ForEach only scales if iterations are isolated.',
        "The book's example: a pre-copy TRUNCATE on a shared staging table breaks parallel runs. Each run should clean up only its own rows.",
        'Fail activity raises an error on purpose.',
        'Copy fault tolerance sends bad rows to a log file without aborting the whole load.',
      ],
    },
    {
      heading: 'Integration runtimes',
      cite: 'ADFX ch8 Key Concepts',
      points: [
        'Azure IR: serverless. Runs Copy and Data flow, and dispatches external activities.',
        'AutoResolveIntegrationRuntime exists in every factory. Its region is chosen at run time, and its data-flow clusters have TTL 0.',
        'VNet must be decided when the IR is created.',
        'Managed private endpoints: reach storage that has public access turned off.',
        'Self-hosted IR: installed on your own servers to reach private or on-prem sources. It belongs to one factory; other factories use it through shared → linked IRs.',
        'Azure-SSIS IR: runs SSIS packages on a managed VM cluster.',
      ],
    },
    {
      heading: 'Triggers',
      cite: 'ADFX ch11 Key Concepts, §Advanced Features, §Managing Triggers in Automated Deployments',
      viz: 'adf-tumbling',
      points: [
        'Schedule trigger: wall-clock recurrence. Reusable by many pipelines.',
        'Fixed windows from a start date. It also runs past windows, giving backfills.',
        'Pass @triggerOutputs().windowStartTime and windowEndTime into the pipeline for time-sliced loads.',
        'Prevent overlapping runs with a self-dependency and concurrency 1.',
        'Storage event trigger: fires on blob created or deleted, via Event Grid.',
        "They don't run in debug. They must be published.",
      ],
      code: `"parameters": {
  "WindowStart": "@triggerOutputs().windowStartTime",
  "WindowEnd":   "@triggerOutputs().windowEndTime"
}`,
    },
    {
      heading: 'Git, publishing and CI/CD',
      cite: 'ADFX ch10 §Publish Factory Resources, §Understand Deployment Parameters, §Feature Branch Workflow, §Azure Data Factory Utilities; ADFC ch9',
      points: [
        'A Git-enabled factory saves each resource as a JSON file in a collaboration branch (usually main). Feature branches give isolation.',
        'Publishing produces an ARM template.',
        "Deployment parameters, chosen by the factory's parameterization template, carry environment-specific values such as Key Vault, storage and SQL endpoints into test and prod.",
        'Active triggers can break a deployment. Stop them first and restart them afterwards',
      ],
      exercise: {
        kind: 'order',
        prompt: 'Put the automated CI/CD steps in order.',
        steps: [
          'A pull request is merged to main.',
          'An Azure DevOps pipeline installs Node.js and the @microsoft/azure-data-factory-utilities npm package.',
          'It validates the factory and generates the ARM template without opening ADF Studio.',
          'It deploys to the target factory.',
        ],
      },
    },
    {
      heading: 'Monitoring and best practices',
      cite: 'ADFX ch12 Key Concepts; ADFC ch10 §Monitoring pipeline runs…, §Rerunning activities, §Configuring alerts',
      points: [
        'Pipeline annotations and activity user properties show up in run logs, for filtering.',
        'Diagnostic settings send logs and metrics to a Log Analytics workspace (queried with KQL), to storage, or to Event Hubs.',
        'Failed activities can be rerun from the failure point, and debug mode helps investigate.',
        'Metadata-driven ("meta") ETL: a control table lists sources and targets, and one parameterized pipeline loops over it.',
        'The CDC resource continuously syncs only changed data.',
      ],
    },
  ],
  flashcards: [
    { front: 'How do you write a literal string that starts with @?', back: 'A literal string starting with @ must be escaped as @@.' },
    { front: 'Which activities decide a pipeline\'s outcome?', back: 'Look at the leaf activities, those with no successors.' },
    { front: 'What happens to a skipped leaf?', back: 'A skipped leaf is replaced by its predecessor.' },
    { front: 'Why can a ForEach race condition hide during development?', back: 'ForEach runs iterations in parallel by default, but sequentially in debug mode' },
    { front: 'Which trigger runs past windows?', back: 'Fixed windows from a start date. It also runs past windows, giving backfills.' },
    { front: 'How do you stop tumbling windows overlapping?', back: 'Prevent overlapping runs with a self-dependency and concurrency 1.' },
    { front: 'What does publishing produce?', back: 'Publishing produces an ARM template.' },
  ],
  quiz: [
    {
      q: 'Copy fails, the on-failure logger succeeds, and the on-success logger is skipped. What is the pipeline status?',
      options: ['Succeeded', 'Skipped', 'Cancelled', 'Failed'],
      answer: 3,
      evidence: 'Consequence: a classic "on success → log OK / on failure → log error" pair still reports a failed pipeline when the main activity fails, because one logger is always skipped.',
    },
    {
      q: 'Which parameter scope is fixed at development time?',
      options: ['Pipeline', 'Global', 'Dataset', 'Linked service'],
      answer: 1,
      evidence: 'Development time (a constant)',
    },
    {
      q: 'Your trigger works in the portal but never fires in debug. Why?',
      options: ["They don't run in debug. They must be published.", 'Triggers need a self-hosted IR', 'Debug needs a tumbling window', 'Triggers only fire on Fridays'],
      answer: 0,
      evidence: "They don't run in debug. They must be published.",
    },
    {
      q: 'Which integration runtime reaches on-premises sources?',
      options: ['AutoResolveIntegrationRuntime', 'Azure-SSIS IR', 'Self-hosted IR: installed on your own servers to reach private or on-prem sources.', 'Airflow IR'],
      answer: 2,
      evidence: 'Self-hosted IR: installed on your own servers to reach private or on-prem sources.',
    },
  ],
  reels: [
    { hook: 'The skipped-leaf rule', lines: ['Look at the leaf activities, those with no successors.', 'A skipped leaf is replaced by its predecessor.', 'If any leaf (after that replacement) failed, the pipeline failed.'] },
    { hook: 'Races that debug hides', lines: ['ForEach runs iterations in parallel by default, but sequentially in debug mode, so race conditions can stay hidden during development.', 'A ForEach only scales if iterations are isolated.', 'Each run should clean up only its own rows.'] },
  ],
}
