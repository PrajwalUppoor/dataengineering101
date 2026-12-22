import type { Module } from '../types'

export const pyPandas: Module = {
  num: 44,
  slug: 'python-pandas',
  title: 'Python: pandas',
  file: 'research/python/03-pandas.md',
  books: ['William Ayd & Matthew Harrison, Pandas Cookbook, 3rd Edition (Packt, 2024)'],
  summary: 'pandas 3 for data engineers: explicit indexing, vectorized masks, agg vs transform, safe merges and merge_asof, nullable dtypes, time zones, chunked reads and Parquet pushdown.',
  minutes: 16,
  sections: [
    {
      heading: 'pandas 3.0 changed two defaults',
      cite: 'PD3 §Dedicated string data type by default, §Consistent copy/view behaviour with Copy-on-Write',
      points: [
        'Strings get a dedicated str dtype (PyArrow-backed when PyArrow is installed) instead of object.',
        'Code that checks dtype == object breaks.',
        'Copy-on-Write is always on. Every indexing result and every method result behaves as a copy.',
        'Chained assignment (df[df.x > 0]["y"] = 1) never works, SettingWithCopyWarning is gone, and defensive .copy() calls are unnecessary.',
      ],
      callout: 'Pandas Cookbook 3e (2024) targets pandas 2.x; where pandas 3.0 (Jan 2026) changed behaviour, the pandas 3.0 release notes win and the difference is noted.',
      pylab: {
        title: 'Chained assignment never works',
        task: 'Set status to "big" for orders over 100. In pandas 3 the chained assignment in the starting code changes nothing. Assign on the DataFrame itself with .loc.',
        packages: ['pandas'],
        setup: `import pandas as pd
df = pd.DataFrame({"id": [1, 2, 3], "amt": [50, 150, 300], "status": ["small"] * 3})`,
        start: `df[df.amt > 100]["status"] = "big"
print(df.status.tolist())`,
        solution: `df.loc[df.amt > 100, "status"] = "big"
print(df.status.tolist())`,
        expect: `['small', 'big', 'big']`,
      },
    },
    {
      heading: 'Indexing and masks',
      cite: 'PDC ch2 §Position-based selection of a DataFrame, §Label-based selection from a DataFrame',
      points: [
        'ser[3] looks up the label 3, not position 3, unless the index is the default RangeIndex.',
        'Always say what you mean: .iloc for position, .loc for label.',
        '.iloc takes [rows, cols] positions, and slices exclude the end. .loc takes labels, and label slices include both ends.',
        'Vectorized methods (ser.sum(), ser * 2, .str and .dt accessors) run the loop in C, without the Python interpreter.',
        'Combine them with &, | and ~, and wrap each comparison in parentheses (& binds tighter than >).',
        'Arithmetic aligns on index labels, and a label missing from one side gives NaN.',
      ],
    },
    {
      heading: 'agg, transform and windows',
      cite: 'PDC ch5 §Aggregations, §Transformations; ch8 §Group by basics',
      viz: 'pd-agg',
      points: [
        'groupby(...).agg(...) reduces each group to one row. transform(...) returns a result the same shape as the input, aligned to the original rows',
        'Named aggregation: agg(total=("amt", "sum")).',
        'Use it only as a last resort, after agg and transform.',
        "rolling(n) looks back over n rows; a window that isn't full gives NaN unless you set min_periods.",
        'groupby(...).rolling(...) gives per-group windows.',
      ],
      pylab: {
        title: 'Percent of group total',
        task: 'Add a pct column: each order\'s share of its region\'s total, rounded to 2 places. Use transform so the result lines up with the original rows.',
        packages: ['pandas'],
        setup: `import pandas as pd
df = pd.DataFrame({"region": ["eu", "eu", "us", "us", "us"], "amt": [30, 70, 10, 30, 60]})`,
        start: `df["pct"] = df.amt / df.amt.sum()
print(df.pct.round(2).tolist())`,
        solution: `df["pct"] = df.amt / df.groupby("region").amt.transform("sum")
print(df.pct.round(2).tolist())`,
        expect: `[0.3, 0.7, 0.1, 0.3, 0.6]`,
      },
    },
    {
      heading: 'Merges, merge_asof and reshaping',
      cite: 'PDC ch7 §Merging DataFrames with pd.merge; PD-MERGE',
      viz: 'pd-asof',
      points: [
        'The default is an inner join; how can be left, right, outer or cross.',
        'indicator=True adds _merge (left_only, right_only, both), which is useful for reconciliation.',
        'validate="one_to_one" / "many_to_one" raises if keys are duplicated where they shouldn\'t be, catching row explosion before it happens.',
        'Null keys match each other, unlike SQL joins, which can create unexpected rows. Drop or fill null keys first.',
        'Both sides must be sorted by the key.',
        'Classic use: attach the latest exchange rate, price or dimension version that was valid at each event\'s time.',
        'pivot: long to wide, and fails on duplicate entries.',
      ],
      pylab: {
        title: 'The rate that was valid at the time',
        task: 'Attach to each trade the latest EUR rate published at or before the trade time. Use pd.merge_asof on ts and print the rate per trade.',
        packages: ['pandas'],
        setup: `import pandas as pd
trades = pd.DataFrame({"ts": pd.to_datetime(["2026-01-01 10:05", "2026-01-01 10:30", "2026-01-01 11:10"]), "id": [1, 2, 3]})
rates = pd.DataFrame({"ts": pd.to_datetime(["2026-01-01 10:00", "2026-01-01 10:20", "2026-01-01 11:00"]), "rate": [1.10, 1.12, 1.15]})`,
        start: `out = trades.merge(rates, on="ts", how="left")
print(out.rate.tolist())`,
        solution: `out = pd.merge_asof(trades, rates, on="ts")
print(out.rate.tolist())`,
        expect: `[1.1, 1.12, 1.15]`,
      },
    },
    {
      heading: 'Nullable dtypes',
      cite: 'PDC ch3 §Integral types, §Missing value handling, §PyArrow decimal types, §PyArrow List types',
      points: [
        'One missing value turns an int64 column into float64. That\'s slower, and large integers lose precision.',
        'A missing value turns a boolean column into object, which accepts anything.',
        "Extension (nullable) dtypes (Int64, Float64, boolean, string) use pd.NA without changing the column's type.",
        'Filling missing values with 0 and casting back changes the data, so counts and means come out different.',
        'object dtype is "one of the worst" choices: it enforces nothing and is slow.',
      ],
    },
    {
      heading: 'Missing values and time zones',
      cite: 'PDC ch9 §Timezone handling',
      viz: 'pd-tz',
      points: [
        'Never compare == np.nan, which is always False.',
        'The most common timestamp bug is timezones. A source sends midnight UTC, someone converts it to US Eastern local time, then truncates to a date, and the row moves to the previous day, which skews weekly, monthly and yearly buckets.',
        'tz_localize attaches a zone to naive times.',
        'tz_convert changes the zone of aware times (the same instant).',
        'Store and compute in UTC, and convert only for display.',
        'errors="coerce" turns unparseable values into NaT instead of raising, so count them afterwards.',
      ],
    },
    {
      heading: 'Big files: chunks and Parquet',
      cite: 'PDC ch4 §Apache Parquet; PD-PARQUET',
      points: [
        'Stream with chunksize=, which returns an iterator of DataFrames, and aggregate as you go.',
        'Skip unneeded columns with usecols=.',
        'It stores type metadata, so dtypes survive a round trip, unlike CSV.',
        'Column pruning: columns=[...] reads only those columns, which is cheap because the format is columnar.',
        'Predicate pushdown: filters=[("region", "==", "EU")] (a list of tuples, or a list of lists for OR) lets the engine skip partitions and row groups.',
      ],
      exercise: {
        kind: 'match',
        prompt: 'Which method has which meaning?',
        pairs: [
          { left: '.agg', right: 'reduces each group to one row' },
          { left: '.transform', right: 'returns a result the same shape as the input' },
          { left: '.map', right: 'calls a Python function per element' },
          { left: '.pipe(func)', right: "It's a matter of style, not speed" },
        ],
      },
    },
  ],
  flashcards: [
    { front: 'Does chained assignment work in pandas 3?', back: 'Chained assignment (df[df.x > 0]["y"] = 1) never works' },
    { front: 'Do .loc label slices include the end?', back: '.loc takes labels, and label slices include both ends.' },
    { front: 'What does transform return?', back: 'a result the same shape as the input, aligned to the original rows' },
    { front: 'How do pandas joins treat null keys?', back: 'Null keys match each other, unlike SQL joins, which can create unexpected rows.' },
    { front: 'What must be true before merge_asof?', back: 'Both sides must be sorted by the key.' },
    { front: 'What happens to an int64 column with one missing value?', back: 'One missing value turns an int64 column into float64.' },
    { front: 'Where should timestamps be stored and computed?', back: 'Store and compute in UTC, and convert only for display.' },
  ],
  quiz: [
    {
      q: 'df.merge(dim, on="customer_id") suddenly returns more rows than df. Which option would have raised instead?',
      options: ['indicator=True', 'validate="many_to_one"', 'how="inner"', 'suffixes='],
      answer: 1,
      evidence: 'validate="one_to_one" / "many_to_one" raises if keys are duplicated where they shouldn\'t be, catching row explosion before it happens.',
    },
    {
      q: 'Midnight UTC orders are converted to US Eastern and truncated to a date. Which day do they land on?',
      options: ['The same day', 'The next day', 'the previous day', 'NaT'],
      answer: 2,
      evidence: 'A source sends midnight UTC, someone converts it to US Eastern local time, then truncates to a date, and the row moves to the previous day',
    },
    {
      q: 'Which is the last resort for per-group logic?',
      options: ['groupby.apply', 'agg', 'transform', 'Named aggregation'],
      answer: 0,
      evidence: 'Use it only as a last resort, after agg and transform.',
    },
    {
      q: 'Which read_parquet argument skips partitions and row groups?',
      options: ['columns=', 'chunksize=', 'usecols=', 'filters='],
      answer: 3,
      evidence: 'Predicate pushdown: filters=[("region", "==", "EU")] (a list of tuples, or a list of lists for OR) lets the engine skip partitions and row groups.',
    },
  ],
  reels: [
    { hook: 'pandas 3 in two lines', lines: ['Strings get a dedicated str dtype', 'Copy-on-Write is always on.', 'Chained assignment (df[df.x > 0]["y"] = 1) never works'] },
    { hook: 'The time zone bug', lines: ['The most common timestamp bug is timezones.', 'the row moves to the previous day, which skews weekly, monthly and yearly buckets.', 'Store and compute in UTC, and convert only for display.'] },
  ],
}
