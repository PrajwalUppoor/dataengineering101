---
topic: "Snowflake Cortex (AI functions, Analyst, Search, Document AI)"
status: "complete"
researched: 2026-12-21
rules: >
  Written in our own words from the sources below; every claim carries a
  [source §section] tag. Cortex runs only inside Snowflake and nothing here
  was executed against it; Snowflake SQL is in text blocks. The Python
  block checks only that the SEARCH_PREVIEW request bodies quoted from the
  Cookbook are well-formed JSON with the fields the book describes. Model
  names and function lists change quickly; the ones here are the books'
  (2025 and 2026), so check the current Snowflake documentation before use.
sources:
  ADVSF: "Muhammad Fasih Ullah, Advanced Snowflake (O'Reilly, 2025), ch6 'Snowflake for AI and ML'. https://learning.oreilly.com/library/view/-/9781098170202/"
  SFCB: "Keith Belanger & Hamid Mahmood Qureshi, Snowflake Cookbook, 2nd ed. (Packt, 2026), ch11 'Introduction to Snowflake Cortex'. https://learning.oreilly.com/library/view/-/9781806384778/"
---

# Snowflake Cortex

Cortex runs hosted AI models inside Snowflake: LLM functions in SQL, text-to-SQL with Analyst, hybrid search for RAG, fine-tuning and Document AI.

## 1. What Cortex is

**The suite** [ADVSF ch6 §Snowflake Cortex]
- LLM-powered features hosted **inside** Snowflake: LLM functions, Copilot, Document AI, fine-tuning, Cortex Search and Cortex Analyst.
- Snowflake hosts the models, so there are no external API keys and **data doesn't leave Snowflake**. Existing governance still applies.

General RAG, embedding and evaluation background: see [[08-ai-for-data-engineering]].

## 2. LLM functions

**What they are** [ADVSF ch6 §Snowflake Cortex LLM Functions; SFCB ch11 §Using Cortex AI functions to generate and summarize text]
- SQL (and Python) functions that call hosted models.
- ADVSF lists models from Anthropic, Mistral, Google, Meta, and Snowflake's **Arctic**.

**Throughput vs latency**
- The **SQL functions are built for throughput**: batch-processing text in big tables.
- For **interactive, latency-sensitive** apps, ADVSF points to the **REST API** instead.

**Endpoints.** ADVSF names Complete (inference), Embed (embeddings) and Agents (agentic workflows).

**Python access.** Through `snowflake.cortex` in **snowflake-ml-python ≥ 1.1.2**.

**Function names in the books**
- `SNOWFLAKE.CORTEX.COMPLETE(model, prompt)` (ADVSF).
- The Cookbook (2026) uses the newer **`AI_COMPLETE`** and `SNOWFLAKE.CORTEX.SUMMARIZE`.
- Both apply row-wise, e.g. summarizing each feedback comment in a table.

```text
-- ADVSF ch6 / SFCB ch11 (Snowflake SQL, not executed here)
SELECT SNOWFLAKE.CORTEX.COMPLETE('mistral-large',
       'In 100 words, explain quantum computing to a middle school student');
SELECT comments, SNOWFLAKE.CORTEX.SUMMARIZE(comments) AS summary FROM customer_feedback;
```

**Data-engineering use.** Run these functions as one more transformation step over text columns. They cost money per row, so test on a sample first. That last point is our inference, not a book claim.

## 3. Cortex Analyst (natural language → SQL)

**How it works** [ADVSF ch6 §Snowflake Cortex Analyst; SFCB ch11 §Querying data using natural language with Cortex Analyst]
- Text-to-SQL grounded in a **semantic model**, not the raw schema.
- ADVSF describes the semantic model as **YAML**: business terms, how tables join, dimensions and metrics.
- The semantic model captures rules a schema can't, e.g. "revenue excludes refunds" or "active = active in the last N days".

**Semantic views.** The 2026 Cookbook requires a **semantic view**, created with the **Autopilot** UI over a table, before you can ask questions.

**Access.** An API lets you plug it into tools like Slack or Teams.

**Takeaway for modellers.** Analyst quality depends on well-defined metrics and joins. This is the same discipline as conformed dimensions and documented facts; see [[11-data-modelling]].

## 4. Cortex Search (hybrid retrieval for RAG)

**How it works** [ADVSF ch6 §Snowflake Cortex Search; SFCB ch11 §Creating and querying a Cortex Search service]
- Managed **"fuzzy" search** that runs **vector and keyword search together**.
- Snowflake handles embeddings and index freshness. It's aimed at RAG and chat apps.

**Defining a service** with `CREATE CORTEX SEARCH SERVICE`:
- **`ON`** names the searchable text column.
- **`ATTRIBUTES`** lists columns returned with results or usable as **filters**.
- **`WAREHOUSE`** sets the compute.
- **`TARGET_LAG`** sets how fresh the index is kept.
- **`EMBEDDING_MODEL`** sets the embedding model.
- **`AS (SELECT …)`** gives the source.

**Testing from SQL.** Use `SNOWFLAKE.CORTEX.SEARCH_PREVIEW(service, json)`. The JSON has `query`, `columns`, an optional `filter` (e.g. `@eq` on an attribute) and `limit`.

```text
-- SFCB ch11 (Snowflake SQL, not executed here)
CREATE OR REPLACE CORTEX SEARCH SERVICE transcript_search_service
  ON transcript_text ATTRIBUTES region, agent_id
  WAREHOUSE = cortex_search_wh TARGET_LAG = '1 day'
  EMBEDDING_MODEL = 'snowflake-arctic-embed-l-v2.0'
  AS (SELECT transcript_text, region, agent_id FROM support_transcripts);
```

```python
import json

# Request bodies as printed in SFCB ch11 §Creating and querying a Cortex Search service
plain = '{ "query": "internet issues", "columns": [ "TRANSCRIPT_TEXT", "REGION", "AGENT_ID" ], "limit": 3 }'
filtered = ('{ "query": "service problem", "columns": [ "TRANSCRIPT_TEXT", "REGION", "AGENT_ID" ], '
            '"filter": { "@eq": { "REGION": "North America" } }, "limit": 3 }')
attributes = {"REGION", "AGENT_ID"}                    # from the service's ATTRIBUTES clause

for body in (plain, filtered):
    req = json.loads(body)                             # must be valid JSON
    assert set(req) <= {"query", "columns", "filter", "limit"} and isinstance(req["limit"], int)
f = json.loads(filtered)["filter"]["@eq"]
assert set(f) <= attributes                            # filters only on declared attributes
```

## 5. Fine-tuning, Document AI, assistants

**Fine-tuning** [ADVSF ch6 §Snowflake Cortex Fine-Tuning, §Document AI, §Snowflake Copilot; SFCB ch11 §Using Snowflake Coco to generate customer insights]
- Uses **PEFT**, which adjusts only a small subset of parameters, to teach a smaller model a task a large model does well. The goal is near large-model quality at small-model cost.
- Only some base models can be fine-tuned.
- It **adds knowledge or behaviour** that prompting can't.

**Document AI**
- Extracts fields from messy documents (invoices, contracts, even checkboxes and signatures) using Snowflake's **Arctic-TILT** model.
- Supports **zero-shot** extraction.
- Can run as continuous pipelines.

**Assistants**
- **Copilot**: SQL help (ADVSF).
- **Snowflake Coco**, formerly **Cortex Code** (SFCB 2026): describe an outcome in natural language and it generates the objects, queries and logic.
- Treat generated SQL like any code: review and test it. See the guardrails in [[08-ai-for-data-engineering]].
