---
topic: "Terraform (infrastructure as code) for data platforms"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. No Terraform binary or cloud account is available
  here, so no HCL was run; HCL is shown in text blocks marked "not executed".
  The Python blocks model two behaviours the book describes (count vs
  for_each addressing, and where secrets end up) and parse the book's state
  snippet as JSON. TFUR is from 2022 (Terraform 1.2); backend and locking
  options have changed since, so check current HashiCorp docs before copying
  backend config.
sources:
  TFUR: "Yevgeniy Brikman, Terraform: Up & Running, 3rd ed. (O'Reilly, 2022). https://learning.oreilly.com/library/view/-/9781098116736/"
  TFCB: "Kerim Satirli & Taylor Dolezal, Terraform Cookbook (O'Reilly, 2024). https://learning.oreilly.com/library/view/-/9781098108458/"
---

# Terraform

Terraform is a declarative provisioning tool: shared, locked and isolated state, versioned modules, count vs for_each, secrets that still land in state, testing layers and a team workflow.

## 1. Where Terraform fits

**Kinds of IaC tool** [TFUR ch1 §What Is Infrastructure as Code?, §How Does Terraform Compare to Other IaC Tools?, §Use of Multiple Tools Together]
- Ad hoc scripts.
- Configuration management tools.
- Server templating tools.
- Orchestration tools.
- **Provisioning** tools. Terraform is one.

**TFUR's comparison axes**
- Configuration management vs provisioning.
- **Mutable vs immutable** infrastructure.
- **Procedural vs declarative**. Terraform is declarative: you describe the end state.
- General-purpose language vs DSL.
- Master vs masterless, and agent vs agentless.

**Combining tools.** Teams often pair them, e.g. provisioning plus server templating, or provisioning plus orchestration.

## 2. State — the part that causes incidents

**What state is** [TFUR ch3 §What Is Terraform State?, §The State File Is a Private API, §Shared Storage for State Files, §Isolation via Workspaces, §Isolation via File Layout]
- Terraform records what it created in **`terraform.tfstate`**: JSON mapping config resources to real IDs.
- The format is a **private API**. Never hand-edit it or parse it in your own code. Use `terraform import` / `terraform state` commands.

**Why teams need more than a local file**
- **Shared storage** so everyone sees the same state.
- **Locking**, otherwise concurrent `apply` runs race and corrupt state.
- **Isolation** between environments.

**Don't keep state in Git.** It's easy to run with stale state, Git has no locking, and **state holds secrets in plain text**. Use a remote **backend**: TFUR uses S3 for storage and DynamoDB for locks.

**Workspaces vs separate folders**
- **Workspaces are unsuitable for isolating environments**:
  - All workspaces share one backend and its credentials.
  - They're invisible in the code.
  - So it's easy to apply to the wrong one.
- TFUR prefers **separate folders per environment, each with its own backend and access controls**. Go further and split by **component** (network vs apps), since parts change at different rates.

```python
import json

# The (truncated) state snippet printed in TFUR ch3 §What Is Terraform State?
state = json.loads("""{ "version": 4, "terraform_version": "1.2.3", "serial": 1,
  "lineage": "86545604-7463-4aa5-e9e8-a2a221de98d2", "outputs": {},
  "resources": [ { "mode": "managed", "type": "aws_instance", "name": "example",
    "provider": "provider[\\"registry.terraform.io/hashicorp/aws\\"]",
    "instances": [ { "schema_version": 1, "attributes": {
      "ami": "ami-0fb653ca2d3203ac1", "id": "i-0bc4bbe5b84387543", "instance_type": "t2.micro" } } ] } ] }""")
r = state["resources"][0]
assert f'{r["type"]}.{r["name"]}' == "aws_instance.example"          # config address ...
assert r["instances"][0]["attributes"]["id"] == "i-0bc4bbe5b84387543"  # ... mapped to the real-world ID
# (Reading state like this is fine for learning; TFUR: in real code use terraform commands, not the file.)
```

## 3. Modules

**Module basics** [TFUR ch4 §Module Inputs, §Module Locals, §Module Outputs, §Module Gotchas, §Module Versioning]
- A folder of `.tf` files is a module.
- **Inputs** are variables, **locals** are internal names, and **outputs** are exported values.
- Pin module **versions**, e.g. Git tags. Environments can then run different versions, such as prod on the last stable release.

**Gotchas**
- File paths are relative to where you run the command, so use `path.module`.
- Prefer separate resources over inline blocks so callers can extend them.

## 4. Loops, conditionals, and the count trap

**Loops** [TFUR ch5 §Loops with the count Parameter, §Loops with for_each Expressions, §Conditionals with the count Parameter, §Terraform Gotchas, §Refactoring Can Be Tricky, §Valid Plans Can Fail]
- **`count`** makes an **array** of resources addressed by index.
- If you remove an item from the **middle** of the list, Terraform **deletes every resource after it and re-creates them**, because their indexes shifted.
- **`for_each`** makes a **map** keyed by value. Removing one item touches only that item.

