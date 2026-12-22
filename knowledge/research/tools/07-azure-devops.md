---
topic: "Azure DevOps (Azure Pipelines for data projects)"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. Azure DevOps is a hosted service and was not run
  here. The ```python block only parses our example pipeline YAML with PyYAML
  to check it is well-formed and has the stage -> job -> step shape the book
  describes; it does not prove Azure Pipelines would accept it.
sources:
  AZP: "Piti Champeethong & Roberto Mardeni, Implementing CI/CD Using Azure Pipelines (Packt, 2023). https://learning.oreilly.com/library/view/-/9781804612491/"
  ADFX: "Richard Swinbank, Azure Data Factory by Example (Apress, 2024), ch10 Publishing to ADF. https://learning.oreilly.com/library/view/-/9798868802188/"
  ADFC: "Dmitry Foshin & Tonya Chernyshova, Azure Data Factory Cookbook, 2nd ed. (Packt, 2024), ch9. https://learning.oreilly.com/library/view/-/9781803246598/"
coverage_note: >
  Azure DevOps Explained 2e (2026) had only 2 chapters available, and the
  AZ-400 guide (2026) is early access with 3 chapters, so we used AZP as the
  main source.
---

# Azure DevOps for data engineering

Azure DevOps runs CI/CD for data projects: YAML pipelines of stages, jobs and steps, variable groups and service connections, IaC, quality gates and ADF deployment.

## 1. Services and pipeline anatomy

**Azure DevOps services** [AZP ch1 §Introducing Azure DevOps, §Exploring the key components, §Understanding the YAML structure of Azure Pipelines]
- Boards (work tracking), Repos (Git), **Pipelines** (CI/CD), Test Plans and Artifacts.

**Pipeline hierarchy:** **pipeline → stages → jobs → steps**.
- A **trigger** starts a run, e.g. a push to `main`.
- A **stage** groups jobs. You can **rerun just the failed jobs of a stage** instead of the whole pipeline.
- A **job** is steps run on one agent, so different jobs can use different operating systems.
- A **step** is the smallest unit: a **task** (prebuilt) or a **script** (CLI, PowerShell, Bash).
- An **agent** runs a job: **Microsoft-hosted** (in the "Azure Pipelines" pool) or **self-hosted**, organized into **agent pools**.
- By convention, the definition lives in `azure-pipelines.yml` in the repo.

## 2. YAML vs classic, templates, expressions

**Why YAML** [AZP ch4 §YAML template reuse, §YAML template expressions, §Advantages and limitations of YAML-based pipelines; ch12 §Best practices]
- YAML pipelines are **code**: versioned, branched and reviewed with the project. Less configuration drift.
- You can **turn off classic pipelines** at organization or project level to enforce YAML.

**Limits of YAML**
- Learning curve.
- **Not portable** to other CI/CD tools.
- The expanded YAML can be at most **4 MB**.
- Later release stages can be hard to validate before you deploy to them.

**Templates.** Reusable **steps, jobs or stages**, with **parameters**. Example: the same build steps used on a Linux and a Windows agent.

**Template expressions**
- Literals and variables.
- Functions such as `coalesce`, `contains`, `eq`, `format`.
- Job-status functions and conditional insertion.
- **`each`** loops over parameters.
- Dependencies on earlier jobs or stages, including their output variables.

```python
import yaml

