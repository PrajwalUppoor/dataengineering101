import type { Module } from '../types'

export const azureDevops: Module = {
  num: 38,
  slug: 'azure-devops',
  title: 'Azure DevOps',
  file: 'research/tools/07-azure-devops.md',
  books: ['Piti Champeethong & Roberto Mardeni, Implementing CI/CD Using Azure Pipelines (Packt, 2023)', 'Richard Swinbank, Azure Data Factory by Example (Apress, 2024), ch10 Publishing to ADF', 'Dmitry Foshin & Tonya Chernyshova, Azure Data Factory Cookbook, 2nd ed. (Packt, 2024), ch9'],
  summary: 'Azure DevOps runs CI/CD for data projects: YAML pipelines of stages, jobs and steps, variable groups and service connections, IaC, quality gates and ADF deployment.',
  minutes: 12,
  sections: [
    {
      heading: 'Services and pipeline anatomy',
      cite: 'AZP ch1 §Introducing Azure DevOps, §Exploring the key components, §Understanding the YAML structure of Azure Pipelines',
      viz: 'ado-pipeline',
      points: [
        'Boards (work tracking), Repos (Git), Pipelines (CI/CD), Test Plans and Artifacts.',
        'Pipeline hierarchy: pipeline → stages → jobs → steps.',
        'A trigger starts a run, e.g. a push to main.',
        'A stage groups jobs. You can rerun just the failed jobs of a stage instead of the whole pipeline.',
        'A job is steps run on one agent, so different jobs can use different operating systems.',
        'A step is the smallest unit: a task (prebuilt) or a script (CLI, PowerShell, Bash).',
        'An agent runs a job: Microsoft-hosted (in the "Azure Pipelines" pool) or self-hosted, organized into agent pools.',
        'By convention, the definition lives in azure-pipelines.yml in the repo.',
      ],
    },
    {
      heading: 'YAML, templates and expressions',
      cite: 'AZP ch4 §YAML template reuse, §YAML template expressions, §Advantages and limitations of YAML-based pipelines; ch12 §Best practices',
      points: [
        'YAML pipelines are code: versioned, branched and reviewed with the project. Less configuration drift.',
        'You can turn off classic pipelines at organization or project level to enforce YAML.',
        'Not portable to other CI/CD tools.',
        'The expanded YAML can be at most 4 MB.',
        'Reusable steps, jobs or stages, with parameters.',
        'each loops over parameters.',
      ],
      pylab: {
        title: 'Check a pipeline definition',
        task: 'This azure-pipelines.yml should run on pushes to main and deploy only after the build stage. The checker parses it with PyYAML and prints what it found. Fix the YAML: include main in the trigger branches and make deploy_dev depend on build.',
        packages: ['pyyaml'],
        setup: `import yaml
def check(text):
    p = yaml.safe_load(text)
    print("trigger:", p["trigger"]["branches"]["include"])
    for s in p["stages"]:
        print("stage:", s["stage"], "dependsOn:", s.get("dependsOn"))`,
        start: `check("""
trigger:
  branches:
    include: [develop]
stages:
  - stage: build
    jobs:
      - job: test_and_package
        pool:
          vmImage: ubuntu-latest
        steps:
          - script: python -m pytest
  - stage: deploy_dev
    jobs:
      - job: deploy
        steps:
          - template: templates/deploy-steps.yml
""")`,
        solution: `check("""
trigger:
  branches:
    include: [main]
stages:
  - stage: build
    jobs:
      - job: test_and_package
        pool:
          vmImage: ubuntu-latest
        steps:
          - script: python -m pytest
  - stage: deploy_dev
    dependsOn: build
    jobs:
      - job: deploy
        steps:
          - template: templates/deploy-steps.yml
""")`,
        expect: `trigger: ['main']
stage: build dependsOn: None
stage: deploy_dev dependsOn: build`,
      },
    },
    {
      heading: 'Variables, secrets and service connections',
      cite: 'AZP ch3 §Creating a service connection for Azure resources, §Creating a variable group library, §Uploading and selecting a secret file; ch12 §Common pitfalls, §Best practices',
      points: [
        'Pipelines authenticate to Azure through a service connection, backed by an app registration / service principal.',
        'Share values across pipelines and change them in one place.',
        'Mark secrets as secret. Store secure files for certificates and keys.',
        "A pipeline that can't read a variable group or secret file won't run.",
        'Grant access to selected pipelines only (recommended), not to all pipelines.',
      ],
    },
    {
      heading: 'IaC and quality gates',
      cite: 'AZP ch8 §Understanding IaC, §Working with ARM templates, §Working with AWS CloudFormation, §Working with Terraform',
      points: [
        'Validate and deploy ARM templates (Azure), CloudFormation (AWS) or Terraform (Marketplace extension).',
        'Each authenticates through a service connection.',
        'Run automated tests in the build.',
        'Add static analysis, e.g. SonarQube via an extension and service connection.',
      ],
    },
    {
      heading: 'Azure Data Factory CI/CD',
      cite: 'ADFX ch10 §Automate Publishing to Another Factory, §Feature Branch Workflow, §Azure Data Factory Utilities, §Understand Deployment Parameters; ch11 §Managing Triggers in Automated Deployments; ADFC ch9',
      points: ['Updating an active trigger can fail the deployment.'],
      exercise: {
        kind: 'order',
        prompt: 'Put the book\'s ADF release workflow in order.',
        steps: [
          "Develop in a feature branch of the factory's Git repo.",
          'Open a pull request to main.',
          'It validates the factory and builds the ARM template.',
          'It deploys to test and prod factories, with deployment parameters per environment.',
        ],
      },
    },
    {
      heading: 'Pitfalls and practices',
      cite: 'AZP ch12 §Common pitfalls, §Best practices',
      viz: 'ado-queue',
      points: [
        'Job stuck "queued": no free agent, not enough parallel jobs, or unmet agent demands.',
        'Pipeline never starts: wrong branch filter in the YAML, or the trigger is disabled.',
        'Put repeated tasks in template files.',
        'Split long work into more stages. Keep pipelines small and focused.',
        'Microsoft-hosted agents are modest: 2 vCPU / 7 GB RAM / 14 GB SSD on Linux and Windows, 3 vCPU / 14 GB / 14 GB on macOS.',
        'Use self-hosted agents for heavy or incremental builds, since their filesystem persists between builds.',
      ],
    },
  ],
  flashcards: [
    { front: 'What is the Azure Pipelines hierarchy?', back: 'Pipeline hierarchy: pipeline → stages → jobs → steps.' },
    { front: 'What runs on one agent?', back: 'A job is steps run on one agent, so different jobs can use different operating systems.' },
    { front: 'What can you rerun after a stage fails?', back: 'You can rerun just the failed jobs of a stage instead of the whole pipeline.' },
    { front: 'How big can expanded YAML be?', back: 'The expanded YAML can be at most 4 MB.' },
    { front: 'How should you grant access to a variable group?', back: 'Grant access to selected pipelines only (recommended), not to all pipelines.' },
    { front: 'Why is a job stuck in "queued"?', back: 'no free agent, not enough parallel jobs, or unmet agent demands.' },
    { front: 'When should you use self-hosted agents?', back: 'Use self-hosted agents for heavy or incremental builds, since their filesystem persists between builds.' },
  ],
  quiz: [
    {
      q: 'You push to a feature branch and the pipeline does not start. What is the first thing to check?',
      options: ['The agent size', 'wrong branch filter in the YAML', 'The SonarQube token', 'The 4 MB limit'],
      answer: 1,
      evidence: 'Pipeline never starts: wrong branch filter in the YAML, or the trigger is disabled.',
    },
    {
      q: 'What is the smallest unit of a pipeline?',
      options: ['A step is the smallest unit', 'A job', 'A stage', 'A trigger'],
      answer: 0,
      evidence: 'A step is the smallest unit: a task (prebuilt) or a script (CLI, PowerShell, Bash).',
    },
    {
      q: 'Which is a limitation of YAML pipelines?',
      options: ['They cannot be versioned', 'They cannot use templates', 'They only run on Windows', 'Not portable to other CI/CD tools.'],
      answer: 3,
      evidence: 'Not portable to other CI/CD tools.',
    },
    {
      q: 'Deploying an ADF factory fails while triggers are active. What does the book do?',
      options: ['Deletes the triggers', 'Deploys twice', 'stops active triggers before deploying and restarts them after', 'Switches to classic pipelines'],
      answer: 2,
      evidence: 'Updating an active trigger can fail the deployment.',
    },
  ],
  reels: [
    { hook: 'Pipelines in four words', lines: ['Pipeline hierarchy: pipeline → stages → jobs → steps.', 'A job is steps run on one agent', 'A step is the smallest unit: a task (prebuilt) or a script (CLI, PowerShell, Bash).'] },
    { hook: 'Why is my job queued?', lines: ['Job stuck "queued": no free agent, not enough parallel jobs, or unmet agent demands.', 'Microsoft-hosted agents are modest', 'Use self-hosted agents for heavy or incremental builds'] },
  ],
}
