import type { Module } from './types'

export const m01_05: Module[] = [
  {
    num: 1,
    slug: 'big-data-history',
    title: 'Big Data History and Evolution',
    file: '01_Big_Data_History_and_Evolution.pdf',
    summary: 'If the data is huge, fast-moving, and comes in multiple formats, it is considered Big Data.',
    minutes: 9,
    sections: [
      {
        heading: 'What is Big Data?',
        points: [
          'Big Data refers to datasets that are: Too large Generated too fast Too complex or unstructured',
          'to be stored, processed, or analyzed using traditional systems like single-machine databases (MySQL, Oracle).',
        ],
        callout: 'If the data is huge, fast-moving, and comes in multiple formats, it is considered Big Data.',
      },
      {
        heading: 'The 3Vs of Big Data',
        points: [
          'Volume Large quantities of data generated from multiple sources.',
          'YouTube: 500 hours uploaded every minute',
          'Velocity Speed at which data is generated and needs to be processed.',
          'Uber ride tracking and surge price calculation in real time',
          'Variety Different formats and structures of data.',
        ],
        table: {
          head: ['Type', 'Example'],
          rows: [
            ['Structured', 'SQL tables, transactional data'],
            ['Semi structured', 'JSON, XML, logs'],
            ['Unstructured', 'Images, videos, PDFs, audio, emails'],
          ],
        },
      },
      {
        heading: 'Why Big Data needs new technology',
        points: [
          'Traditional systems struggle because they: Cannot handle unstructured data Have limited scalability Cannot process real-time data streams',
          'Such workloads require distributed platforms like Hadoop and Apache Spark for processing.',
        ],
      },
      {
        heading: 'Monolithic vs distributed systems',
        viz: 'scaling',
        points: [
          'A monolithic system keeps all its data in one place, usually a single database running on one machine.',
          'Scaling is done by upgrading the same server with more RAM, CPU, or storage, but this approach has a natural physical limit.',
          'In a distributed system, data is stored across many machines (nodes) instead of one.',
          'Replication ensures that the system continues to operate even if one node fails, providing reliability and fault tolerance.',
          'When I say resources it means : Storage , CPU (no of cores) , RAM',
          'Compute is CPU + RAM',
        ],
        callout: 'Distributed systems: many machines, scalable, fault tolerant, and suitable for Big Data.',
      },
      {
        heading: 'Hadoop and its three core components',
        points: [
          'Hadoop is an open source framework used to store and process large-scale data across a cluster of machines.',
          'HDFS is the storage layer of Hadoop.',
          'YARN is the resource management layer. It decides which application runs where and how much compute it gets.',
          "MapReduce is Hadoop's original computation framework.",
        ],
      },
      {
        heading: 'Challenges with Hadoop',
        points: [
          'Slow Processing: Hadoop uses disk-based processing, making jobs much slower than modern in-memory engines like Spark.',
          "Not Real-Time: It's designed for batch processing and struggles with real-time or streaming use cases.",
          'Hard to Develop: Writing MapReduce code requires low-level programming, making development slower and less flexible for data engineers.',
          'Complex Ecosystem: The Hadoop stack is large and can be difficult to integrate, manage, and learn. (Pig, Hive, Oozie, HBase, Sqoop)',
        ],
      },
      {
        heading: 'Enter Apache Spark',
        points: [
          'Apache Spark is a modern distributed data processing engine designed to process large-scale data quickly and efficiently.',
          'Unlike Hadoop MapReduce, Spark performs most operations in memory',
          'Spark can run on multiple cluster managers like YARN, Kubernetes, or standalone mode and can read data from HDFS, S3, ADLS, Kafka, and many other systems.',
          'Spark code can be written in python, java, scala , R but Python is most popular and easy to learn.',
        ],
        callout: 'Spark + Python = PySpark',
      },
    ],
    flashcards: [
      { front: 'What are the 3Vs of Big Data?', back: 'Volume Large quantities of data generated from multiple sources.' },
      { front: 'Define Velocity.', back: 'Speed at which data is generated and needs to be processed.' },
      { front: 'Give an example of semi-structured data.', back: 'Semi structured JSON, XML, logs' },
      { front: 'How does a monolithic system scale?', back: 'Scaling = Add more RAM/CPU (Vertical Scaling)' },
      { front: 'How does a distributed system scale?', back: 'Scaling = Add more machines (Horizontal Scaling)' },
      { front: 'What does "compute" mean?', back: 'Compute is CPU + RAM' },
      { front: 'What are the three core components of Hadoop?', back: 'HDFS (Hadoop Distributed File System)' },
      { front: 'What is YARN responsible for?', back: 'Manages cluster resources like CPU and memory' },
      { front: 'Why is Hadoop slow?', back: 'Hadoop uses disk-based processing, making jobs much slower than modern in-memory engines like Spark.' },
      { front: 'What is PySpark?', back: 'Spark + Python = PySpark' },
    ],
    quiz: [
      {
        q: 'Amazon customer reviews are which type of data?',
        options: ['Structured', 'Text (Unstructured)', 'Semi structured', 'Binary'],
        answer: 1,
        evidence: 'Customer reviews Text (Unstructured)',
      },
      {
        q: 'How does a distributed system scale?',
        options: ['Add more RAM/CPU', 'Add more machines (Horizontal Scaling)', 'Buy a faster disk', 'Compress the data'],
        answer: 1,
        evidence: 'Scaling = Add more machines (Horizontal Scaling)',
      },
      {
        q: 'Which Hadoop component is the resource management layer?',
        options: ['HDFS', 'MapReduce', 'YARN', 'Hive'],
        answer: 2,
        evidence: 'YARN is the resource management layer.',
      },
      {
        q: 'What is the main reason Hadoop MapReduce is slower than Spark?',
        options: ['Hadoop uses disk-based processing', 'It only supports Java', 'It has no replication', 'It cannot run on a cluster'],
        answer: 0,
        evidence: 'Hadoop uses disk-based processing, making jobs much slower than modern in-memory engines like Spark.',
      },
    ],
    reels: [
      {
        hook: 'Is it Big Data?',
        lines: ['Too large', 'Generated too fast', 'Too complex or unstructured', 'If the data is huge, fast-moving, and comes in multiple formats, it is considered Big Data.'],
      },
      {
        hook: 'Scale up or scale out?',
        lines: ['Scaling = Add more RAM/CPU (Vertical Scaling)', 'Scaling = Add more machines (Horizontal Scaling)', 'Distributed systems: many machines, scalable, fault tolerant, and suitable for Big Data.'],
      },
    ],
  },
  {
    num: 2,
    slug: 'map-reduce',
    title: 'Introduction to MapReduce',
    file: '02_Introduction_to_Map-Reduce.pdf',
    summary: "MapReduce is Hadoop's original processing framework for handling large datasets in a distributed manner.",
    minutes: 8,
    sections: [
      {
        heading: 'What is MapReduce?',
        points: [
          'It breaks jobs into smaller tasks and executes them in parallel across multiple nodes.',
          'The goal is to process data where it lives on the Data-Nodes minimizing the need to transfer large datasets across the network.',
          'MapReduce works in two main phases: Map and Reduce, with a Shuffle/Sort step in between.',
        ],
      },
      {
        heading: 'Watch the data flow',
        viz: 'mapreduce',
        points: [
          'Goal: Let say we have orders data and we want total sales for each category.',
          'Reads its local data block from HDFS',
          'These intermediate results are stored locally on the same machine in temporary files.',
          'No data is sent across the network yet.',
        ],
      },
      {
        heading: 'Shuffle: the expensive part',
        points: [
          'The Hadoop framework figures out which reducer is responsible for which key.',
          'Each mapper sends (over the network) the relevant key-value pairs to the appropriate reducer.',
          "This cross-node movement is the shuffle -- and it's usually the most expensive phase (because it involves heavy network I/O).",
        ],
      },
      {
        heading: 'Sort, reduce, output',
        points: [
          'Hadoop automatically sorts all the keys so that the reducer function receives keys in sorted order.',
          'It also groups all values for the same key together.',
          'Now, the reducer function runs once per unique key.',
          'Reducers write their final aggregated results back to HDFS.',
        ],
        callout: 'Sort starts during shuffle (partial merge on mapper output) and completes before reducer input (final merge sort on reducer side)',
      },
      {
        heading: 'Challenges with MapReduce',
        points: [
          '1- Performance issues : Lot of disk IOs',
          '2- Hard to write the code',
          '3- MapReduce supports only batch processing',
          '5- no interactive mode ..have to bundle full code and run it on cluster and output files will be generated',
        ],
      },
    ],
    flashcards: [
      { front: 'What are the phases of MapReduce?', back: 'MapReduce works in two main phases: Map and Reduce, with a Shuffle/Sort step in between.' },
      { front: 'What does a Mapper produce?', back: 'Mapper converts input into key-value pairs.' },
      { front: 'Which MapReduce phase is usually the most expensive?', back: "This cross-node movement is the shuffle -- and it's usually the most expensive phase (because it involves heavy network I/O)." },
      { front: 'How many times does the reducer function run?', back: 'the reducer function runs once per unique key.' },
      { front: 'Where do reducers write their output?', back: 'Reducers write their final aggregated results back to HDFS.' },
      { front: 'Name a MapReduce output file.', back: 'Each reducer writes one output file (e.g. part-r-00001 , part-r-00002 , etc.)' },
    ],
    quiz: [
      {
        q: 'During the Map phase, where are intermediate results stored?',
        options: ['Sent straight to the reducers', 'Locally on the same machine in temporary files', 'In the NameNode', 'In the driver'],
        answer: 1,
        evidence: 'These intermediate results are stored locally on the same machine in temporary files.',
      },
      {
        q: 'Reducer 1 receives (Electronics, 200) and (Electronics, 400). What does it output?',
        options: ['Electronics 200', 'Electronics 400', 'Electronics [200, 400] sum = 600', 'Electronics 2'],
        answer: 2,
        evidence: 'Electronics [200, 400] sum = 600',
      },
      {
        q: 'What kind of processing does MapReduce support?',
        options: ['Only streaming', 'Only batch processing', 'Interactive queries', 'Real-time and batch'],
        answer: 1,
        evidence: '3- MapReduce supports only batch processing',
      },
    ],
    reels: [
      {
        hook: 'MapReduce in 4 beats',
        lines: ['Mapper converts input into key-value pairs.', 'The system groups values with the same key.', 'Reducer aggregates grouped data (like sum, count).', 'Produces final output.'],
      },
    ],
  },
  {
    num: 3,
    slug: 'hdfs-vs-cloud',
    title: 'HDFS vs Cloud Data Storage',
    file: '03_HDFS_vs_Cloud_Data_Storage.pdf',
    summary: 'HDFS (Hadoop Distributed File System) is the storage layer of Hadoop.',
    minutes: 10,
    sections: [
      {
        heading: 'HDFS architecture',
        points: [
          'HDFS follows a master and worker architecture.',
          'Stores metadata about files, directories, and block locations.',
          'Does not store the actual file data.',
          'Send heartbeat and block reports to the NameNode.',
          'Each block is copied to multiple DataNodes (default replication factor = 3).',
        ],
      },
      {
        heading: 'Split a file into blocks',
        viz: 'hdfs',
        points: [
          'A large file is broken into blocks.',
          'Blocks are distributed across different DataNodes.',
          'Each block is replicated multiple times for fault tolerance.',
          'Metadata about file-to-block mapping is stored in the NameNode.',
        ],
        table: {
          head: ['Block', 'Size'],
          rows: [
            ['Block 1', '128 MB'],
            ['Block 2', '128 MB'],
            ['Block 3', '44 MB (remaining data)'],
          ],
        },
      },
      {
        heading: 'Challenges with HDFS',
        points: [
          'To store more data, companies must buy and manage more servers.',
          'Storage is tightly couples with compute . If cluster goes down then you can not access data.',
          'If the NameNode goes down, the entire system becomes inaccessible.',
          'Replication (usually x3) means storage cost triples.',
          'Designed for large sequential reads, not fast low-latency access.',
        ],
      },
      {
        heading: 'Why cloud storage won',
        points: [
          'Modern cloud storage systems like Amazon S3, Azure Data Lake Storage, and Google Cloud Storage address many of the limitations of HDFS.',
          'Scale storage instantly without buying hardware.',
          'Pay only for storage used; no upfront capital expense.',
          'Compute engines (Spark, Snowflake, Databricks, BigQuery) can scale independently.',
        ],
      },
      {
        heading: 'Data lake vs warehouse vs lakehouse',
        points: [
          'Schema-on-write (data must be modeled before storing)',
          'Schema-on-read (structure applied at query time)',
          'Combines the best of data lake + data warehouse',
          'Popular examples include Databricks Delta Lake, Apache Iceberg, and Apache Hudi.',
        ],
        table: {
          head: ['Feature', 'Data Lake', 'Data Warehouse', 'Lakehouse'],
          rows: [
            ['Schema', 'Schema-on-read', 'Schema-on-write', 'Both'],
            ['Cost', 'Low', 'Higher', 'Medium'],
            ['Performance', 'Medium', 'High', 'High'],
            ['ACID Transactions', 'No', 'Yes', 'Yes'],
            ['ML Support', 'Strong', 'Limited', 'Strong'],
          ],
        },
      },
    ],
    flashcards: [
      { front: 'What does the NameNode store?', back: 'Stores metadata about files, directories, and block locations.' },
      { front: 'What do DataNodes do?', back: 'Store the actual data blocks.' },
      { front: 'Default HDFS replication factor?', back: 'Each block is copied to multiple DataNodes (default replication factor = 3).' },
      { front: 'How is a 300 MB file stored with 128 MB blocks?', back: 'Block 3 44 MB (remaining data)' },
      { front: 'What is the single point of failure in HDFS?', back: 'If the NameNode goes down, the entire system becomes inaccessible.' },
      { front: 'What is schema-on-read?', back: 'Schema-on-read (structure applied at query time)' },
      { front: 'What does a lakehouse support?', back: 'Supports raw data storage + analytics + ACID transactions' },
      { front: 'Name the key cloud advantage for compute.', back: 'Separation of storage and compute' },
    ],
    quiz: [
      {
        q: 'A 300 MB file with a 128 MB block size is split into how many blocks?',
        options: ['2', '3', '4', '300'],
        answer: 1,
        evidence: 'File is split into 3 blocks',
      },
      {
        q: 'Which statement about the NameNode is true?',
        options: ['It stores the actual file data', 'Does not store the actual file data', 'It is a worker', 'It replicates blocks to S3'],
        answer: 1,
        evidence: 'Does not store the actual file data.',
      },
      {
        q: 'Which storage approach uses schema-on-write?',
        options: ['Data Lake', 'Data Warehouse', 'HDFS', 'Object storage'],
        answer: 1,
        evidence: 'Schema-on-write (data must be modeled before storing)',
      },
      {
        q: 'Why is HDFS not cost-effective at large scale?',
        options: ['Replication (usually x3) means storage cost triples.', 'It uses SSDs only', 'It charges per query', 'It compresses nothing'],
        answer: 0,
        evidence: 'Replication (usually x3) means storage cost triples.',
      },
    ],
    reels: [
      {
        hook: '300 MB walks into HDFS',
        lines: ['File size: 300 MB', 'Block size: 128 MB', 'File is split into 3 blocks', 'So each block will have 3 copies across different DataNodes.'],
      },
      {
        hook: 'Lake, warehouse or lakehouse?',
        lines: ['Stores raw data of any format', 'Stores structured and cleaned data', 'Combines the best of data lake + data warehouse'],
      },
    ],
  },
  {
    num: 4,
    slug: 'intro-to-spark',
    title: 'Introduction to Spark',
    file: '04_Introduction_to_Spark.pdf',
    summary: 'In summary Spark is a multi language , in memory , distributed compute engine.',
    minutes: 10,
    sections: [
      {
        heading: 'What is Apache Spark?',
        points: [
          'Apache Spark is an open source analytics engine used for big data workloads.',
          'Apache Spark started in 2009 as a research project at the University of California, Berkeley.',
          'Spark Core is the heart of Apache Spark and it is responsible for providing distributed task transmission, scheduling, and I/O functionality.',
          'Spark abstracts away the notion that you are writing code to run across cluster.',
        ],
        callout: 'In summary Spark is a multi language , in memory , distributed compute engine.',
      },
      {
        heading: 'Spark advantages over MapReduce',
        points: [
          'Spark keeps intermediate data in memory using RDD/DataFrame caching.',
          'Often 10x to 100x faster than MapReduce for many workloads.',
          'Shorter, cleaner code compared to MapReduce.',
          'Spark can cache datasets in memory and reuse them for iterative workloads.',
        ],
        table: {
          head: ['Feature', 'Description'],
          rows: [
            ['Unified engine', 'One platform for batch, streaming, ML, and graph'],
            ['Lazy evaluation', 'Optimizes the execution DAG before running'],
          ],
        },
      },
      {
        heading: 'What happens when you run Spark code',
        viz: 'spark-run',
        points: [
          'Every Spark application starts with a SparkSession . You can think of this as the main gate or entry point to your cluster.',
          'The driver is the boss. It reads our code, understands the operations, and breaks the work into small parts like planning a task list.',
          'Then this DAG is split into stages, and each stage contains multiple tasks.',
          'Each executor can run 4 tasks at the same time.So in total, we can run 8 tasks in parallel',
          'If Spark has more tasks than cores, it waits and runs them in the next round.',
        ],
        code: 'from pyspark.sql import SparkSession\nspark = SparkSession.builder.appName("MyApp").getOrCreate()',
      },
      {
        heading: 'Cluster resource managers',
        points: [
          'Spark does not manage hardware resources by itself.',
          'It always runs on top of a resource manager.',
          "Spark's built-in resource manager with master and worker nodes.",
          "Hadoop's resource manager that runs Spark in containers.",
          'Runs Spark driver and executors as containers in pods.',
          'Largely replaced by Kubernetes and rarely used today.',
        ],
      },
      {
        heading: 'Spark ecosystem and APIs',
        points: [
          'The fundamental, low-level API, an immutable, distributed collection of objects.',
          'underneath the code is executed in RDD always.',
          '1- load the data from source : hdfs / s3 / ADLS / GCS',
          '2- do transformation',
          '3- Write final results to target location (data lake / deltalake)',
        ],
        table: {
          head: ['Component', 'Purpose'],
          rows: [
            ['Spark Core', 'Basic functionality (RDD, scheduling, memory mgmt)'],
            ['Spark SQL', 'Work with structured data using SQL syntax'],
            ['Spark Streaming', 'Real-time data processing'],
            ['MLlib', 'Machine learning algorithms'],
            ['GraphX', 'Graph analytics (social networks etc.)'],
          ],
        },
      },
    ],
    flashcards: [
      { front: 'Where did Spark start?', back: 'Apache Spark started in 2009 as a research project at the University of California, Berkeley.' },
      { front: 'Spark in one line?', back: 'In summary Spark is a multi language , in memory , distributed compute engine.' },
      { front: 'What is the entry point of every Spark application?', back: 'Every Spark application starts with a SparkSession .' },
      { front: 'Role of the driver?', back: 'The driver is the boss. It reads our code, understands the operations, and breaks the work into small parts like planning a task list.' },
      { front: 'What is a task?', back: 'Think of tasks as the smallest piece of work like reading one part of a file or doing a simple transformation.' },
      { front: 'Does Spark manage hardware resources itself?', back: 'Spark does not manage hardware resources by itself.' },
      { front: 'What does Kubernetes do for Spark?', back: 'Runs Spark driver and executors as containers in pods.' },
      { front: 'Which API always executes underneath?', back: 'underneath the code is executed in RDD always.' },
    ],
    quiz: [
      {
        q: '2 executors with 4 cores each can run how many tasks in parallel?',
        options: ['2', '4', '8', '16'],
        answer: 2,
        evidence: 'in total, we can run 8 tasks in parallel',
      },
      {
        q: 'What happens when Spark has more tasks than cores?',
        options: ['The job fails', 'It waits and runs them in the next round', 'It adds cores automatically', 'Tasks are merged'],
        answer: 1,
        evidence: 'If Spark has more tasks than cores, it waits and runs them in the next round.',
      },
      {
        q: 'Which cluster manager is largely replaced by Kubernetes?',
        options: ['YARN', 'Standalone', 'Apache Mesos', 'Docker'],
        answer: 2,
        evidence: 'Apache Mesos',
      },
      {
        q: 'When does the result go back to the driver?',
        options: ['On .write()', 'if we use .show() or .collect()', 'On every transformation', 'Never'],
        answer: 1,
        evidence: 'Sends the final result back to the driver (if we use .show() or .collect() )',
      },
    ],
    reels: [
      {
        hook: 'Your code, on a cluster',
        lines: ['Every Spark application starts with a SparkSession .', 'The driver is the boss.', 'Then this DAG is split into stages, and each stage contains multiple tasks.', 'Executors Do the Actual Work'],
      },
      {
        hook: 'Why Spark beat MapReduce',
        lines: ['Spark keeps intermediate data in memory using RDD/DataFrame caching.', 'Often 10x to 100x faster than MapReduce for many workloads.', 'Shorter, cleaner code compared to MapReduce.'],
      },
    ],
  },
  {
    num: 5,
    slug: 'docker',
    title: 'What is Docker?',
    file: '05_What_is_Docker.pdf',
    summary: 'Docker is a tool that lets you package your application and all its dependencies into a container so it runs the same everywhere.',
    minutes: 5,
    sections: [
      {
        heading: 'Why Docker for Spark',
        points: [
          'To run Spark, you also need: Java Spark binaries Python correct versions of libraries environment variables proper configuration',
          'Setting all this up manually is different on Windows, Mac, and Linux, and often leads to "it works on my machine" problems.',
          'Docker solves this by allowing us to bundle Spark, Java, Python, and all required dependencies into a single package called a container.',
          'not to learn Docker, but to make Spark setup simple, repeatable, and OS independent.',
        ],
      },
      {
        heading: 'Image, container, Dockerfile, Docker Hub',
        viz: 'docker',
        points: [
          'Think of an image as a recipe or blueprint.',
          'A container is the running version of an image.',
          'A Dockerfile is a step-by-step instruction file',
          'Docker Hub is like GitHub for Docker images.',
        ],
        callout: 'Dockerfile builds an image, image runs as a container, Docker Hub stores images.',
      },
    ],
    flashcards: [
      { front: 'What is Docker?', back: 'Docker is a tool that lets you package your application and all its dependencies into a container so it runs the same everywhere.' },
      { front: 'Image vs container (OOP analogy)?', back: 'Image = class Container = object (instance)' },
      { front: 'What is a Docker image?', back: 'Think of an image as a recipe or blueprint.' },
      { front: 'What is a container?', back: 'A container is the running version of an image.' },
      { front: 'What is Docker Hub?', back: 'Docker Hub is like GitHub for Docker images.' },
      { front: 'Docker in one line?', back: 'Docker = Package your app once, run it anywhere.' },
    ],
    quiz: [
      {
        q: 'Which reads instructions and produces an image?',
        options: ['Docker Hub', 'Container', 'Dockerfile', 'Volume'],
        answer: 2,
        evidence: 'Docker reads this file and creates an image.',
      },
      {
        q: 'In the OOP analogy, a container is…',
        options: ['a class', 'object (instance)', 'an interface', 'a package'],
        answer: 1,
        evidence: 'Container = object (instance)',
      },
    ],
    reels: [
      {
        hook: '"It works on my machine"',
        lines: ['everyone installs software differently', 'packaging software + dependencies together', 'making setup consistent across machines', 'Docker = Package your app once, run it anywhere.'],
      },
    ],
  },
]
