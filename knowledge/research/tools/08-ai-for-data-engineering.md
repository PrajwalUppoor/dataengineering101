---
topic: "AI for Data Engineering"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. No LLM is called here. The ```python blocks check the
  deterministic parts the books describe (rank fusion, vector distances,
  chunking with overlap, exact dedup, and a read-only guard around generated
  SQL) using the books' own numbers where they give them. Vendor-specific
  services (Bedrock, AgentCore, Q, Redshift) are cited, not run.
sources:
  AIE: "Chip Huyen, AI Engineering (O'Reilly, 2024). https://learning.oreilly.com/library/view/-/9781098166298/"
  DEAWS: "Justin J. Leto, Data Engineering with Generative and Agentic AI on AWS (Apress, 2026). https://learning.oreilly.com/library/view/-/9798868821998/"
  RDEAI: "Ashok Singamaneni & Sarath Chandra Bandaru, Redefining Data Engineering with AI (O'Reilly, early release). https://learning.oreilly.com/library/view/-/0642572283919/"
---

# AI for Data Engineering

AI meets data engineering in both directions: retrieval pipelines, chunking and embeddings for AI, and agents that write SQL and ETL under evals, traces and guardrails.

There are two directions here:
- **Data engineering for AI**: retrieval pipelines, embeddings and dataset quality.
- **AI for data engineering**: agents that profile data, write SQL and ETL, and the controls around them.

## 1. RAG: the retrieval pipeline is a data pipeline

**RAG** [AIE ch6 §RAG Architecture, §Sparse Versus Dense Retrieval, §Comparing retrieval algorithms, §Combining retrieval algorithms, §Reranking]
- **Retriever + generator.** The retriever **indexes** data and answers **queries**. **RAG quality depends mostly on the retriever.**

**Term-based retrieval** (e.g. BM25, Elasticsearch)
- Faster to index and query, and works well out of the box.
- Fewer knobs to tune.

**Embedding-based retrieval**
- Can be improved over time, e.g. by finetuning the embedding model.
- Can **blur exact keywords** such as error codes or product names.

**Hybrid search**
- Combine the two, often as a cheap candidate fetch followed by a precise **rerank**.
- Merge separate rankings with **reciprocal rank fusion (RRF)**: score(D) = Σᵢ 1/(k + rᵢ(D)). A typical k is **60**.

```python
# RRF exactly as AIE ch6 §Combining retrieval algorithms gives it
def rrf(rankings, k=60):
    scores = {}
    for ranking in rankings:                      # each ranking: best first
        for rank, doc in enumerate(ranking, start=1):
            scores[doc] = scores.get(doc, 0.0) + 1.0 / (k + rank)
    return sorted(scores, key=scores.get, reverse=True), scores

# the book's simplified illustration uses k=0: 1st place -> 1, 2nd -> 0.5, summed over retrievers
_, simple = rrf([["d1", "d2"], ["d2", "d1"]], k=0)
assert simple["d1"] == 1 + 0.5 == simple["d2"]

bm25 = ["EADDRNOTAVAIL-runbook", "network-faq", "ports-guide"]   # keyword hit ranks first
dense = ["network-faq", "ports-guide", "EADDRNOTAVAIL-runbook"]
order, s = rrf([bm25, dense])
assert order[0] == "network-faq"                  # consistently high in both lists wins
assert abs(s["network-faq"] - (1/62 + 1/61)) < 1e-12
```

## 2. Chunking and embeddings

**Chunking** [AIE ch6 §Chunking strategy, §Query rewriting, §Contextual retrieval]
- Split by characters, words, sentences or paragraphs, **recursively** (section → paragraph → sentence), or by **tokens** using the model's tokenizer. Code and Q&A have specialized splitters.

**Overlap**
- Keeps boundary context, e.g. 2,048-character chunks with about 20 characters of overlap.
- The book's example: "I left my wife a note" split into "I left my wife" / "a note" loses the meaning.

**Size limits.** Chunks must fit both the **generator's** and the **embedding model's** context limits.

**Distance metrics** [DEAWS ch8 §Distance Metrics, §Euclidean (L2) Distance, §Cosine Similarity]
- Euclidean distance is **magnitude-sensitive**. In the book's example, [10,1] vs [10,2] is 1, but [11,1] vs [10,2] is 1.41.
- **Cosine similarity** normalizes magnitude, and the author recommends it for semantic search.

```python
import math

