import type { More } from '../more'

export const p01_09: Record<number, More> = {
  1: {
    'What is Big Data?': {
      c: [['When is data considered Big Data?', 'If the data is huge, fast-moving, and comes in multiple formats, it is considered Big Data.']],
      q: [['Big Data is data that traditional systems cannot store, process or analyze because it is…', 'Too large Generated too fast Too complex or unstructured', 'Encrypted, archived and rarely read', 'Stored in more than one table']],
      x: { kind: 'match', prompt: 'Complete the picture of Big Data.', pairs: [
        { left: 'The definition', right: 'Big Data refers to datasets that are: Too large Generated too fast Too complex or unstructured' },
        { left: 'A traditional system', right: 'single-machine databases (MySQL, Oracle)' },
        { left: 'The test', right: 'If the data is huge, fast-moving, and comes in multiple formats' },
      ] },
    },
    'Why Big Data needs new technology': {
      c: [['Which platforms do Big Data workloads require?', 'Such workloads require distributed platforms like Hadoop and Apache Spark for processing.']],
      q: [['Why do traditional systems struggle with Big Data?', 'Cannot handle unstructured data Have limited scalability Cannot process real-time data streams', 'They cannot run SQL at all', 'They only run in the cloud']],
      x: { kind: 'sort', prompt: 'A limitation of traditional systems, or what Big Data needs?', buckets: ['Traditional limitation', 'What is needed'], items: [
        { text: 'Cannot handle unstructured data', bucket: 0 },
        { text: 'Have limited scalability', bucket: 0 },
        { text: 'Cannot process real-time data streams', bucket: 0 },
        { text: 'distributed platforms like Hadoop and Apache Spark', bucket: 1 },
      ] },
    },
    'Enter Apache Spark': {
      q: [['What sets Spark apart from Hadoop MapReduce?', 'Spark performs most operations in memory', 'Spark only runs on a single machine', 'Spark can only read data from HDFS', 'Unlike Hadoop MapReduce, Spark performs most operations in memory']],
      x: { kind: 'sort', prompt: 'A cluster manager Spark runs on, or a data source it reads?', buckets: ['Cluster manager', 'Data source'], items: [
        { text: 'YARN', bucket: 0 }, { text: 'Kubernetes', bucket: 0 }, { text: 'standalone mode', bucket: 0 },
        { text: 'HDFS', bucket: 1 }, { text: 'ADLS', bucket: 1 }, { text: 'Kafka', bucket: 1 },
      ] },
    },
  },
  2: {
    'What is MapReduce?': {
      q: [['What is the goal of processing data where it lives on the Data-Nodes?', 'minimizing the need to transfer large datasets across the network', 'keeping every dataset in memory', 'avoiding the need for a Reduce phase']],
    },
    'Watch the data flow': {
      c: [['Where does a mapper keep its intermediate results?', 'These intermediate results are stored locally on the same machine in temporary files.']],
    },
    'Shuffle: the expensive part': {
      q: [['Why is the shuffle usually the most expensive phase?', 'because it involves heavy network I/O', 'because it compiles the code again', 'because it deletes the input files']],
      x: { kind: 'order', prompt: 'Order what happens in the shuffle.', steps: [
        'The Hadoop framework figures out which reducer is responsible for which key.',
        'Each mapper sends (over the network) the relevant key-value pairs to the appropriate reducer.',
      ] },
    },
    'Sort, reduce, output': {
      x: { kind: 'order', prompt: 'Order the final phase of a MapReduce job.', steps: [
        'Hadoop automatically sorts all the keys so that the reducer function receives keys in sorted order.',
        'Now, the reducer function runs once per unique key.',
        'Reducers write their final aggregated results back to HDFS.',
      ] },
    },
    'Challenges with MapReduce': {
      c: [['Which processing style is MapReduce limited to?', 'MapReduce supports only batch processing']],
      x: { kind: 'match', prompt: 'Match each challenge with its detail.', pairs: [
        { left: 'Performance', right: 'Lot of disk IOs' },
        { left: 'Code', right: 'Hard to write the code' },
        { left: 'Modes', right: 'supports only batch processing' },
        { left: 'Development', right: 'have to bundle full code and run it on cluster' },
      ] },
    },
  },
  3: {
    'Why cloud storage won': {
      q: [['How does cloud storage change what you pay for?', 'Pay only for storage used; no upfront capital expense.', 'You buy the hardware for peak load in advance.', 'You pay per DataNode per year.']],
    },
  },
  4: {
    'What is Apache Spark?': {
      q: [['Which part of Spark provides task distribution, scheduling and I/O?', 'Spark Core', 'MLlib', 'GraphX', 'Spark Core is the heart of Apache Spark and it is responsible for providing distributed task transmission, scheduling, and I/O functionality.']],
      x: { kind: 'order', prompt: 'Put the story of Spark in order.', steps: [
        'Apache Spark started in 2009 as a research project at the University of California, Berkeley.',
        'In summary Spark is a multi language , in memory , distributed compute engine.',
      ] },
    },
    'Spark advantages over MapReduce': {
      c: [['How does Spark keep intermediate data?', 'Spark keeps intermediate data in memory using RDD/DataFrame caching.']],
      q: [['How much faster than MapReduce is Spark often, for many workloads?', '10x to 100x faster', '2x faster at most', 'The same speed', 'Often 10x to 100x faster than MapReduce for many workloads.']],
    },
    'Spark ecosystem and APIs': {
      q: [['Which Spark component is for graph analytics?', 'GraphX', 'MLlib', 'Spark SQL', 'Graph analytics (social networks etc.)']],
    },
  },
  5: {
    'Why Docker for Spark': {
      c: [['What does Docker let you bundle into a container?', 'bundle Spark, Java, Python, and all required dependencies into a single package called a container']],
      q: [['Why does the course use Docker?', 'to make Spark setup simple, repeatable, and OS independent', 'to make Spark jobs run faster than on a cluster', 'to replace Python with Java', 'not to learn Docker, but to make Spark setup simple, repeatable, and OS independent.']],
      x: { kind: 'sort', prompt: 'Something Spark needs installed, or the problem of doing it by hand?', buckets: ['Spark needs', 'By hand'], items: [
        { text: 'Java', bucket: 0 }, { text: 'Spark binaries', bucket: 0 }, { text: 'environment variables', bucket: 0 },
        { text: 'different on Windows, Mac, and Linux', bucket: 1 }, { text: 'it works on my machine', bucket: 1 },
      ] },
    },
    'Image, container, Dockerfile, Docker Hub': {
      q: [['What is a running version of a Docker image?', 'A container', 'A Dockerfile', 'Docker Hub', 'A container is the running version of an image.']],
    },
  },
  6: {
    lambda: {
      q: [['What is a lambda used for?', 'short, one-line operations', 'long classes with many methods', 'declaring cluster resources', 'It\'s used for short, one-line operations.']],
      x: { kind: 'sort', prompt: 'True of lambda, according to the lesson?', buckets: ['lambda', 'Not lambda'], items: [
        { text: 'short, one-line operations', bucket: 0 },
        { text: 'Used heavily in Spark RDDs and DataFrames', bucket: 0 },
        { text: 'a full function using def', bucket: 1 },
      ] },
    },
    'Normal function vs lambda': {
      c: [['When would you choose a lambda over def?', 'When defining a full function using def is unnecessary']],
      q: [['When is a lambda preferred to a normal function?', 'When defining a full function using def is unnecessary', 'When the logic needs many statements', 'When the function must have a docstring']],
      x: { kind: 'match', prompt: 'Match the form with its use.', pairs: [
        { left: 'lambda', right: 'short, one-line operations' },
        { left: 'def', right: 'defining a full function using def' },
      ] },
    },
  },
  7: {
    'What is an RDD?': {
      c: [['What is an RDD?', 'An immutable, distributed collection of objects']],
      q: [['Which describes an RDD?', 'An immutable, distributed collection of objects', 'A mutable table on one machine', 'A file format stored on HDFS']],
      x: { kind: 'sort', prompt: 'What an RDD is, or why it was introduced?', buckets: ['What it is', 'Why introduced'], items: [
        { text: 'immutable', bucket: 0 }, { text: 'distributed collection', bucket: 0 }, { text: 'Spread across multiple nodes', bucket: 0 },
        { text: 'Supporting reuse of intermediate data', bucket: 1 },
      ] },
    },
    'Why RDD was introduced': {
      c: [['How does an RDD provide fault tolerance?', 'Providing fault tolerance without replication']],
      q: [['RDD provides fault tolerance…', 'without replication', 'by keeping three copies', 'by writing every step to HDFS', 'Providing fault tolerance without replication']],
      x: { kind: 'match', prompt: 'Why was RDD introduced?', pairs: [
        { left: 'Speed', right: 'Allowing in memory processing' },
        { left: 'Reuse', right: 'Supporting reuse of intermediate data' },
        { left: 'Failures', right: 'Providing fault tolerance without replication' },
      ] },
    },
    'Why laziness is good': {
      c: [['With lazy transformations, what does a take of 10 records read?', 'it will bring only 10 records from storage to memory']],
    },
    'RDD demo: top 5 states by sales': {
      c: [['What does the RDD demo compute?', 'top 5 states with highest total sales for delivered orders']],
      q: [['Which orders count in the RDD demo?', 'delivered orders', 'cancelled orders', 'all orders', 'top 5 states with highest total sales for delivered orders']],
    },
  },
  8: {
    'RDD vs DataFrame vs Spark SQL': {
      c: [['RDD, DataFrame, Spark SQL: how do they differ?', 'RDD = raw data DataFrame = structured data with schema Spark SQL = stored data with schema']],
      q: [['Why can Spark not optimize an RDD well?', 'because it knows nothing about structure', 'because an RDD is not distributed', 'because an RDD cannot be cached', 'Spark cannot optimize well because it knows nothing about structure']],
    },
    'Reading data and enforcing a schema': {
      c: [['What happens if you give a wrong datatype in the schema?', 'if you give wrong datatype it wont fail, just have null values']],
      q: [['You enforce a wrong datatype while reading. What happens?', 'it wont fail, just have null values', 'the job fails immediately', 'Spark infers the right type instead', 'if you give wrong datatype it wont fail, just have null values']],
      x: { kind: 'order', prompt: 'You give a wrong datatype. Put the statement in order.', steps: ['if you give wrong datatype', 'it wont fail', 'just have null values'] },
    },
    'Lazy evaluation and jobs': {
      q: [['How many jobs does Spark create?', 'number of jobs = number of actions', 'one per transformation', 'one per partition', 'Transformations are lazy, actions are eager. number of jobs = number of actions']],
    },
    'Initial number of partitions': {
      q: [['Roughly how big is each initial partition by default?', '128 MB', '1 GB', '64 KB', 'Each partition is roughly 128 MB by default']],
    },
    'Narrow vs wide transformations': {
      q: [['How is the number of stages worked out?', 'number of stages = 1 + number of wide transformations', 'number of stages = number of actions', 'number of stages = number of partitions', 'Every wide transformation creates a new stage . number of stages = 1 + number of wide transformations.']],
    },
    'Inside groupBy and join': {
      c: [['Why is a join usually more expensive than a groupBy?', 'Join shuffle two datasets']],
    },
  },
  9: {
    'Selecting and shaping columns': {
      c: [['Are select and filter style operations narrow or wide?', 'They are narrow transformations (lazy).']],
      q: [['Which job does filtering do?', 'Used to filter rows based on a condition.', 'Used to rename an existing column in a DataFrame.', 'Used to change the data type of a column.']],
    },
    'when / otherwise': {
      c: [['What is when/otherwise equivalent to in SQL?', 'Equivalent to CASE WHEN in SQL']],
      q: [['when/otherwise in the DataFrame API corresponds to which SQL construct?', 'CASE WHEN', 'GROUP BY', 'UNION ALL', 'Equivalent to CASE WHEN in SQL']],
      x: { kind: 'match', prompt: 'Match the idea.', pairs: [
        { left: 'What it does', right: 'Used to apply conditional logic on columns' },
        { left: 'In SQL', right: 'Equivalent to CASE WHEN in SQL' },
      ] },
    },
    'Sorting, dedup and set operations': {
      q: [['How does union match columns?', 'Column names are not used for matching, only position.', 'By column name, in any order.', 'By data type only.']],
    },
    Aggregations: {
      c: [['What does groupBy aggregation return?', 'One output row per group']],
      q: [['What does an aggregation over the entire DataFrame produce?', 'one row', 'one row per input row', 'one row per partition', 'Aggregation is applied on the entire DataFrame, producing one row.']],
    },
    'Window functions': {
      q: [['How does a window differ from groupBy?', 'window keeps rows', 'window reduces rows', 'window never shuffles']],
    },
    UDFs: {
      c: [['What is a UDF?', 'define your own custom function and use it in Spark just like a built in function']],
      q: [['What does a UDF let you do?', 'define your own custom function and use it in Spark', 'skip the shuffle in a join', 'change the number of executors', 'UDF (User Defined Function) allows you to define your own custom function and use it in Spark just like a built in function.']],
      x: { kind: 'match', prompt: 'Complete the UDF definition.', pairs: [{ left: 'UDF stands for', right: 'User Defined Function' }, { left: 'What you write', right: 'your own custom function' }, { left: 'How it is used', right: 'just like a built in function' }] },
    },
  },
}
