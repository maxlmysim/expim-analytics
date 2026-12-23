import test from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { randomUUID } from 'node:crypto'
import { openStore } from '../store.mjs'

async function demo(t) {
  const schema = 'test_' + randomUUID().replaceAll('-', '')
  const store = await openStore({ schema })
  t.after(async () => {
    await store.close()
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
    await client.connect()
    try {
      await client.query('DROP SCHEMA ' + schema + ' CASCADE')
    } finally {
      await client.end()
    }
  })
  return store
}

// Денежные значения в копейках. Все эталоны рассчитаны вручную.
test('Две партии и три статьи расходов одной продажи не умножают суммы отчёта', async t => {
  const store = await demo(t)
  const r = await store.report()
  assert.deepEqual(r.total, {
    qty: 5, revenue: 690000, cost: 400000, expenses: 129000,
    fees: { commission: 69000, logistics: 27000, ads: 33000 }, profit: 161000, margin: 23.33
  })
  const sale = r.sales.find(s => s.date === '2026-12-05')
  assert.deepEqual(sale.allocations.map(a => [a.date, a.qty, a.price]), [
    ['2026-12-01', 1, 80000], ['2026-12-03', 1, 100000]
  ])
  assert.deepEqual([sale.cost, sale.expenses, sale.profit], [180000, 55000, 65000])
  assert.deepEqual(r.byProduct.map(p => [p.key, p.profit]), [['A', 85000], ['B', 76000]])
  assert.deepEqual(r.byMarket.map(m => [m.key, m.expenses, m.profit]), [
    ['Ozon', 99000, 141000], ['WB', 30000, 20000]
  ])
  assert.deepEqual(r.stock.map(s => [s.product, s.qty, s.value]), [
    ['A', 1, 100000], ['B', 3, 180000]
  ])
  assert.equal(r.stockValue, 280000)
  assert.deepEqual(r.products.find(p => p.id === 'B').markets, ['Ozon','WB'])
  assert.equal(r.feeTypes.length, 3)
})

test('Один день включает оба края, учитывает старые списания и исключает будущие', async t => {
  const store = await demo(t)
  const r = await store.report({ from: '2026-12-06', to: '2026-12-06' })
  assert.equal(r.receipts.length, 0)
  assert.deepEqual(r.sales.map(s => s.market), ['WB'])
  assert.deepEqual(r.total, {
    qty: 1, revenue: 150000, cost: 100000, expenses: 30000,
    fees: { commission: 15000, logistics: 5000, ads: 10000 }, profit: 20000, margin: 13.33
  })
  assert.deepEqual([r.stockQty, r.stockValue], [6, 400000])
  const empty = await store.report({ from: '2026-12-02', to: '2026-12-02' })
  assert.equal(empty.total.margin, null)
  assert.equal(empty.stockValue, 80000)
  // Убыток 800,01 ₽ при выручке 200 ₽. Ровно −400,005 % округляется от нуля.
  await store.add({
    type: 'sale', date: '2026-12-08', product: 'A', market: 'WB', qty: 1, price: 20000, commission: 1
  })
  const loss = await store.report({ from: '2026-12-08', to: '2026-12-08' })
  assert.equal(loss.total.margin, -400.01)
  assert.equal(loss.sales[0].margin, loss.total.margin)
})

test('Вставка задним числом меняет FIFO, дефицит на следующей продаже откатывает всю запись', async t => {
  const store = await demo(t)
  const receipt = { type: 'receipt', date: '2026-12-02', product: 'A', qty: 1, price: 50000, requestId: randomUUID() }
  await Promise.all([store.add(receipt), store.add(receipt)])
  await assert.rejects(store.add({ ...receipt, qty: 2 }), /другими данными/)
  const before = await store.report()
  assert.equal(before.sales.find(s => s.date === '2026-12-05').cost, 130000)
  assert.deepEqual([before.total.cost, before.total.profit, before.stockValue], [350000, 211000, 380000])
  const sale = { type: 'sale', date: '2026-12-04', market: 'WB', product: 'A', qty: 3, price: 150000 }
  await assert.rejects(store.add({ ...sale, unknownFee: 200 }), /Неизвестное поле/)
  await assert.rejects(store.add({ ...sale, commission: 1500 }), /06\.12\.2026/)
  assert.deepEqual(await store.report(), before)
  await store.add({ ...sale, date: '2026-12-08', qty: 2, price: 99099 })
  const after = await store.report()
  assert.deepEqual([after.total.profit, after.stockValue, after.total.expenses], [209198, 180000, 129000])
})
