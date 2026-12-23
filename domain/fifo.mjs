import { InputError } from './operations.mjs'

// Обе последовательности уже упорядочены по дате и ID. В пределах дня
// все поступления доступны до продаж. Очередь общая для площадок товара.
export function allocateFifo(receipts, sales) {
  const batches = receipts.map(row => ({ ...row }))
  const lines = []
  let head = 0
  for (const sale of sales) {
    let need = sale.qty
    while (need > 0) {
      const batch = batches[head]
      if (!batch || batch.date > sale.date) {
        const date = sale.date.split('-').reverse().join('.')
        throw new InputError(`Недостаточно товара для продажи №${sale.id} от ${date}. «${sale.name}» — не хватает ${need} шт.`)
      }
      const qty = Math.min(batch.qty, need)
      lines.push({ sale: sale.id, batch: batch.id, qty })
      need -= qty
      batch.qty -= qty
      if (!batch.qty) head++
    }
  }
  return lines
}
