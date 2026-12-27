function sum(rows, field) {
  return rows.reduce((acc, row) => acc + row[field], 0)
}

// Сотые доли процента. Округление половины от нуля без промежуточной дроби.
function margin({ profit, revenue }) {
  if (!revenue) return null
  const denominator = BigInt(revenue)
  const rounded = (BigInt(Math.abs(profit)) * 10000n + denominator / 2n) / denominator
  return Math.sign(profit) * Number(rounded) / 100
}

function summary(rows, feeTypes) {
  const totals = {}
  for (const field of ['qty', 'revenue', 'cost', 'expenses', 'profit']) totals[field] = sum(rows, field)
  totals.fees = Object.fromEntries(feeTypes.map(({ id }) =>
    [id, rows.reduce((acc, sale) => acc + (sale.fees[id] ?? 0), 0)]))
  if (Object.values(totals.fees).reduce((a,b) => a + b, 0) !== totals.expenses) {
    throw new Error('Сумма статей не совпадает с расходами.')
  }
  return { ...totals, margin: margin(totals) }
}

export function buildReport({ period, sales, receipts, lots, products, markets, feeTypes }) {
  function group(field) {
    const groups = Object.groupBy(sales, r => r[field])
    return Object.keys(groups).sort().map(key => ({ key, ...summary(groups[key], feeTypes) }))
  }

  const byProduct = Object.groupBy(lots, row => row.product)
  const stock = products.map(({ id: product }) => {
    const batches = byProduct[product] || []
    const value = batches.reduce((acc, b) => acc + b.qty * b.price, 0)
    return { product, lots: batches, qty: sum(batches, 'qty'), value }
  })

  return {
    period, products, markets, feeTypes, receipts,
    sales: sales.map(s => ({ ...s, margin: margin(s) })),
    total: summary(sales, feeTypes),
    byMarket: group('market'), byProduct: group('product'), byDay: group('date'),
    stock, stockQty: sum(stock, 'qty'), stockValue: sum(stock, 'value')
  }
}
