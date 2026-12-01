/**
 * Sample datasets for the hands-on lab. Rows are generated from a fixed seed so results are
 * reproducible. Each dataset has a *virtual* size that stands in for the files used in the
 * course demos (orders_1gb.csv, products_12mb.csv ...): the digital twin plans partitions,
 * shuffles and memory from the virtual size, while results are computed on the sample rows.
 */
export type Value = number | string | boolean | null
export type Row = Record<string, Value>
export type FieldType = 'int' | 'double' | 'string' | 'boolean' | 'date'
export interface Field {
  name: string
  type: FieldType
}
export interface Dataset {
  name: string
  path: string
  title: string
  description: string
  format: 'csv' | 'json' | 'parquet'
  schema: Field[]
  rows: Row[]
  /** size the twin pretends the full file has */
  virtualMB: number
  /** number of files at the path (many small files change partitioning) */
  files: number
  /** where the sample comes from */
  source: string
}

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = <T,>(r: () => number, arr: readonly T[]) => arr[Math.floor(r() * arr.length)]
const weighted = <T,>(r: () => number, arr: readonly [T, number][]) => {
  const total = arr.reduce((a, [, w]) => a + w, 0)
  let x = r() * total
  for (const [v, w] of arr) {
    x -= w
    if (x <= 0) return v
  }
  return arr[arr.length - 1][0]
}
const date = (r: () => number, from: string, days: number) => {
  const d = new Date(from + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + Math.floor(r() * days))
  return d.toISOString().slice(0, 10)
}

const STATES = ['Goa', 'Punjab', 'Assam', 'Delhi', 'Haryana', 'Kerala', 'Gujarat', 'Bihar', 'Karnataka', 'Maharashtra'] as const
const STATUS: [string, number][] = [['DELIVERED', 55], ['SHIPPED', 15], ['PLACED', 20], ['CANCELLED', 10]]

function orders(): Row[] {
  const r = rng(42)
  return Array.from({ length: 600 }, (_, i) => ({
    order_id: i + 1,
    customer_id: 1 + Math.floor(r() * 150),
    product_id: 1 + Math.floor(r() * 200),
    unit_price: Math.round((20 + r() * 980) * 100) / 100,
    order_date: date(r, '2025-01-01', 90),
    order_status: weighted(r, STATUS),
    state: weighted(r, STATES.map((s, k) => [s, 14 - k] as [string, number])),
    quantity: 1 + Math.floor(r() * 5),
  }))
}

const CATEGORIES = ['Electronics', 'Fashion', 'Grocery', 'Home', 'Sports'] as const
function products(): Row[] {
  const r = rng(7)
  return Array.from({ length: 200 }, (_, i) => {
    const category = pick(r, CATEGORIES)
    return { product_id: i + 1, product_name: `${category.slice(0, 4).toUpperCase()}-${String(i + 1).padStart(3, '0')}`, category, cost_price: Math.round((10 + r() * 600) * 100) / 100 }
  })
}

function customers(): Row[] {
  const r = rng(11)
  const first = ['Asha', 'Ravi', 'Neha', 'Arjun', 'Priya', 'Kabir', 'Meera', 'Vikram', 'Isha', 'Rohan']
  return Array.from({ length: 150 }, (_, i) => ({ customer_id: i + 1, name: `${pick(r, first)} ${String.fromCharCode(65 + (i % 26))}.`, state: pick(r, STATES), signup_date: date(r, '2024-01-01', 365) }))
}

/** employee_df and dept_df exactly as defined in "09 DataFrame API Transformations". */
const EMPLOYEE: Row[] = [
  [1, 'Ankit', 100, 10000, 4, 39],
  [2, 'Mohit', 100, 15000, 5, 48],
  [3, 'Vikas', 100, 10000, 4, 37],
  [4, 'Rohit', 100, 5000, 2, 16],
  [5, 'Mudit', 200, 12000, 6, 55],
  [6, 'Agam', 200, 12000, 2, 14],
  [7, 'Sanjay', 200, 9000, 2, 13],
  [8, 'Ashish', 200, 5000, 2, 12],
  [9, 'Mukesh', 300, 6000, 6, 51],
  [10, 'Rakesh', 500, 7000, 6, 50],
].map(([emp_id, emp_name, dept_id, salary, manager_id, emp_age]) => ({ emp_id, emp_name, dept_id, salary, manager_id, emp_age }) as Row)
const DEPT: Row[] = [
  [100, 'Analytics'],
  [200, 'IT'],
  [300, 'HR'],
  [400, 'Text Analytics'],
].map(([dept_id, dept_name]) => ({ dept_id, dept_name }) as Row)

