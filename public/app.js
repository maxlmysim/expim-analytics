import {
  icon, periodText, overview, journal, warehouse, breakdown,
  saleDetails, receiptDetails, segments, escapeHtml
} from './views.js'

const $ = selector => document.querySelector(selector)
const dialog = $('dialog')
const sections = { overview: 'Обзор', journal: 'Операции', stock: 'Остатки' }
const symbols = { overview: 'grid', journal: 'arrows', stock: 'box' }
let tab = 'overview'
let mode = 'byProduct'
let filter = 'all'
let range = null
let report
let parentDetail
let busy = false
let toastTimer

async function request(path, body) {
  const options = body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  } : {}
  const response = await fetch('/api/' + path, options)
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}

function notify(message) {
  clearTimeout(toastTimer)
  $('#toast').textContent = message
  toastTimer = setTimeout(() => { $('#toast').textContent = '' }, 4000)
}

function render() {
  $('nav').innerHTML = Object.entries(sections).map(([id,label]) =>
    `<button data-do="tab" data-id="${id}" ${tab===id?'aria-current="page"':''}>${icon(symbols[id])}${label}</button>`).join('')
  $('.reset').innerHTML = icon('reset') + '<span>Сбросить данные</span>'
  const title = tab === 'overview' ? 'Финансовый обзор' : tab === 'stock' ? 'Остатки на складе' : sections[tab]
  const label = periodText(report.period)
  document.title = title + ' — EXPIM'
  $('.toolbar').innerHTML = `<h1>${title}</h1><div class="actions">
    <button class="btn ${range?'filtered':''}" data-do="period" aria-label="Период ${label}">${icon('calendar')}${label}${icon('down')}</button>
    <button class="btn primary" data-do="add" aria-label="Добавить операцию">${icon('plus')}Добавить<span>операцию</span></button>
  </div>`
  $('#content').innerHTML = tab === 'overview' ? overview(report,mode) : tab === 'journal' ? journal(report,filter) : warehouse(report)
  for (const table of document.querySelectorAll('table')) {
    const labels = table.tHead.rows[0].cells
    for (const cell of table.querySelectorAll('td')) cell.dataset.label = labels[cell.cellIndex].textContent
  }
}

async function refresh(nextRange) {
  const query = nextRange ? '?' + new URLSearchParams(nextRange) : ''
  report = await request('report' + query)
  range = nextRange
  render()
}

function show(title, content, style = '', back = false) {
  dialog.className = style
  dialog.innerHTML = `<div class="dialog-body">
    <div class="dialog-title">
      ${back?`<button type="button" class="icon" aria-label="Назад" data-do="back">${icon('back')}</button>`:''}
      <h2 id="dialog-title">${title}</h2>
      <button type="button" class="icon" aria-label="Закрыть" data-do="close">${icon('close')}</button>
    </div>${content}</div>`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  dialog.querySelector('button').focus({preventScroll:true})
}

function footer(submit, extra = '') {
  return `<p role="alert" class="error"></p><div class="footer">
    ${extra || '<button type="button" class="btn" data-do="close">Отмена</button>'}
    <button type="submit" class="btn primary">${submit}</button></div>`
}

function pickPeriod() {
  show('Период', `<form id="period">
    <div class="form-grid">
      <label>С<input type="date" name="from" required value="${report.period.from}"></label>
      <label>По включительно<input type="date" name="to" required value="${report.period.to}"></label>
    </div>
    <p class="subtitle">Остатки рассчитаны на конец последнего дня с учётом всех предыдущих операций.</p>
    ${footer('Применить','<button type="button" class="btn" data-do="all">За всё время</button>')}
  </form>`)
}

function amount(key, title, required = false) {
  return `<label>${title}, ₽<input name="${key}" inputmode="decimal" placeholder="0,00" maxlength="15" ${required?'required':''}></label>`
}

function updateMarkets(form) {
  const product = report.products.find(p => p.id === form.elements.product.value)
  const select = form.elements.market
  const previous = select.value
  const available = report.markets.filter(m => product.markets.includes(m.id))
  select.replaceChildren(...available.map(m => new Option(m.name, m.id)))
  if (product.markets.includes(previous)) select.value = previous
  if (!available.length) select.add(new Option('Нет карточек для этого товара', ''))
}

function newOperation() {
  show('Новая операция', `<form id="operation">
    ${segments('type',{sale:'Продажа',receipt:'Поступление'},'sale')}
    <div class="form-grid">
      <label>Дата<input type="date" name="date" value="${report.period.to}" required></label>
      <label>Товар<select name="product">${report.products.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('')}</select></label>
      <label class="wide sale-only">Площадка<select name="market"></select></label>
      <label>Количество, шт.<input name="qty" type="number" min="1" max="10000" value="1" required></label>
      ${amount('price','Цена за штуку',true)}
    </div>
    <div class="sale-only"><h3>Расходы на всю продажу</h3>
      <div class="form-grid fees">${report.feeTypes.map(f => amount(f.id, escapeHtml(f.name))).join('')}</div>
    </div>
    ${footer('Сохранить')}
  </form>`)
  const form = $('#operation')
  updateMarkets(form)
  form.elements.product.addEventListener('change', () => updateMarkets(form))
}

