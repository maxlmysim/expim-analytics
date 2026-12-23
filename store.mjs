import { createDatabase, initialize, loadDemo } from './database.mjs'
import { getCatalog, getFeeTypes } from './repositories/catalog.mjs'
import * as inventory from './repositories/inventory.mjs'
import * as reports from './repositories/reports.mjs'
import { parseOperation, dateOf, InputError } from './domain/operations.mjs'
import { allocateFifo } from './domain/fifo.mjs'
import { buildReport } from './domain/report.mjs'

async function recalculate(db, product) {
  const { batches, sales } = await inventory.loadMovements(db, product)
  const lines = allocateFifo(batches, sales)
  await inventory.replaceAllocations(db, product, lines)
}

async function resetDemo(db) {
  const products = await loadDemo(db)
  for (const { id } of products) await recalculate(db, id)
}

// Граница транзакции проходит вокруг всего сценария, включая проверку и FIFO.
export async function openStore({ schema = 'expim' } = {}) {
  const database = createDatabase(schema)
  try {
    await database.write(async db => {
      const firstRun = await initialize(db, schema)
      if (firstRun) await resetDemo(db)
    })
  } catch (error) {
    await database.close()
    throw error
  }

  function add(input) {
    return database.write(async db => {
      const row = parseOperation(input, await getFeeTypes(db))
      if (input.requestId) {
        const status = await inventory.registerRequest(db, input.requestId, row)
        if (status === 'repeat') return { saved: true, repeated: true }
        if (status === 'conflict') throw new InputError('Запрос уже сохранён с другими данными.')
      }
      if (row.type === 'receipt') {
        if (!await inventory.insertReceipt(db, row)) throw new InputError('Выберите товар.')
      } else if (!await inventory.insertSale(db, row)) {
        throw new InputError('Выберите доступную площадку для этого товара.')
      }
      if (await inventory.aboveDemoLimit(db)) throw new InputError('Достигнут лимит оборота демонстрационной базы.')
      await recalculate(db, row.product)
      return { saved: true, repeated: false }
    })
  }

  function report({ from, to } = {}) {
    return database.read(async db => {
      const { first, last } = await reports.bounds(db)
      const period = { from: dateOf(from ?? first), to: dateOf(to ?? last) }
      if (period.from > period.to) throw new InputError('Начало периода не может быть позже окончания.')
      const catalog = await getCatalog(db)
      const data = await reports.readReport(db, period)
      return buildReport({ period, ...catalog, ...data })
    })
  }

  return { add, report, reset: () => database.write(resetDemo), close: database.close }
}
