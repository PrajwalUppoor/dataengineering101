import type { Module } from '../types'

export const cortex: Module = {
  num: 30,
  slug: 'snowflake-cortex',
  title: 'Snowflake Cortex',
  file: 'research/tools/14-snowflake-cortex.md',
  books: ["Muhammad Fasih Ullah, Advanced Snowflake (O'Reilly, 2025), ch6 'Snowflake for AI and ML'", "Keith Belanger & Hamid Mahmood Qureshi, Snowflake Cookbook, 2nd ed. (Packt, 2026), ch11 'Introduction to Snowflake Cortex'"],
  summary: 'Cortex runs hosted AI models inside Snowflake: LLM functions in SQL, text-to-SQL with Analyst, hybrid search for RAG, fine-tuning and Document AI.',
  minutes: 11,
  sections: [
    {
      heading: 'What Cortex is',
      cite: 'ADVSF ch6 §Snowflake Cortex',
      points: [
        'LLM-powered features hosted inside Snowflake: LLM functions, Copilot, Document AI, fine-tuning, Cortex Search and Cortex Analyst.',
        "Snowflake hosts the models, so there are no external API keys and data doesn't leave Snowflake. Existing governance still applies.",
      ],
      exercise: {
        kind: 'match',
        prompt: 'Match each Cortex feature to what it does.',
        pairs: [
          { left: 'Cortex Analyst', right: 'Text-to-SQL grounded in a semantic model, not the raw schema.' },
          { left: 'Cortex Search', right: 'Managed "fuzzy" search that runs vector and keyword search together.' },
          { left: 'Document AI', right: 'Extracts fields from messy documents (invoices, contracts, even checkboxes and signatures)' },
          { left: 'Fine-tuning', right: 'adjusts only a small subset of parameters' },
        ],
      },
      callout: 'Model names and function lists change quickly; the ones here are the books\' (2025 and 2026), so check the current Snowflake documentation before use.',
    },
    {
      heading: 'LLM functions',
      cite: 'ADVSF ch6 §Snowflake Cortex LLM Functions; SFCB ch11 §Using Cortex AI functions to generate and summarize text',
      points: [
        'SQL (and Python) functions that call hosted models.',
        "ADVSF lists models from Anthropic, Mistral, Google, Meta, and Snowflake's Arctic.",
        'The SQL functions are built for throughput: batch-processing text in big tables.',
        'For interactive, latency-sensitive apps, ADVSF points to the REST API instead.',
        'Through snowflake.cortex in snowflake-ml-python ≥ 1.1.2.',
        'The Cookbook (2026) uses the newer AI_COMPLETE and SNOWFLAKE.CORTEX.SUMMARIZE.',
        'Both apply row-wise, e.g. summarizing each feedback comment in a table.',
        'Run these functions as one more transformation step over text columns. They cost money per row, so test on a sample first. That last point is our inference, not a book claim.',
      ],
      code: `SELECT SNOWFLAKE.CORTEX.COMPLETE('mistral-large',
       'In 100 words, explain quantum computing to a middle school student');
SELECT comments, SNOWFLAKE.CORTEX.SUMMARIZE(comments) AS summary FROM customer_feedback;`,
    },
    {
      heading: 'Cortex Analyst',
      cite: 'ADVSF ch6 §Snowflake Cortex Analyst; SFCB ch11 §Querying data using natural language with Cortex Analyst',
      points: [
        'Text-to-SQL grounded in a semantic model, not the raw schema.',
        'ADVSF describes the semantic model as YAML: business terms, how tables join, dimensions and metrics.',
        'The semantic model captures rules a schema can\'t, e.g. "revenue excludes refunds" or "active = active in the last N days".',
        'The 2026 Cookbook requires a semantic view, created with the Autopilot UI over a table, before you can ask questions.',
        'An API lets you plug it into tools like Slack or Teams.',
        'Analyst quality depends on well-defined metrics and joins.',
      ],
    },
    {
      heading: 'Cortex Search',
      cite: 'ADVSF ch6 §Snowflake Cortex Search; SFCB ch11 §Creating and querying a Cortex Search service',
      viz: 'cortex-search',
      points: [
        'Managed "fuzzy" search that runs vector and keyword search together.',
        "Snowflake handles embeddings and index freshness. It's aimed at RAG and chat apps.",
        'Use SNOWFLAKE.CORTEX.SEARCH_PREVIEW(service, json). The JSON has query, columns, an optional filter (e.g. @eq on an attribute) and limit.',
      ],
      table: {
        head: ['Clause', 'Sets'],
        rows: [
          ['ON', 'names the searchable text column.'],
          ['ATTRIBUTES', 'lists columns returned with results or usable as filters.'],
          ['WAREHOUSE', 'sets the compute.'],
          ['TARGET_LAG', 'sets how fresh the index is kept.'],
          ['EMBEDDING_MODEL', 'sets the embedding model.'],
          ['AS (SELECT …)', 'gives the source.'],
        ],
      },
      pylab: {
        title: 'A SEARCH_PREVIEW request',
        task: 'The service declares ATTRIBUTES region, agent_id. Build the request body for "service problem", returning TRANSCRIPT_TEXT, REGION and AGENT_ID, filtered to REGION = North America with @eq, limit 3. The checker prints OK only for a valid body that filters on a declared attribute.',
        setup: `import json
ATTRIBUTES = {"REGION", "AGENT_ID"}
def check(body):
    req = json.loads(body)
    assert set(req) <= {"query", "columns", "filter", "limit"}, "unknown key"
    assert isinstance(req["limit"], int), "limit must be an integer"
    f = req.get("filter", {}).get("@eq", {})
    assert f and set(f) <= ATTRIBUTES, "filter must use @eq on a declared attribute"
    print("OK", req["query"], req["limit"], f)`,
        start: `body = '{ "query": "service problem", "columns": [ "TRANSCRIPT_TEXT", "REGION", "AGENT_ID" ], "limit": 3 }'
check(body)`,
        solution: `body = json.dumps({
    "query": "service problem",
    "columns": ["TRANSCRIPT_TEXT", "REGION", "AGENT_ID"],
    "filter": {"@eq": {"REGION": "North America"}},
    "limit": 3,
})
check(body)`,
        expect: "OK service problem 3 {'REGION': 'North America'}",
      },
    },
    {
      heading: 'Fine-tuning, Document AI and assistants',
      cite: 'ADVSF ch6 §Snowflake Cortex Fine-Tuning, §Document AI, §Snowflake Copilot; SFCB ch11 §Using Snowflake Coco to generate customer insights',
      points: [
        'Uses PEFT, which adjusts only a small subset of parameters, to teach a smaller model a task a large model does well.',
        'The goal is near large-model quality at small-model cost.',
        "It adds knowledge or behaviour that prompting can't.",
        "Extracts fields from messy documents (invoices, contracts, even checkboxes and signatures) using Snowflake's Arctic-TILT model.",
        'Supports zero-shot extraction.',
        'Snowflake Coco, formerly Cortex Code (SFCB 2026): describe an outcome in natural language and it generates the objects, queries and logic.',
        'Treat generated SQL like any code: review and test it.',
      ],
    },
  ],
  flashcards: [
    { front: 'Does data leave Snowflake when you call a Cortex model?', back: "Snowflake hosts the models, so there are no external API keys and data doesn't leave Snowflake." },
    { front: 'SQL functions or the REST API for an interactive app?', back: 'For interactive, latency-sensitive apps, ADVSF points to the REST API instead.' },
    { front: 'What does Cortex Analyst ground its SQL in?', back: 'Text-to-SQL grounded in a semantic model, not the raw schema.' },
    { front: 'What kind of search does Cortex Search run?', back: 'Managed "fuzzy" search that runs vector and keyword search together.' },
    { front: 'Which clause keeps the search index fresh?', back: 'TARGET_LAG sets how fresh the index is kept.' },
    { front: 'What does PEFT adjust?', back: 'Uses PEFT, which adjusts only a small subset of parameters' },
  ],
  quiz: [
    {
      q: 'You need to summarize a million support tickets overnight. Which Cortex access fits best?',
      options: ['The REST API, one call at a time', 'The SQL functions are built for throughput', 'Copilot', 'Document AI'],
      answer: 1,
      evidence: 'The SQL functions are built for throughput: batch-processing text in big tables.',
    },
    {
      q: 'Which columns can a SEARCH_PREVIEW filter use?',
      options: ['Any column in the source table', 'Only the ON column', 'Only numeric columns', 'ATTRIBUTES lists columns returned with results or usable as filters.'],
      answer: 3,
      evidence: 'ATTRIBUTES lists columns returned with results or usable as filters.',
    },
    {
      q: 'What can a semantic model capture that a schema cannot?',
      options: ['"revenue excludes refunds"', 'column data types', 'primary keys', 'table row counts'],
      answer: 0,
      evidence: 'The semantic model captures rules a schema can\'t, e.g. "revenue excludes refunds" or "active = active in the last N days".',
    },
  ],
  reels: [
    { hook: 'AI without leaving the warehouse', lines: ["Snowflake hosts the models, so there are no external API keys and data doesn't leave Snowflake.", 'Existing governance still applies.', 'Both apply row-wise, e.g. summarizing each feedback comment in a table.'] },
    { hook: 'Search for RAG', lines: ['Managed "fuzzy" search that runs vector and keyword search together.', "Snowflake handles embeddings and index freshness. It's aimed at RAG and chat apps.", 'TARGET_LAG sets how fresh the index is kept.'] },
  ],
}