const ZONES = ['Midtown', 'JFK Airport', 'Upper East Side', 'Financial District', 'Times Sq', 'LaGuardia', 'Harlem', 'SoHo', 'Chelsea', 'Williamsburg'] as const
function trips(): Row[] {
  const r = rng(99)
  return Array.from({ length: 800 }, (_, i) => {
    const pickup = weighted(r, ZONES.map((z, k) => [z, 12 - k] as [string, number]))
    const distance = Math.round((0.5 + r() * (pickup.includes('Airport') || pickup === 'LaGuardia' ? 18 : 6)) * 10) / 10
    const fare = Math.round((3 + distance * 2.6 + r() * 4) * 100) / 100
    return {
      trip_id: i + 1,
      pickup_date: date(r, '2025-03-01', 7),
      pickup_hour: weighted(r, Array.from({ length: 24 }, (_, h) => [h, h >= 7 && h <= 9 ? 9 : h >= 17 && h <= 20 ? 11 : h < 5 ? 2 : 5] as [number, number])),
      pickup_zone: pickup,
      dropoff_zone: pick(r, ZONES),
      passenger_count: weighted(r, [[1, 70], [2, 18], [3, 6], [4, 4], [0, 2]]),
      trip_distance: distance,
      fare_amount: fare,
      tip_amount: r() < 0.3 ? 0 : Math.round(fare * (0.1 + r() * 0.2) * 100) / 100,
      payment_type: weighted(r, [['card', 72], ['cash', 26], ['dispute', 2]]),
    }
  })
}

function transactions(): Row[] {
  const r = rng(5)
  const merchants = ['grocery', 'fuel', 'electronics', 'travel', 'restaurant', 'online']
  const rows: Row[] = []
  for (let i = 0; i < 500; i++) {
    const card = 1000 + Math.floor(r() * 120)
    rows.push({ txn_id: i + 1, card_id: card, amount: Math.round((5 + r() * (r() < 0.05 ? 4000 : 300)) * 100) / 100, merchant: pick(r, merchants), country: r() < 0.93 ? 'IN' : pick(r, ['US', 'SG', 'AE', 'GB']), txn_date: '2025-02-14', txn_hour: Math.floor(r() * 24) })
  }
  // a few cards that burst within one hour (the "velocity" pattern)
  ;[1007, 1042, 1093].forEach((card, k) => {
    for (let j = 0; j < 7; j++) rows.push({ txn_id: rows.length + 1, card_id: card, amount: Math.round((150 + r() * 900) * 100) / 100, merchant: 'online', country: k === 1 ? 'SG' : 'IN', txn_date: '2025-02-14', txn_hour: 3 })
  })
  return rows
}

function clickstream(): Row[] {
  const r = rng(21)
  const pages = ['home', 'search', 'product', 'cart', 'checkout'] as const
  const rows: Row[] = []
  for (let i = 0; i < 700; i++) {
    const user = 1 + Math.floor(r() * 80)
    const page = weighted(r, [['home', 30], ['search', 25], ['product', 30], ['cart', 10], ['checkout', 5]] as [string, number][])
    const ev = { event_id: i + 1, user_id: user, page, action: page === 'checkout' ? 'purchase' : pick(r, ['view', 'click', 'scroll'] as const), event_date: date(r, '2025-04-01', 3), event_hour: Math.floor(r() * 24) }
    rows.push(ev)
    if (r() < 0.06) rows.push({ ...ev }) // duplicate events from client retries
  }
  void pages
  return rows
}

