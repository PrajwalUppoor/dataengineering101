import type { Module } from '../types'

export const aiDe: Module = {
  num: 41,
  slug: 'ai-for-data-engineering',
  title: 'AI for data engineering',
  file: 'research/tools/08-ai-for-data-engineering.md',
  books: [
    "Chip Huyen, AI Engineering (O'Reilly, 2024)",
    'Justin J. Leto, Data Engineering with Generative and Agentic AI on AWS (Apress, 2026)',
    "Ashok Singamaneni & Sarath Chandra Bandaru, Redefining Data Engineering with AI (O'Reilly, early release)",
  ],
  summary: 'AI meets data engineering in both directions: retrieval pipelines, chunking and embeddings for AI, and agents that write SQL and ETL under evals, traces and guardrails.',
  minutes: 14,
  sections: [
    {
      heading: 'RAG: the retrieval pipeline is a data pipeline',
      cite: 'AIE ch6 §RAG Architecture, §Sparse Versus Dense Retrieval, §Comparing retrieval algorithms, §Combining retrieval algorithms, §Reranking',
      viz: 'ai-rrf',
      points: [
        'Data engineering for AI: retrieval pipelines, embeddings and dataset quality.',
        'AI for data engineering: agents that profile data, write SQL and ETL, and the controls around them.',
        'The retriever indexes data and answers queries. RAG quality depends mostly on the retriever.',
        'Faster to index and query, and works well out of the box.',
        'Can blur exact keywords such as error codes or product names.',
        'Combine the two, often as a cheap candidate fetch followed by a precise rerank.',
        'Merge separate rankings with reciprocal rank fusion (RRF): score(D) = Σᵢ 1/(k + rᵢ(D)). A typical k is 60.',
      ],
      table: {
        head: ['Retrieval', 'Strength', 'Weakness'],
        rows: [
          ['Term-based retrieval', 'Fewer knobs to tune.', 'Can blur exact keywords'],
          ['Embedding-based retrieval', 'Can be improved over time, e.g. by finetuning the embedding model.', 'Can blur exact keywords such as error codes or product names.'],
        ],
      },
      pylab: {
        title: 'Reciprocal rank fusion',
        task: 'Implement RRF as AIE gives it: each retriever adds 1/(k + rank) for every document it returned (rank starts at 1). Print the fused order with k = 60. The starting code just concatenates the lists.',
        setup: `bm25 = ["EADDRNOTAVAIL-runbook", "network-faq", "ports-guide"]
dense = ["network-faq", "ports-guide", "EADDRNOTAVAIL-runbook"]`,
        start: `def rrf(rankings, k=60):
    out = []
    for ranking in rankings:
        for doc in ranking:
            if doc not in out:
                out.append(doc)
    return out

print(rrf([bm25, dense]))`,
        solution: `def rrf(rankings, k=60):
    scores = {}
    for ranking in rankings:
        for rank, doc in enumerate(ranking, start=1):
            scores[doc] = scores.get(doc, 0.0) + 1.0 / (k + rank)
    return sorted(scores, key=scores.get, reverse=True)

print(rrf([bm25, dense]))`,
        expect: `['network-faq', 'EADDRNOTAVAIL-runbook', 'ports-guide']`,
      },
    },
    {
      heading: 'Chunking and embeddings',
      cite: 'AIE ch6 §Chunking strategy, §Query rewriting, §Contextual retrieval',
      viz: 'ai-chunk',
      points: [
        "Split by characters, words, sentences or paragraphs, recursively (section → paragraph → sentence), or by tokens using the model's tokenizer.",
        'Keeps boundary context, e.g. 2,048-character chunks with about 20 characters of overlap.',
        'The book\'s example: "I left my wife a note" split into "I left my wife" / "a note" loses the meaning.',
        "Chunks must fit both the generator's and the embedding model's context limits.",
        "Euclidean distance is magnitude-sensitive. In the book's example, [10,1] vs [10,2] is 1, but [11,1] vs [10,2] is 1.41.",
        'Cosine similarity normalizes magnitude, and the author recommends it for semantic search.',
      ],
    },
    {
      heading: 'Text-to-SQL and RAG over tables',
      cite: 'AIE ch6 §RAG with tabular data, §Write actions',
      viz: 'ai-sql-guard',
      points: [
        'Text-to-SQL from the question and the table schemas. If there are too many schemas to fit, add a step that first predicts which tables to use.',
        'Write actions (SQL that changes data, emails, payments) need tight controls.',
        'A good prompt has explicit task instructions, the data model description, guidelines, and the output format.',
        'Natural-language access to databases is an injection risk, so screen with guardrails.',
        'A separate SQL evaluation agent checks syntax, performance and injection before execution.',
        'the generated SQL runs on a read-only connection, so a write is refused by the database itself.',
      ],
      lab: {
        title: 'Answer the question the model was asked',
        task: 'A model was asked "How many Fruity Fedoras were sold?". Write the SQL it should generate against the sales table: one row, one column, the total units.',
        setup: `CREATE TABLE sales (product VARCHAR, units INT);
INSERT INTO sales VALUES ('Fruity Fedora', 1), ('Purr & Shake', 2), ('Fruity Fedora', 3);`,
        start: `SELECT COUNT(*) FROM sales WHERE product = 'Fruity Fedora';`,
        solution: `SELECT SUM(units) FROM sales WHERE product = 'Fruity Fedora';`,
        expect: [[4]],
      },
    },
    {
      heading: 'Agents: tools, planning, failure modes',
      cite: 'AIE ch6 §Agent Overview, §Tools, §Planning, §Agent Failure Modes and Evaluation',
      points: [
        'An agent = a model + tools (knowledge augmentation, capability extension, write actions) + planning.',
        'A standard way to expose tools, resources and prompts to agents. Messages are JSON-RPC 2.0',
        'STDIO: the server runs as a subprocess and uses environment credentials.',
        'HTTP: HTTPS is required unless on localhost.',
        'Treat database MCP servers as untrusted and enforce permissions in the database.',
      ],
      exercise: {
        kind: 'match',
        prompt: 'Name the failure mode.',
        pairs: [
          { left: 'Planning failures', right: 'wrong tool, wrong parameters, goals not met.' },
          { left: 'Tool failures', right: 'the right tool returns wrong output, e.g. a bad SQL generator.' },
          { left: 'Efficiency', right: 'steps, cost, latency.' },
        ],
      },
    },
    {
      heading: 'Agents doing data engineering work',
      cite: 'DEAWS ch5 §Profiling and Analysis with Glue DataBrew and AI Agents, §AI-Assisted ETL Development; ch10 §Text-to-SQL Agent',
      points: [
        'Profile data (structure, quality, descriptive statistics, relationships, integrity) and let an agent analyse the profile.',
        'Agent "skills" or plugins map to familiar roles: architect, modeler (including SCD decisions), mapping analyst, data-quality engineer, developer.',
        'They produce medallion layers (bronze → gold) under human review through pull requests.',
        "Add an ontology and data contracts so AI uses the company's language correctly.",
      ],
    },
    {
      heading: 'Trust: evals, traces, guardrails and datasets',
      cite: 'RDEAI ch8 §Evals, §Traces and Spans, §Root Cause Analysis, §Guardrails, §Governance',
      points: [
        'An eval runs the agent on a dataset of cases and checks the answer and the path taken',
        'Rerun evals whenever the model or a skill changes, to catch regressions.',
        "Evals don't replace unit tests of the tools themselves.",
        "They run outside the agent's reasoning and before the action, between evals (before release) and permissions (what can be reached).",
        'Behaviour varies between runs, so a skill that passed hundreds of evals can still take an unexpected path.',
        'Duplicates skew the distribution and contaminate test sets.',
        'Synthetic data risks quality-control problems, superficial imitation, model collapse, and unclear lineage.',
      ],
    },
  ],
  flashcards: [
    { front: 'What does RAG quality depend on most?', back: 'RAG quality depends mostly on the retriever.' },
    { front: 'What is the RRF formula and a typical k?', back: 'score(D) = Σᵢ 1/(k + rᵢ(D)). A typical k is 60.' },
    { front: 'What can embedding retrieval get wrong?', back: 'Can blur exact keywords such as error codes or product names.' },
    { front: 'Why overlap chunks?', back: 'Keeps boundary context, e.g. 2,048-character chunks with about 20 characters of overlap.' },
    { front: 'Which distance does the DEAWS author recommend for semantic search?', back: 'Cosine similarity normalizes magnitude, and the author recommends it for semantic search.' },
    { front: 'Where do guardrails run?', back: "They run outside the agent's reasoning and before the action" },
    { front: 'Do evals replace unit tests?', back: "Evals don't replace unit tests of the tools themselves." },
  ],
  quiz: [
    {
      q: 'A user searches for the error code EADDRNOTAVAIL. Which retrieval is most likely to miss it?',
      options: ['Term-based retrieval', 'Embedding-based retrieval', 'Both equally', 'Neither'],
      answer: 1,
      evidence: 'Can blur exact keywords such as error codes or product names.',
    },
    {
      q: 'Which control stops a generated DROP TABLE regardless of what the model does?',
      options: ['A longer prompt', 'A bigger model', 'read-only connection', 'More evals'],
      answer: 2,
      evidence: 'the generated SQL runs on a read-only connection, so a write is refused by the database itself.',
    },
    {
      q: 'When should you deduplicate a training dataset?',
      options: ['dedup BEFORE splitting', 'After splitting', 'Only the test set', 'Never'],
      answer: 0,
      evidence: 'exact dedup + leakage-safe split (dedup BEFORE splitting)',
    },
    {
      q: 'A database MCP server says it is read-only. What should you do?',
      options: ['Trust it', 'Use STDIO only', 'Turn off OAuth', 'enforce permissions in the database'],
      answer: 3,
      evidence: 'Treat database MCP servers as untrusted and enforce permissions in the database.',
    },
  ],
  reels: [
    { hook: 'Hybrid search in one line', lines: ['Combine the two, often as a cheap candidate fetch followed by a precise rerank.', 'Merge separate rankings with reciprocal rank fusion (RRF)', 'A typical k is 60.'] },
    { hook: 'Let the database say no', lines: ['Natural-language access to databases is an injection risk', 'the generated SQL runs on a read-only connection, so a write is refused by the database itself.', 'Treat database MCP servers as untrusted and enforce permissions in the database.'] },
  ],
}
