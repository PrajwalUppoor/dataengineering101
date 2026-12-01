# Data Engineering 101: learn Spark visually

An interactive, animated learning platform for Big Data and Apache Spark. All of its content comes from the 25 course documents in [`knowledge/pdfs`](knowledge/pdfs), and the tests check every fact against them.

## What's inside

| Feature | What it does |
| --- | --- |
| **25 lessons** | One per course document, in the documents' order, grouped into four tracks. Key sentences, tables and code are quoted from the PDF. |
| **26 simulators** | Interactive, animated models of the hard ideas: HDFS block replication, MapReduce, partitions → tasks, narrow vs wide shuffles, repartition vs coalesce, window ranking, Python UDF serialization, cache storage levels, join strategies, hash vs sort aggregate, Catalyst stages, AQE skew and salting, executor sizing, executor memory regions, spark-submit, Spark on YARN, Delta Lake optimistic concurrency, Parquet columnar reads, mergeSchema and more. |
| **Flashcards** | 179 cards with 3D flip, swipe gestures, keyboard shortcuts (space, 1, 2) and Leitner spaced repetition saved in the browser. |
| **Reels** | 37 vertical, full-screen concept reels with kinetic type. Background music streams from the [JioSaavn API](https://jiosaavn-api-f7gj.onrender.com) with mood presets (Lo-fi, Focus, Piano, Chill). |
| **Quizzes** | 79 questions, per lesson or a mixed set. Each answer is shown next to the exact line from the notes that proves it. |
| **Search** | `Ctrl K` / `⌘ K` searches lessons, facts and flashcards. |
| **Progress** | XP, streaks, completed lessons and best quiz scores, kept in `localStorage`. |

## Ground truth: how content is validated

1. `npm run corpus` extracts the text of every PDF in `knowledge/pdfs` with pdf.js into `knowledge/corpus/NN.txt`.
2. Content lives in typed modules in `src/content/`. Facts (lesson points, callouts, code, table cells, flashcard answers, correct quiz answers, quiz evidence and reel lines) must be **verbatim** text from their lesson's PDF.
3. The tests enforce this:
   - `tests/grounding.test.ts` checks every fact against its own source document. Matching ignores case, whitespace, punctuation, bullets and page footers, but any changed or invented wording fails.
   - `tests/corpus-sync.test.ts` re-extracts every PDF and checks the committed corpus is identical, so the ground truth itself can't drift.
   - `tests/calc.test.ts` pins the simulators' math to the worked examples in the notes (for example 300 MB → 128 + 128 + 44 MB blocks, 6 nodes × 16 cores × 64 GB → 18 executors and 90 cores).
   - `src/lib/facts.ts` lists every constant the simulators use (128 MB, replication 3, 200 shuffle partitions, 300 MB reserved, 0.6 fraction, 384 MB overhead...) with its source quote; each one is tested.
   - `tests/music.test.ts` and `tests/render.test.tsx` cover the music client and render every route and lesson.

Headings, quiz questions, wrong answer options and button labels are not facts, so they are not checked.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # all ground-truth, logic and render tests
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