const DATASETS: Dataset[] = [
  { name: 'orders', path: '/data/orders_1gb.csv', title: 'Orders', description: 'E-commerce orders with the schema used throughout the course demos.', format: 'csv', schema: [['order_id', 'int'], ['customer_id', 'int'], ['product_id', 'int'], ['unit_price', 'double'], ['order_date', 'date'], ['order_status', 'string'], ['state', 'string'], ['quantity', 'int']].map(([name, type]) => ({ name, type }) as Field), rows: orders(), virtualMB: 1024, files: 1, source: 'Generated sample with the orders schema from the course notes' },
  { name: 'products', path: '/data/products_12mb.csv', title: 'Products', description: 'Product catalogue joined to orders on product_id.', format: 'csv', schema: [['product_id', 'int'], ['product_name', 'string'], ['category', 'string'], ['cost_price', 'double']].map(([name, type]) => ({ name, type }) as Field), rows: products(), virtualMB: 12, files: 1, source: 'Generated sample; size matches products_12mb.csv in the notes' },
  { name: 'customers', path: '/data/customers.csv', title: 'Customers', description: 'Customer master data.', format: 'csv', schema: [['customer_id', 'int'], ['name', 'string'], ['state', 'string'], ['signup_date', 'date']].map(([name, type]) => ({ name, type }) as Field), rows: customers(), virtualMB: 40, files: 1, source: 'Generated sample' },
  { name: 'employee', path: '/data/employee.csv', title: 'Employees', description: 'employee_df from the DataFrame lesson, row for row.', format: 'csv', schema: [['emp_id', 'int'], ['emp_name', 'string'], ['dept_id', 'int'], ['salary', 'int'], ['manager_id', 'int'], ['emp_age', 'int']].map(([name, type]) => ({ name, type }) as Field), rows: EMPLOYEE, virtualMB: 1, files: 1, source: 'Exactly employee_data from lesson 9' },
  { name: 'dept', path: '/data/dept.csv', title: 'Departments', description: 'dept_df from the DataFrame lesson, row for row.', format: 'csv', schema: [['dept_id', 'int'], ['dept_name', 'string']].map(([name, type]) => ({ name, type }) as Field), rows: DEPT, virtualMB: 1, files: 1, source: 'Exactly dept_data from lesson 9' },
  { name: 'trips', path: '/data/nyc_taxi_trips', title: 'NYC taxi trips', description: 'Taxi trips with columns modelled on the public NYC TLC trip-record schema (zones simplified). Stored as many small daily files.', format: 'parquet', schema: [['trip_id', 'int'], ['pickup_date', 'date'], ['pickup_hour', 'int'], ['pickup_zone', 'string'], ['dropoff_zone', 'string'], ['passenger_count', 'int'], ['trip_distance', 'double'], ['fare_amount', 'double'], ['tip_amount', 'double'], ['payment_type', 'string']].map(([name, type]) => ({ name, type }) as Field), rows: trips(), virtualMB: 2400, files: 600, source: 'Synthetic rows in the shape of the public NYC TLC yellow-taxi data' },
  { name: 'transactions', path: '/data/card_transactions', title: 'Card transactions', description: 'One day of card payments. A few cards burst many payments inside one hour.', format: 'parquet', schema: [['txn_id', 'int'], ['card_id', 'int'], ['amount', 'double'], ['merchant', 'string'], ['country', 'string'], ['txn_date', 'date'], ['txn_hour', 'int']].map(([name, type]) => ({ name, type }) as Field), rows: transactions(), virtualMB: 800, files: 24, source: 'Synthetic; illustrates the payment-fraud velocity example in lesson 1' },
  { name: 'clickstream', path: '/data/clickstream', title: 'Clickstream events', description: 'Website clickstream logs (semi-structured JSON). Client retries create duplicate events.', format: 'json', schema: [['event_id', 'int'], ['user_id', 'int'], ['page', 'string'], ['action', 'string'], ['event_date', 'date'], ['event_hour', 'int']].map(([name, type]) => ({ name, type }) as Field), rows: clickstream(), virtualMB: 3000, files: 3000, source: 'Synthetic; illustrates the clickstream JSON example in lesson 1' },
]

export function datasets() {
  return DATASETS
}

/** Resolve a path or table name used in a script ("orders", "/data/orders_1gb.csv", "orders.csv"). */
export function findDataset(ref: string): Dataset | undefined {
  const r = ref.trim().toLowerCase().replace(/\/+$/, '')
  // orders_40mb.csv, orders_300mb.csv, orders_1gb.csv ... from the course demos: same rows, different size
  const sized = r.match(/orders(?:_header)?_(\d+)(mb|gb)(?:\.csv)?$/)
  if (sized) {
    const mb = Number(sized[1]) * (sized[2] === 'gb' ? 1024 : 1)
    const base = DATASETS[0]
    return { ...base, path: `/data/orders_${sized[1]}${sized[2]}.csv`, virtualMB: mb }
  }
  if (/products(_\d+mb)?(\.csv)?$/.test(r)) return DATASETS[1]
  return DATASETS.find((d) => {
    const base = d.path.toLowerCase().split('/').pop()!
    return d.name === r || d.path.toLowerCase() === r || base === r || base.replace(/\.(csv|json|parquet)$/, '') === r || `${d.name}.csv` === r || r.endsWith('/' + d.name) || r.endsWith('/' + base)
  })
}
