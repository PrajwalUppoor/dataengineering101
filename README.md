# Data Engineering 101: learn Spark visually

An interactive, animated learning platform for Big Data and Apache Spark. All of its content comes from the 25 course documents in [`knowledge/pdfs`](knowledge/pdfs), and the tests check every fact against them.

## What's inside

| Feature | What it does |
| --- | --- |
| **25 lessons** | One per course document, in the documents' order, grouped into four tracks. Key sentences, tables and code are quoted from the PDF. |
| **66 simulators** | Interactive, animated models covering every core concept in the notes, including disk vs in-memory processing, HDFS read path and NameNode failure, HDFS vs cloud storage, lake vs warehouse vs lakehouse, MapReduce, RDD lineage recovery and laziness, partitions → tasks, narrow vs wide shuffles, groupBy internals, read modes, a DataFrame transformation playground, set operations, all join types on the notes' employee data, window ranking, JVM/Py4J, garbage collection, serialization, Python UDF cost, write modes, partitionBy pruning, bucketing, small files, caching, hash tables, sort-merge and broadcast joins, Catalyst, Tungsten codegen, AQE (skew, salting, join switching), fat vs thin executors, dynamic allocation, the external shuffle service, spark-submit and config priority, nested JSON and explode, mergeSchema, Parquet encodings and row-group pruning, ACID failures, Delta time travel and concurrency, YARN flow, schedulers and deploy modes, executor memory, off-heap, disk spill and driver OOM. |
| **24 exercises** | Sort-into-groups, put-in-order and match-the-pairs practice built from the notes' own lists (3Vs, MapReduce flow, Catalyst stages, ACID, storage levels, join strategies and more). |
| **Hands-on lab: playground** | A script executor for a PySpark subset that runs in the browser on sample datasets (orders, products, customers, the notes' employee/dept, NYC-taxi-shaped trips, card transactions, clickstream). Code from the course demos runs as-is. Errors read like Spark's (AnalysisException with line numbers). |
| **Digital twin** | A simulated Spark cluster that turns your script into jobs, stages and tasks using the rules in the notes: jobs = actions, stages = 1 + wide transformations, partitions = max(cores, size/128 MB), 200 shuffle partitions, broadcast vs sort-merge joins, AQE coalescing, skew splitting and join switching, executor memory and spill, cache reuse, driver OOM on collect(). Spark-UI-style view: stage DAG, task timeline per executor core, replay, memory, and findings linked to lessons. |
| **Scenario builder** | Build a pipeline from steps (filter, add column, group & aggregate, join, sort, repartition, cache, write), size the cluster, and watch the generated PySpark and the twin update live. |
| **Case studies** | 9 realistic problems (revenue leaderboard, broadcast-join margin report, skewed join, NYC taxi hotspots plus partitioned lake write, card-fraud velocity alerts, clickstream dedupe, top earners, driver-OOM postmortem, small-cluster tuning) with hints, reference solutions and automatic checks on both the answer and how efficiently it runs. Built on the course's own examples and public data layouts; data is synthetic. |
| **Concept simulators** | Every simulator and exercise on one page, filterable, each linking back to its lesson. |
| **Flashcards** | 179 cards with 3D flip, swipe gestures, keyboard shortcuts (space, 1, 2) and Leitner spaced repetition saved in the browser. |
| **Reels** | 37 vertical, full-screen concept reels with kinetic type. Background music streams from the [JioSaavn API](https://jiosaavn-api-f7gj.onrender.com) with mood presets (Lo-fi, Focus, Piano, Chill). |
| **Quizzes** | 79 questions, per lesson or a mixed set. Each answer is shown next to the exact line from the notes that proves it. |
| **Search** | `Ctrl K` / `⌘ K` searches lessons, facts and flashcards. |
| **Progress** | XP, streaks, completed lessons and best quiz scores, kept in `localStorage`. |

## Ground truth: how content is validated

1. `npm run corpus` extracts the text of every PDF in `knowledge/pdfs` with pdf.js into `knowledge/corpus/NN.txt`.
2. Content lives in typed modules in `src/content/`. Facts (lesson points, callouts, code, table cells, flashcard answers, correct quiz answers, quiz evidence, reel lines, exercise items and simulator captions) must be **verbatim** text from their lesson's PDF.
3. The tests enforce this:
   - `tests/grounding.test.ts` checks every fact against its own source document. Matching ignores case, whitespace, punctuation, bullets and page footers, but any changed or invented wording fails.
   - `tests/corpus-sync.test.ts` re-extracts every PDF and checks the committed corpus is identical, so the ground truth itself can't drift.
   - `tests/calc.test.ts` pins the simulators' math to the worked examples in the notes (for example 300 MB → 128 + 128 + 44 MB blocks, 6 nodes × 16 cores × 64 GB → 18 executors and 90 cores).
   - Captions in the simulators in `Foundations.tsx`, `DataFrames.tsx`, `Tuning.tsx` and `Production.tsx` are declared with their source document in `NOTES_*` tables, and `tests/viz-notes.test.ts` checks each one against the PDF. (The first 26 simulators quote the notes in their captions too, but those captions are not yet machine-checked.) Exercise items are checked the same way as lesson facts.
   - `src/lib/facts.ts` lists every constant the simulators use (128 MB, replication 3, 200 shuffle partitions, 300 MB reserved, 0.6 fraction, 384 MB overhead...) with its source quote; each one is tested.
   - `tests/engine.test.ts` checks the engine's results against direct computation and the twin against the notes' rules and demos (partition formula, stages, 200 shuffle partitions, join strategies, AQE, skew, driver OOM, cache, spill). `tests/cases.test.ts` checks that each case study's reference solution passes and each starter leaves something to fix; `tests/lab.test.ts` runs every playground example and builder preset.
   - `tests/music.test.ts` and `tests/render.test.tsx` cover the music client and render every route, lesson, simulator and exercise.

### What else is tested

| Area | Tests |
| --- | --- |
| Interactive UI | Flashcards (flip, keyboard, spaced repetition, empty states), quizzes (right/wrong, evidence, scoring), every exercise solved through the UI, lessons (complete, neighbours), search palette (keyboard and mouse), music player against a mocked JioSaavn API (play, next, moods, errors, blocked playback), reels (start, save, filter, timed reveal, pause, shortcuts) |
| Simulators | All 66 are stress-tested (every button, slider at min/mid/max, every option, timers run) with no errors or React warnings; key ones are checked against the notes' numbers (HDFS 128+128+44, executor sizing 3/18/90, memory 300 MB + 0.6, join types 9/10/10/11, set operations, window ranks, Delta conflicts, config priority) |
| Lab | Playground (run, Ctrl+Enter, Tab, errors with lines, examples, saved code, cluster changes, dataset browser), scenario builder (every step type and control, sinks, presets, open in playground), case studies (hints, solution, grading, XP), concept gallery, twin view |
| Engine | Tokenizer, parser and Python semantics; every column function, aggregate and window function; joins, set operations, readers and writers; Spark-style output; twin rules, warnings, physical plans; datasets; builder code generation; grading messages |
| Accessibility | Every page and lesson: named buttons, links and form controls, image alt text, one h1, unique ids |
| Project | Progress store (XP, streaks, Leitner, persistence, corrupt storage), search ranking, content structure, render.yaml, package scripts, repository hygiene |

Headings, quiz questions, wrong answer options, button labels and the sample rows a simulator animates are not facts, so they are not checked. The lab's sample datasets are synthetic, and the twin's timings are a simplified model: a few settings that the notes don't specify (a 10 MB default broadcast threshold, AQE's ~64 MB target and 5x skew factor, read and shuffle speeds) use Spark-like defaults and are labelled as such. Simulators that use illustrative numbers say so in their header.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # all ~2,300 tests (ground truth, engine, twin, UI, accessibility)
npm run coverage   # same, with a coverage report; fails below the thresholds in vite.config.ts
npm run build      # production build in dist/
```

Requires Node 20.19+ (22 recommended).

## Deploy to Render

The repo includes a Blueprint, [`render.yaml`](render.yaml). In Render, choose **New → Blueprint**, pick this repository, and apply. It creates a static site that:

- runs `npm ci && npm test && npm run build`, so **a deploy fails if any content stops matching the PDFs**;
- publishes `dist/`, rewrites all paths to `index.html` for client-side routing, and caches hashed assets for a year.

## Adding or editing content

1. Put a new PDF in `knowledge/pdfs/` named `NN_Title.pdf` and run `npm run corpus`.
2. Add or edit a module in `src/content/` (see `src/content/types.ts`). Copy fact text straight from the PDF.
3. Run `npm test`. A failing test names the exact line that isn't in the document.

## Tech

React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, React Router, lucide icons, Vitest and pdf.js.