**Conditionals.** Built with `count = condition ? 1 : 0`, or filtered `for_each`/`for`.

**Refactoring**
- Renaming a resource looks like destroy-and-create.
- Use `terraform state mv`, or the **`moved` block** (added in Terraform 1.1), to tell Terraform it's the same object.

**Plans aren't guarantees.** A clean `plan` can still **fail at `apply`**, e.g. when a resource already exists outside Terraform. Import existing resources first.

```python
# Model of TFUR ch5's count vs for_each example (names from the book)
def addresses_count(names):    return {f"aws_iam_user.example[{i}]": n for i, n in enumerate(names)}
def addresses_for_each(names): return {f'aws_iam_user.example["{n}"]': n for n in names}

def plan(before, after):
    changes = []
    for addr in before.keys() | after.keys():
        if addr not in after: changes.append(("destroy", addr))
        elif addr not in before: changes.append(("create", addr))
        elif before[addr] != after[addr]: changes.append(("replace", addr))   # name is a force-new attribute
    return sorted(changes)

old, new = ["neo", "trinity", "morpheus"], ["neo", "morpheus"]           # remove from the middle
assert plan(addresses_count(old), addresses_count(new)) == [
    ("destroy", "aws_iam_user.example[2]"), ("replace", "aws_iam_user.example[1]")]   # morpheus churned
assert plan(addresses_for_each(old), addresses_for_each(new)) == [
    ("destroy", 'aws_iam_user.example["trinity"]')]                                  # only trinity goes
```

## 5. Secrets

**Never in code** [TFUR ch6 §Secret Management Basics, §Resources and Data Sources, §State files, §Plan files; TFCB ch7 §7.1 Dealing with Sensitive Data in Terraform, §7.2 Retrieving Key-Values from HashiCorp Vault, §7.9 Dynamic Secrets with HashiCorp Vault, §7.10 Securing Secret Injection in CI/CD Pipelines]
- Don't put secrets in plain-text `.tf` files.
- Supply them through **environment variables**, **encrypted files** (KMS and similar), or a **secret store** (Vault, AWS Secrets Manager).
- For CI, prefer roles or **OIDC** over stored long-lived keys.

**But state and plan files still hold them.** Whatever method you use, secrets passed to resources end up in **plain text in the state file** and in **saved plan files** (`terraform plan -out`). So:
- use a backend that **encrypts** state at rest and in transit (S3, GCS, Azure Blob);
- **lock down access** to it as tightly as the secrets themselves;
- treat plan files the same way.

**`sensitive = true`** on a variable hides it from Terraform **output** (TFCB 7.1). It does **not** remove it from state, per TFUR ch6.

**Vault.** TFCB covers reading key-values from Vault and **dynamic secrets**: short-lived credentials generated per run.

```python
import json

# Model: whichever way the secret arrives, the resource argument is written to state
def apply(resource_args, sensitive_vars):
    shown = {k: ("(sensitive value)" if k in sensitive_vars else v) for k, v in resource_args.items()}
    state = {"resources": [{"type": "aws_db_instance", "instances": [{"attributes": resource_args}]}]}
    return shown, json.dumps(state)

args = {"username": "admin", "password": "from-vault-123"}
cli_output, state_text = apply(args, sensitive_vars={"password"})
assert cli_output["password"] == "(sensitive value)"        # hidden on screen (TFCB 7.1)
assert "from-vault-123" in state_text                       # still plain text in state (TFUR ch6)
```

## 6. Testing

**TFUR's testing takeaways** [TFUR ch9 §Manual Testing Basics, §Cleaning Up After Tests, §Unit Tests, §Integration Tests, §End-to-End Tests, §Static analysis, §Plan testing]
- Test in **isolated sandbox** accounts, ideally one per developer, and **clean them up regularly**.
- **You can't do pure unit testing for Terraform.** Its "unit tests" deploy real infrastructure, e.g. with Terratest.

**Cheaper layers**
- **Static analysis** parses without executing: `terraform validate`, tfsec, tflint, Terrascan.
- **Plan testing** runs the read steps but no writes: Terratest, OPA, Sentinel.

**Integration and end-to-end tests** combine modules. They need stages and retries.

## 7. Team workflow

**The Golden Rule of Terraform** [TFUR ch10 §The Golden Rule of Terraform, §The trouble with branches, §Live repo and modules repo, §Promote artifacts across environments]
- "The main branch of the live repository should be a 1:1 representation of what's actually deployed in production."
- **No out-of-band changes.** Health check: `terraform plan` in random folders should say "no changes".

**Repos.** Separate the **modules repo** (versioned building blocks) from the **live repo** (what's deployed per environment).

**Branches.** Avoid applying from long-lived branches: there's one real environment but many branches.

**Promotion.** Promote the **same versioned artifact** through dev, stage and prod. CI/CD context: see [[07-azure-devops]].
