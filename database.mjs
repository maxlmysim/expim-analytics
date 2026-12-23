import pg from 'pg'
import { readFileSync } from 'node:fs'

export const sql = file => readFileSync(new URL(file + '.sql', import.meta.url), 'utf8')

// Преобразования действуют только в этом пуле. DATE остаётся календарной датой.
const types = {
  getTypeParser(oid, format) {
    if (format !== 'binary' && oid === pg.types.builtins.DATE) return value => value
    if (format !== 'binary' && oid === pg.types.builtins.INT8) return value => {
      const n = Number(value)
      if (!Number.isSafeInteger(n)) throw new RangeError('Число вне точного диапазона')
      return n
    }
    return pg.types.getTypeParser(oid, format)
  }
}

export function createDatabase(schema) {
  if (!/^[a-z][a-z0-9_]{0,50}$/.test(schema)) throw new Error('Недопустимое имя схемы')
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('Укажите DATABASE_URL или используйте Docker Compose.')
  const pool = new pg.Pool({ connectionString, types, options: '-c search_path=' + schema, connectionTimeoutMillis: 5000 })
  pool.on('error', error => console.error('Ошибка соединения с PostgreSQL', error.message))

  // Один клиент на транзакцию. Записи взаимно исключаются, отчёты могут читаться параллельно.
  async function transaction(readOnly, work) {
    const db = await pool.connect()
    try {
      await db.query('BEGIN ISOLATION LEVEL READ COMMITTED' + (readOnly ? ' READ ONLY' : ''))
      const lock = readOnly ? 'pg_advisory_xact_lock_shared' : 'pg_advisory_xact_lock'
      await db.query(`SELECT ${lock}(hashtext($1))`, ['expim:' + schema])
      const result = await work(db)
      await db.query('COMMIT')
      return result
    } catch (error) {
      await db.query('ROLLBACK')
      throw error
    } finally {
      db.release()
    }
  }

  return {
    read: work => transaction(true, work),
    write: work => transaction(false, work),
    close: () => pool.end()
  }
}

export async function initialize(db, schema) {
  await db.query('CREATE SCHEMA IF NOT EXISTS ' + schema)
  const { rows: [previous] } = await db.query(`
    SELECT to_regclass('products') IS NOT NULL AS installed,
           to_regclass('markets') IS NOT NULL AS catalogs`)
  await db.query(sql('schema'))
  if (previous.installed && !previous.catalogs) {
    await db.query(sql('catalog'))
    await db.query(sql('migrations/002_catalogs'))
  }
  return !previous.installed
}

export async function loadDemo(db) {
  await db.query(`TRUNCATE products, listings, receipts, sales, expenses, allocations,
    operation_keys, markets, expense_types RESTART IDENTITY`)
  await db.query(sql('catalog'))
  await db.query(sql('seed'))
  return (await db.query('SELECT id FROM products')).rows
}