def chunk(text, size, overlap):
    assert 0 <= overlap < size
    step = size - overlap
    return [text[i:i + size] for i in range(0, max(len(text) - overlap, 1), step)]

pieces = chunk("I left my wife a note", size=14, overlap=0)
assert pieces[0] == "I left my wife" and not any("wife a note" in p for p in pieces)
with_overlap = chunk("I left my wife a note", size=14, overlap=10)
assert any("wife a note" in p for p in with_overlap)       # boundary context preserved

l2 = lambda a, b: math.dist(a, b)
cos = lambda a, b: sum(x * y for x, y in zip(a, b)) / (math.hypot(*a) * math.hypot(*b))
assert l2([10, 1], [10, 2]) == 1.0                         # DEAWS ch8 numbers
assert round(l2([11, 1], [10, 2]), 2) == 1.41
assert abs(cos([1, 2], [10, 20]) - 1.0) < 1e-12 and l2([1, 2], [10, 20]) > 20   # same direction, far apart in L2
```

## 3. Text-to-SQL and "RAG over tables"

**Workflow for tabular questions** [AIE ch6 §RAG with tabular data, §Write actions]
1. **Text-to-SQL** from the question and the table schemas. If there are too many schemas to fit, add a step that first predicts which tables to use.
2. **Execute** the SQL.
3. **Generate** the answer from the result.

**Write actions** (SQL that changes data, emails, payments) need tight controls. The book compares this to not giving an intern authority to delete your production database.

**Prompting and evaluation** [DEAWS ch10 §Prompt Engineering for Text-to-SQL, §SQL Evaluation Agent]
- A good prompt has explicit task instructions, the **data model description**, guidelines, and the output format.
- **Natural-language access to databases is an injection risk**, so screen with guardrails.
- A separate **SQL evaluation agent** checks syntax, performance and injection before execution. Keeping it separate means each agent can be developed independently.

**Our deterministic guard.** The block below adds a control that doesn't depend on the model: the generated SQL runs on a **read-only** connection, so a write is refused by the database itself.

```python
import os, tempfile, duckdb

path = os.path.join(tempfile.mkdtemp(), "sales.duckdb")
with duckdb.connect(path) as con:                       # set up a tiny "warehouse"
    con.execute("CREATE TABLE sales (product VARCHAR, units INT)")
    con.execute("INSERT INTO sales VALUES ('Fruity Fedora', 1), ('Purr & Shake', 2), ('Fruity Fedora', 3)")

def run_generated_sql(sql: str):
    with duckdb.connect(path, read_only=True) as ro:    # guard lives outside the model
        return ro.execute(sql).fetchall()

# what a model might generate for "How many Fruity Fedoras were sold?"
assert run_generated_sql("SELECT SUM(units) FROM sales WHERE product = 'Fruity Fedora'") == [(4,)]
try:
    run_generated_sql("DROP TABLE sales")               # injected / hallucinated write action
    raise SystemExit("write should have been refused")
except duckdb.Error:
    pass
