/** Ready-to-run scripts adapted from the demos in the course notes. */
export interface Example {
  id: string
  title: string
  lesson: number
  code: string
}
export const EXAMPLES: Example[] = [
  {
    id: 'first-etl',
    title: 'First ETL: delivered sales by state',
    lesson: 8,
    code: `from pyspark.sql.functions import *

# read data from a file and create a dataframe
df = spark.read.csv("/data/orders_300mb.csv", header=True, inferSchema=True)

# total sales of delivered orders by state
df_filtered = df.filter("order_status == 'DELIVERED'")
df2 = df_filtered.withColumn("sales", col("unit_price") * col("quantity")).groupBy("state").sum("sales")
df2.show()
`,
  },
  {
    id: 'jobs-stages',
    title: 'Jobs and stages: two groupBys',
    lesson: 8,
    code: `from pyspark.sql.functions import *

orders_schema = 'order_id int, customer_id int, product_id int, amount double, order_date string, order_status string, state string'
df = spark.read.csv("/data/orders_500mb.csv", schema=orders_schema, header=True, inferSchema=False)

df2 = df.groupBy("state", "customer_id").agg(sum("amount").alias("total_sales"))
df3 = df2.groupBy("state").avg("total_sales")

# one action = one job; stages = 1 + number of wide transformations
df3.write.mode("overwrite").format("noop").save()
`,
  },
  {
    id: 'partitions',
    title: 'Initial number of partitions',
    lesson: 13,
    code: `# Number of partitions = max(number of cores, filesize / 128 MB)
print(spark.sparkContext.defaultParallelism)

for_40mb = spark.read.csv("/data/orders_40mb.csv", header=True)
for_1gb = spark.read.csv("/data/orders_1gb.csv", header=True)
print(for_40mb.rdd.getNumPartitions())
print(for_1gb.rdd.getNumPartitions())

# many small files: each one adds openCostInBytes (~4 MB)
trips = spark.read.parquet("/data/nyc_taxi_trips")
print(trips.rdd.getNumPartitions())
`,
  },
  {
    id: 'joins',
    title: 'Join strategies: sort merge vs broadcast',
    lesson: 15,
    code: `from pyspark.sql.functions import *

df_orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
df_products = spark.read.csv("/data/products_12mb.csv", header=True, inferSchema=True)

# shuffle sort merge
df_orders.join(df_products, "product_id", "inner").write.mode("overwrite").format("noop").save()

# broadcast
df_orders.join(broadcast(df_products), "product_id", "inner").write.mode("overwrite").format("noop").save()
`,
  },
  {
    id: 'skew',
    title: 'Skew, then AQE',
    lesson: 18,
    code: `from pyspark.sql.functions import *

spark.conf.set("spark.sql.autoBroadcastJoinThreshold", -1)
spark.conf.set("spark.sql.adaptive.enabled", False)   # try True

df_orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
df_products = spark.read.csv("/data/products_12mb.csv", header=True, inferSchema=True)

df_skewed = df_orders.withColumn("product_id", when(col("product_id") <= 90, 1).otherwise(col("product_id")))
df_skewed.groupBy("product_id").agg(count("*")).orderBy(col("count(1)").desc()).show(3)

df_skewed.join(df_products, "product_id", "inner").write.mode("overwrite").format("noop").save()
`,
  },
  {
    id: 'cache',
    title: 'cache() and reuse',
    lesson: 14,
    code: `from pyspark.sql.functions import *

orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
by_customer = orders.groupBy("customer_id").agg(sum(col("unit_price") * col("quantity")).alias("spend"))

by_customer.cache()          # lazy: nothing happens yet
by_customer.count()          # first action computes and caches
by_customer.filter(col("spend") > 5000).show(5)   # reads from the cache
`,
  },
  {
    id: 'window',
    title: 'Window functions on employee_df',
    lesson: 9,
    code: `from pyspark.sql.functions import *
from pyspark.sql.window import Window

employee_df = spark.table("employee")

w = Window.partitionBy("dept_id").orderBy(col("salary").desc())
employee_df.withColumn("row_number", row_number().over(w)) \
    .withColumn("rank", rank().over(w)) \
    .withColumn("dense_rank", dense_rank().over(w)) \
    .select("emp_name", "dept_id", "salary", "row_number", "rank", "dense_rank") \
    .show()

# running total
w2 = Window.partitionBy("dept_id").orderBy("salary").rowsBetween(Window.unboundedPreceding, Window.currentRow)
employee_df.withColumn("running_salary", sum("salary").over(w2)).select("emp_name", "dept_id", "salary", "running_salary").show()
`,
  },
  {
    id: 'writer',
    title: 'Writer API and partition pruning',
    lesson: 12,
    code: `from pyspark.sql.functions import *

orders = spark.read.csv("/data/orders_500mb.csv", header=True, inferSchema=True)

orders.write.format("csv").mode("overwrite").partitionBy("order_status", "state").option("header", "true").save("/data/writer_demo1/")

# over-partitioning: order_id has very high distinct values
orders.write.mode("overwrite").partitionBy("order_id").parquet("/data/bad_layout/")
`,
  },
  {
    id: 'driver-oom',
    title: 'Driver out of memory',
    lesson: 25,
    code: `spark = SparkSession.builder.config("spark.driver.memory", "500mb").getOrCreate()

df_orders = spark.read.csv("/data/orders_1gb.csv", header=True, inferSchema=True)
df_orders.collect()
`,
  },
]