function kopecks(text) {
  const clean = text.trim().replace(',','.')
  if (!clean) return 0
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) throw new Error('Введите сумму в рублях, например 250,50. Допустимо до двух знаков после запятой.')
  const [whole, fraction=''] = clean.split('.')
  return Number(whole)*100 + Number(fraction.padEnd(2, '0'))
}

async function submit(form) {
  const input = Object.fromEntries(new FormData(form))
  if (form.id === 'period') {
    await refresh(input)
    dialog.close()
    return
  }
  let message
  let nextRange = range
  if (form.id === 'reset') {
    await request('reset', {})
    nextRange = null
    filter = 'all'
    message = 'Исходные данные восстановлены'
  } else {
    const type = form.querySelector('[aria-pressed=true]').dataset.id
    const row = { type, date:input.date, product:input.product, qty:Number(input.qty), price:kopecks(input.price) }
    if (type === 'sale') {
      row.market = input.market
      for (const { id } of report.feeTypes) row[id] = kopecks(input[id])
    }
    // Если ответ потерялся, повтор той же формы сохраняет ключ запроса.
    const payload = JSON.stringify(row)
    if (form.dataset.payload !== payload) {
      form.dataset.requestId = crypto.randomUUID()
      form.dataset.payload = payload
    }
    await request('operations', { ...row, requestId: form.dataset.requestId })
    message = type === 'sale' ? 'Продажа добавлена' : 'Поступление добавлено'
    if (range && (row.date < range.from || row.date > range.to)) {
      nextRange = null
      message += '. Показаны все даты'
    }
    if (tab === 'journal' && filter !== type) filter = 'all'
  }
  dialog.close()
  try {
    await refresh(nextRange)
    notify(message)
  } catch {
    notify(message + '. Для обновления отчёта перезагрузите страницу.')
  }
}

async function run(action) {
  if (busy) return
  busy = true
  const submitButton = dialog.querySelector('[type=submit]')
  if (submitButton) submitButton.disabled = true
  try {
    await action()
  } catch (error) {
    const target = dialog.open ? dialog.querySelector('.error') : null
    if (target) {
      target.textContent = error.message
      target.scrollIntoView({block:'nearest'})
    } else notify(error.message)
  } finally {
    busy = false
    if (submitButton) submitButton.disabled = false
  }
}

dialog.addEventListener('submit', event => {
  event.preventDefault()
  run(() => submit(event.target))
})
dialog.addEventListener('cancel', event => { if (busy) event.preventDefault() })

document.addEventListener('click', event => {
  if (busy) return
  if (event.target === dialog) return dialog.close()
  const button = event.target.closest('button') || event.target.closest('tr')?.querySelector('button')
  if (!button) return
  const {do: action, id} = button.dataset
  if (!action) return
  if (!dialog.open) parentDetail = null
  switch (action) {
    case 'tab': tab = id; return render()
    case 'stock': tab = 'stock'; return render()
    case 'mode': mode = id; return render()
    case 'filter': filter = id; return render()
    case 'close': return dialog.close()
    case 'period': return pickPeriod()
    case 'all': return run(async () => { await refresh(null); dialog.close() })
    case 'add': return newOperation()
    case 'type':
      for (const item of dialog.querySelectorAll('[data-do=type]')) item.setAttribute('aria-pressed', item === button)
      for (const item of dialog.querySelectorAll('.sale-only')) item.hidden = id !== 'sale'
      dialog.querySelector('.error').textContent = ''
      return
    case 'reset':
      return show('Восстановить демо-данные?', `<form id="reset">
        <p>Все добавленные операции, карточки и изменения справочников будут удалены. Восстановятся два товара и шесть исходных операций за декабрь 2026 года.</p>
        ${footer('Восстановить')}</form>`)
    case 'receipt': return show('Поступление №' + id, receiptDetails(report,id), 'drawer')
    case 'sale': return show('Продажа №' + id, saleDetails(report,id), 'drawer', Boolean(parentDetail))
    case 'back': return show(...parentDetail, 'drawer')
    default:
      parentDetail = breakdown(report, action, id)
      show(...parentDetail, 'drawer')
  }
})

refresh(null).catch(() => {
  $('#content').innerHTML = '<p role="alert">Не удалось загрузить отчёт. Проверьте подключение к серверу и обновите страницу.</p>'
})