assert run_generated_sql("SELECT COUNT(*) FROM sales") == [(3,)]
```

## 4. Agents: tools, planning, failure modes

**Agents** [AIE ch6 §Agent Overview, §Tools, §Planning, §Agent Failure Modes and Evaluation]
- An agent = a model + **tools** (knowledge augmentation, capability extension, write actions) + **planning**.
- Planning includes function calling, plan granularity, reflection and error correction, and tool selection.

**Failure modes to evaluate**
- **Planning failures**: wrong tool, wrong parameters, goals not met.
- **Tool failures**: the right tool returns wrong output, e.g. a bad SQL generator. Translation errors also count, as does lacking the tool the task needs.
- **Efficiency**: steps, cost, latency.

**MCP (Model Context Protocol)** [DEAWS ch12 §Model Context Protocol (MCP), §Local and Remote MCP Transport Mechanisms, §MCP Message Structure, §MCP Security]
- A standard way to expose tools, resources and prompts to agents. Messages are **JSON-RPC 2.0**: `initialize`, `tools/list`, `tools/call`, `resources/list|read`, `prompts/list|get`. Servers must support `initialize` and `ping`.

**Transports**
- **STDIO**: the server runs as a subprocess and uses environment credentials.
- **HTTP**: HTTPS is required unless on localhost.

**Security**
- The June 2025 specification required **OAuth 2.1** for HTTP servers.
- The author cites research finding command-injection, authentication and prompt-injection weaknesses in many MCP servers.
- In August 2025 a flaw in a reference PostgreSQL MCP server let read-only restrictions be bypassed. Treat database MCP servers as untrusted and enforce permissions in the database.

## 5. Agents doing data engineering work

**AWS-focused patterns** [DEAWS ch5 §Profiling and Analysis with Glue DataBrew and AI Agents, §AI-Assisted ETL Development; ch10 §Text-to-SQL Agent]
- Profile data (structure, quality, descriptive statistics, relationships, integrity) and let an agent analyse the profile.
- AI-assisted ETL authoring.
- Text-to-SQL reporting agents on the warehouse.

**Role-based agent skills** [RDEAI ch4 §The Data Architect … §The Data Quality Engineer; ch5 §The Developer; ch7 §The Gold Layer, §Semantic Layer with a Story, §Data Contracts with a Story, §CI/CD]
- Agent "skills" or plugins map to familiar roles: architect, modeler (including SCD decisions), mapping analyst, data-quality engineer, developer.
- They produce medallion layers (bronze → gold) under human review through pull requests.

**Semantic layer**
- Business definitions, context and intent, not just column descriptions.
- Add an **ontology** and **data contracts** so AI uses the company's language correctly.

## 6. Trust: evals, traces, guardrails

**Evals** [RDEAI ch8 §Evals, §Traces and Spans, §Root Cause Analysis, §Guardrails, §Governance]
- An eval runs the agent on a **dataset of cases** and checks the answer **and the path taken**: which skill and tools were used, which files changed, and whether it stayed in scope.
- Rerun evals whenever the model or a skill changes, to catch regressions.
- Evals **don't replace unit tests** of the tools themselves.

**Traces and spans.** Record agent steps for root-cause analysis. This links to observability in [[07-system-design]] 7.7.

**Guardrails**
- They run **outside the agent's reasoning and before the action**, between evals (before release) and permissions (what can be reached).
- Behaviour varies between runs, so a skill that passed hundreds of evals can still take an unexpected path.

**Dataset engineering for AI** [AIE ch8 §Data Curation, §Deduplicate Data, §Clean and Filter Data, §Limitations to AI-generated data]
- Data quality, coverage and quantity all matter.
- **Duplicates** skew the distribution and **contaminate test sets**. The book cites an Anthropic study: repeating 0.1% of data 100 times degraded an 800M-parameter model to the level of a 400M one.
- Synthetic data risks quality-control problems, superficial imitation, model collapse, and unclear lineage.

```python
import hashlib, json, random

# exact dedup + leakage-safe split (dedup BEFORE splitting), using AIE ch8's toy table
rows = [{"item": "pencil", "color": "red", "price": 20}, {"item": "compass", "color": "green", "price": 2},
        {"item": "pencil", "color": "red", "price": 20}, {"item": "pencil", "color": "red", "price": 20},
        {"item": "pencil", "color": "green", "price": 1}]
key = lambda r: hashlib.sha256(json.dumps(r, sort_keys=True).encode()).hexdigest()
unique = list({key(r): r for r in rows}.values())
assert len(unique) == 3

random.seed(0)
random.shuffle(unique)
train, test = unique[:2], unique[2:]
assert not {key(r) for r in train} & {key(r) for r in test}   # no copy of a test row in train
```
