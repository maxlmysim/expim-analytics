export class InputError extends Error {}

export function dateOf(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new InputError('Укажите существующую дату с четырёхзначным годом.')
  }
  return value
}

function integer(value, min, max, message) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new InputError(message)
  return value
}

export function parseOperation(input, feeTypes) {
  if (!input || !['receipt', 'sale'].includes(input.type)) throw new InputError('Выберите вид операции.')
  const { type, product, market, requestId } = input
  const allowed = ['requestId', 'type', 'product', 'date', 'qty', 'price']
  if (type === 'sale') allowed.push('market', ...feeTypes.map(f => f.id))
  const extra = Object.keys(input).find(key => !allowed.includes(key))
  if (extra !== undefined) throw new InputError('Неизвестное поле операции. Обновите страницу.')
  if (requestId !== undefined && (typeof requestId !== 'string' ||
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(requestId))) {
    throw new InputError('Некорректный идентификатор запроса.')
  }
  if (typeof product !== 'string' || !product) throw new InputError('Выберите товар.')
  const date = dateOf(input.date)
  const qty = integer(input.qty, 1, 10000, 'Введите целое количество от 1 до 10 000 шт.')
  const price = integer(input.price, 1, 1e9, 'Цена за штуку должна быть от 0,01 до 10 000 000 ₽.')
  const row = { type, date, product, qty, price }
  if (type === 'receipt') return row

  if (typeof market !== 'string') throw new InputError('Выберите площадку.')
  const fees = {}
  for (const { id } of feeTypes) {
    const value = Object.hasOwn(input, id) ? input[id] : 0
    const amount = integer(value, 0, 1e9, 'Укажите сумму каждой статьи расходов от 0 до 10 000 000 ₽.')
    if (amount) fees[id] = amount
  }
  return { ...row, market, fees }
}
