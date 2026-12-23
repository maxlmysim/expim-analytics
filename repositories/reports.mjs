import { sql } from '../database.mjs'

const salesSql = sql('report')
const stockSql = sql('stock')

export async function bounds(db) {
  const { rows: [limits] } = await db.query(`SELECT MIN(date) AS first, MAX(date) AS last
    FROM (SELECT date FROM receipts UNION ALL SELECT date FROM sales) AS dates`)
  return limits
}

export async function readReport(db, period) {
  const { from, to } = period
  const { rows } = await db.query(salesSql, [from, to])
  const sales = rows.map(({ valid, ...sale }) => {
    if (!valid) throw new Error(`Нарушена целостность FIFO для продажи №${sale.id}`)
    return sale
  })
  const { rows: receipts } = await db.query(
    'SELECT * FROM receipts WHERE date BETWEEN $1 AND $2 ORDER BY date,id', [from, to])
  const { rows: lots } = await db.query(stockSql, [to])
  if (lots.some(row => row.qty < 0)) throw new Error('Обнаружен отрицательный остаток партии.')
  return { sales, receipts, lots }
}
