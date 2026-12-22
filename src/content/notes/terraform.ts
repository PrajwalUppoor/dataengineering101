import type { Module } from '../types'

export const terraform: Module = {
  num: 40,
  slug: 'terraform',
  title: 'Terraform',
  file: 'research/tools/16-terraform.md',
  books: ["Yevgeniy Brikman, Terraform: Up & Running, 3rd ed. (O'Reilly, 2022)", "Kerim Satirli & Taylor Dolezal, Terraform Cookbook (O'Reilly, 2024)"],
  summary: 'Terraform is a declarative provisioning tool: shared, locked and isolated state, versioned modules, count vs for_each, secrets that still land in state, testing layers and a team workflow.',
  minutes: 13,
  sections: [
    {
      heading: 'Where Terraform fits',
      cite: 'TFUR ch1 §What Is Infrastructure as Code?, §How Does Terraform Compare to Other IaC Tools?, §Use of Multiple Tools Together',
      points: [
        'Provisioning tools. Terraform is one.',
        'Procedural vs declarative. Terraform is declarative: you describe the end state.',
        'Teams often pair them, e.g. provisioning plus server templating, or provisioning plus orchestration.',
      ],
    },
    {
      heading: 'State',
      cite: 'TFUR ch3 §What Is Terraform State?, §The State File Is a Private API, §Shared Storage for State Files, §Isolation via Workspaces, §Isolation via File Layout',
      viz: 'tf-lock',
      points: [
        'Terraform records what it created in terraform.tfstate: JSON mapping config resources to real IDs.',
        'The format is a private API. Never hand-edit it or parse it in your own code. Use terraform import / terraform state commands.',
        'Shared storage so everyone sees the same state.',
        'Locking, otherwise concurrent apply runs race and corrupt state.',
        'Isolation between environments.',
        "It's easy to run with stale state, Git has no locking, and state holds secrets in plain text.",
        'Workspaces are unsuitable for isolating environments',
        'TFUR prefers separate folders per environment, each with its own backend and access controls.',
      ],
      callout: 'TFUR is from 2022 (Terraform 1.2); backend and locking options have changed since, so check current HashiCorp docs before copying backend config.',
    },
    {
      heading: 'Modules',
      cite: 'TFUR ch4 §Module Inputs, §Module Locals, §Module Outputs, §Module Gotchas, §Module Versioning',
      points: [
        'A folder of .tf files is a module.',
        'Inputs are variables, locals are internal names, and outputs are exported values.',
        'Pin module versions, e.g. Git tags. Environments can then run different versions, such as prod on the last stable release.',
        'File paths are relative to where you run the command, so use path.module.',
        'Prefer separate resources over inline blocks so callers can extend them.',
      ],
    },
    {
      heading: 'Loops and the count trap',
      cite: 'TFUR ch5 §Loops with the count Parameter, §Loops with for_each Expressions, §Conditionals with the count Parameter, §Terraform Gotchas, §Refactoring Can Be Tricky, §Valid Plans Can Fail',
      viz: 'tf-count',
      points: [
        'count makes an array of resources addressed by index.',
        'If you remove an item from the middle of the list, Terraform deletes every resource after it and re-creates them, because their indexes shifted.',
        'for_each makes a map keyed by value. Removing one item touches only that item.',
        'Renaming a resource looks like destroy-and-create.',
        "Use terraform state mv, or the moved block (added in Terraform 1.1), to tell Terraform it's the same object.",
        'A clean plan can still fail at apply, e.g. when a resource already exists outside Terraform. Import existing resources first.',
      ],
      pylab: {
        title: 'Address users by key, not index',
        task: 'With count, removing "trinity" from the middle of the list also replaces "morpheus". Write addresses_for_each so each resource is keyed by its name, like for_each. Then the plan should destroy only trinity.',
        setup: `def addresses_count(names):
    return {f"aws_iam_user.example[{i}]": n for i, n in enumerate(names)}

def plan(before, after):
    changes = []
    for addr in before.keys() | after.keys():
        if addr not in after: changes.append(("destroy", addr))
        elif addr not in before: changes.append(("create", addr))
        elif before[addr] != after[addr]: changes.append(("replace", addr))
    return sorted(changes)

old, new = ["neo", "trinity", "morpheus"], ["neo", "morpheus"]`,
        start: `def addresses_for_each(names):
    return addresses_count(names)

for change in plan(addresses_for_each(old), addresses_for_each(new)):
    print(*change)`,
        solution: `def addresses_for_each(names):
    return {f'aws_iam_user.example["{n}"]': n for n in names}

for change in plan(addresses_for_each(old), addresses_for_each(new)):
    print(*change)`,
        expect: `destroy aws_iam_user.example["trinity"]`,
      },
    },
    {
      heading: 'Secrets',
      cite: 'TFUR ch6 §Secret Management Basics, §Resources and Data Sources, §State files, §Plan files; TFCB ch7 §7.1 Dealing with Sensitive Data in Terraform, §7.2 Retrieving Key-Values from HashiCorp Vault, §7.9 Dynamic Secrets with HashiCorp Vault, §7.10 Securing Secret Injection in CI/CD Pipelines',
      viz: 'tf-secrets',
      points: [
        "Don't put secrets in plain-text .tf files.",
        'Supply them through environment variables, encrypted files (KMS and similar), or a secret store (Vault, AWS Secrets Manager).',
        'For CI, prefer roles or OIDC over stored long-lived keys.',
        'Whatever method you use, secrets passed to resources end up in plain text in the state file and in saved plan files (terraform plan -out).',
        'sensitive = true on a variable hides it from Terraform output (TFCB 7.1). It does not remove it from state, per TFUR ch6.',
        'TFCB covers reading key-values from Vault and dynamic secrets: short-lived credentials generated per run.',
      ],
    },
    {
      heading: 'Testing',
      cite: 'TFUR ch9 §Manual Testing Basics, §Cleaning Up After Tests, §Unit Tests, §Integration Tests, §End-to-End Tests, §Static analysis, §Plan testing',
      points: [
        'Test in isolated sandbox accounts, ideally one per developer, and clean them up regularly.',
        "You can't do pure unit testing for Terraform. Its \"unit tests\" deploy real infrastructure, e.g. with Terratest.",
      ],
      exercise: {
        kind: 'sort',
        prompt: 'Does this testing layer deploy real infrastructure?',
        buckets: ['Deploys real infrastructure', 'No writes'],
        items: [
          { text: 'Terratest', bucket: 0 },
          { text: 'Integration and end-to-end tests', bucket: 0 },
          { text: 'terraform validate', bucket: 1 },
          { text: 'tflint', bucket: 1 },
          { text: 'Plan testing', bucket: 1 },
        ],
      },
    },
    {
      heading: 'Team workflow',
      cite: 'TFUR ch10 §The Golden Rule of Terraform, §The trouble with branches, §Live repo and modules repo, §Promote artifacts across environments',
      points: [
        "The main branch of the live repository should be a 1:1 representation of what's actually deployed in production.",
        'No out-of-band changes. Health check: terraform plan in random folders should say "no changes".',
        "Separate the modules repo (versioned building blocks) from the live repo (what's deployed per environment).",
        "Avoid applying from long-lived branches: there's one real environment but many branches.",
        'Promote the same versioned artifact through dev, stage and prod.',
      ],
    },
  ],
  flashcards: [
    { front: 'What does terraform.tfstate hold?', back: 'JSON mapping config resources to real IDs.' },
    { front: 'Why keep state out of Git?', back: "It's easy to run with stale state, Git has no locking, and state holds secrets in plain text." },
    { front: 'Why not use workspaces to isolate environments?', back: 'All workspaces share one backend and its credentials.' },
    { front: 'What happens when you remove an item from the middle of a count list?', back: 'Terraform deletes every resource after it and re-creates them, because their indexes shifted.' },
    { front: 'Does sensitive = true keep a secret out of state?', back: 'It does not remove it from state, per TFUR ch6.' },
    { front: 'What is the Golden Rule of Terraform?', back: "The main branch of the live repository should be a 1:1 representation of what's actually deployed in production." },
    { front: 'How do you rename a resource without destroying it?', back: "Use terraform state mv, or the moved block (added in Terraform 1.1), to tell Terraform it's the same object." },
  ],
  quiz: [
    {
      q: 'Two engineers run terraform apply at the same time against a backend with no locking. What can happen?',
      options: ['concurrent apply runs race and corrupt state', 'The second apply is queued', 'Terraform merges both plans', 'Nothing; state is append-only'],
      answer: 0,
      evidence: 'Locking, otherwise concurrent apply runs race and corrupt state.',
    },
    {
      q: 'You remove one name from a list used with for_each. What does the plan touch?',
      options: ['Every resource after it', 'Every resource', 'Removing one item touches only that item.', 'Nothing'],
      answer: 2,
      evidence: 'for_each makes a map keyed by value. Removing one item touches only that item.',
    },
    {
      q: 'Where does a database password passed from Vault end up?',
      options: ['Only in Vault', 'in plain text in the state file and in saved plan files', 'Only in the CLI output', 'Nowhere; Terraform discards it'],
      answer: 1,
      evidence: 'Whatever method you use, secrets passed to resources end up in plain text in the state file and in saved plan files (terraform plan -out).',
    },
    {
      q: 'terraform plan is clean. Can apply still fail?',
      options: ['No, plans are guarantees', 'Only with count', 'Only on Azure', 'A clean plan can still fail at apply'],
      answer: 3,
      evidence: 'A clean plan can still fail at apply, e.g. when a resource already exists outside Terraform.',
    },
  ],
  reels: [
    { hook: 'The count trap', lines: ['count makes an array of resources addressed by index.', 'If you remove an item from the middle of the list, Terraform deletes every resource after it and re-creates them, because their indexes shifted.', 'for_each makes a map keyed by value.'] },
    { hook: 'Secrets still leak', lines: ['sensitive = true on a variable hides it from Terraform output', 'It does not remove it from state, per TFUR ch6.', 'lock down access to it as tightly as the secrets themselves'] },
  ],
}