# Illustrative pipeline for a Python data project, using only constructs AZP describes
# (trigger branches, Microsoft-hosted pool, stages/jobs/steps, script + task steps,
# a variable group, a parameterized template). Parsed here, not run on Azure DevOps.
pipeline = yaml.safe_load("""
trigger:
  branches:
    include: [main]
variables:
  - group: data-platform-dev        # variable group from Pipelines > Library
stages:
  - stage: build
    jobs:
      - job: test_and_package
        pool:
          vmImage: ubuntu-latest
        steps:
          - script: python -m pip install -e .[test] && python -m pytest
            displayName: Unit tests
          - script: python -m pip wheel --no-deps -w dist .
            displayName: Build wheel
  - stage: deploy_dev
    dependsOn: build
    jobs:
      - job: deploy
        steps:
          - template: templates/deploy-steps.yml
            parameters:
              environment: dev
""")
assert pipeline["trigger"]["branches"]["include"] == ["main"]
assert [s["stage"] for s in pipeline["stages"]] == ["build", "deploy_dev"]
build_steps = pipeline["stages"][0]["jobs"][0]["steps"]
assert all("script" in s or "task" in s or "template" in s for s in build_steps)
assert pipeline["stages"][1]["jobs"][0]["steps"][0]["parameters"] == {"environment": "dev"}
```

## 3. Variables, secrets, service connections

**Service connections** [AZP ch3 §Creating a service connection for Azure resources, §Creating a variable group library, §Uploading and selecting a secret file; ch12 §Common pitfalls, §Best practices]
- Pipelines authenticate to Azure through a **service connection**, backed by an app registration / service principal.
- AWS and others are supported too. [AZP ch8]

**Variable groups** (Pipelines → Library)
- Share values across pipelines and change them in one place.
- Mark secrets as **secret**. Store **secure files** for certificates and keys.

**Permissions**
- A pipeline that can't read a variable group or secret file **won't run**.
- Grant access **to selected pipelines only** (recommended), not to all pipelines.

## 4. Infrastructure as code from pipelines

**IaC from a pipeline** [AZP ch8 §Understanding IaC, §Working with ARM templates, §Working with AWS CloudFormation, §Working with Terraform]
- Validate and deploy **ARM templates** (Azure), **CloudFormation** (AWS) or **Terraform** (Marketplace extension).
- Each authenticates through a service connection.
- Terraform details: see [[16-terraform]].

## 5. Testing and quality gates

**Testing in the pipeline** [AZP ch6 §Including automated tests for your build, §Installing a code quality assessment tool, SonarQube, §Integrating with Jenkins…]
- Run automated tests in the build.
- Add static analysis, e.g. SonarQube via an extension and service connection.
- Azure Pipelines can also consume **Jenkins artifacts** in release pipelines.

For data projects, combine this with data-quality gates ([[07-system-design]] 7.6) and packaging ([[07-system-design]] 7.8).

## 6. Azure Data Factory CI/CD with Azure DevOps

**Book workflow** [ADFX ch10 §Automate Publishing to Another Factory, §Feature Branch Workflow, §Azure Data Factory Utilities, §Understand Deployment Parameters; ch11 §Managing Triggers in Automated Deployments; ADFC ch9]
1. Develop in a **feature branch** of the factory's Git repo.
2. Open a pull request to `main`.
3. A YAML pipeline installs Node.js and **`@microsoft/azure-data-factory-utilities`**. It **validates** the factory and **builds the ARM template**.
4. It deploys to test and prod factories, with **deployment parameters** per environment.
5. It **stops active triggers before** deploying and **restarts them after**, with `AzurePowerShell@5` running `Get-/Stop-/Start-AzDataFactoryV2Trigger`. Updating an active trigger can fail the deployment.

## 7. Pitfalls and practices

**Common pitfalls** [AZP ch12 §Common pitfalls, §Best practices]
- **Job stuck "queued"**: no free agent, not enough **parallel jobs**, or unmet agent demands.
- **Pipeline never starts**: wrong **branch filter** in the YAML, or the trigger is disabled.
- **Permission errors** on variable groups or secure files.

**Practices**
- YAML over classic.
- Put repeated tasks in **template files**.
- Split long work into **more stages**. Keep pipelines small and focused.
- Microsoft-hosted agents are modest: **2 vCPU / 7 GB RAM / 14 GB SSD** on Linux and Windows, **3 vCPU / 14 GB / 14 GB** on macOS. Use **self-hosted** agents for heavy or incremental builds, since their filesystem persists between builds.
- Use variable groups and secrets instead of copying values around.
