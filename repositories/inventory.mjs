// Все методы используют клиент переданной транзакции.
export async function registerRequest(db, id, operation) {
  const values = [id, JSON.stringify(operation)]
  const { rowCount } = await db.query(
    'INSERT INTO operation_keys(id,payload) VALUES ($1,$2) ON CONFLICT DO NOTHING', values)
  if (rowCount) return 'new'
  const { rows: [key] } = await db.query(
    'SELECT payload = $2::jsonb AS same FROM operation_keys WHERE id=$1', values)
  return key.same ? 'repeat' : 'conflict'
}

export async function insertReceipt(db, { date, product, qty, price }) {
  const result = await db.query(`INSERT INTO receipts(date,product,qty,price)
    SELECT $1,id,$3,$4 FROM products WHERE id=$2`, [date, product, qty, price])
  return result.rowCount
}

export async function insertSale(db, { date, product, market, qty, price, fees }) {
  const { rows: [sale] } = await db.query(`INSERT INTO sales(date,listing,qty,price)
    SELECT $1,id,$4,$5 FROM listings WHERE product=$2 AND market=$3 RETURNING id`,
    [date, product, market, qty, price])
  if (!sale) return false
  await db.query(`INSERT INTO expenses(sale,kind,amount)
    SELECT $1,key,value::int FROM jsonb_each_text($2::jsonb)`, [sale.id, JSON.stringify(fees)])
  return true
}

export async function aboveDemoLimit(db) {
  const { rows: [limit] } = await db.query(`SELECT
      COALESCE((SELECT SUM(qty::bigint*price) FROM receipts),0) +
      COALESCE((SELECT SUM(qty::bigint*price) FROM sales),0) +
      COALESCE((SELECT SUM(amount) FROM expenses),0) > 1e15 AS exceeded`)
  return limit.exceeded
}

export async function loadMovements(db, product) {
  const { rows: batches } = await db.query(
    'SELECT * FROM receipts WHERE product=$1 ORDER BY date,id', [product])
  const { rows: sales } = await db.query(`
    SELECT s.id, s.date, s.qty, p.name FROM sales s
    JOIN listings l ON l.id=s.listing JOIN products p ON p.id=l.product
    WHERE l.product=$1 ORDER BY s.date,s.id`, [product])
  return { batches, sales }
}

export async function replaceAllocations(db, product, lines) {
  await db.query('DELETE FROM allocations WHERE batch IN (SELECT id FROM receipts WHERE product=$1)', [product])
  await db.query(`INSERT INTO allocations(sale,batch,qty)
    SELECT * FROM json_to_recordset($1) AS line(sale int, batch int, qty int)`, [JSON.stringify(lines)])
}
