const paths = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  arrows: 'M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4',
  box: 'm3 7 9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18',
  plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M6 18 18 6',
  down: 'm6 9 6 6 6-6', next: 'm9 6 6 6-6 6', up: 'M6 18 18 6M6 6h12v12',
  profit: 'm2 17 7-7 4 4 9-9M15 5h7v7',
  wallet: 'M20 8H5a2 2 0 1 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h15V8m0 4h-5v4h5',
  expense: 'M5 3l2 1.5L9.5 3 12 4.5 14.5 3 17 4.5 19 3v18l-2-1.5-2.5 1.5-2.5-1.5L9.5 21 7 19.5 5 21zM9 9h6m-6 5h4',
  back: 'M20 12H4m6-6-6 6 6 6', check:'m4 12 5 5 11-11'
}
export const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`
const num = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
const fractional = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const money = n => (n % 100 ? fractional : num).format(n / 100) + '\u00a0₽'
const percent = n => n == null ? '—' : num.format(n) + ' %'
const qty = n => num.format(n) + ' шт.'
const tone = n => n < 0 ? 'negative' : n > 0 ? 'positive' : ''
const months = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря']
export const date = d => d.split('-').reverse().join('.')
const short = d => Number(d.slice(8)) + ' ' + months[Number(d.slice(5,7)) - 1].slice(0,3)
export function periodText({ from, to }) {
  if (from.slice(0,7) !== to.slice(0,7)) return date(from) + ' – ' + date(to)
  const day = from === to ? '' : Number(from.slice(8)) + '–'
  return day + Number(to.slice(8)) + ' ' + months[Number(to.slice(5,7)) - 1] + ' ' + to.slice(0,4)
}

export function escapeHtml(text) {
  return String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

const product = (r, id) => escapeHtml(r.products.find(p => p.id === id).name)
const market = (r, id) => escapeHtml(r.markets.find(m => m.id === id).name)
function badge(key, isMarket = false) {
  const style = ['A','B','Ozon','WB'].includes(key) ? 'b-' + key : ''
  const symbol = isMarket ? escapeHtml(key === 'Ozon' ? 'O' : key.slice(0,2)) : icon('box')
  return `<span class="badge ${style}" aria-hidden="true">${symbol}</span>`
}
const dot = color => `<i class="dot ${color}"></i>`
const empty = text => `<div class="empty">${text}</div>`
export function segments(action, options, current) {
  return `<div class="segments">${Object.entries(options).map(([id, name]) =>
    `<button type="button" data-do="${action}" data-id="${id}" aria-pressed="${current === id}">${name}</button>`).join('')}</div>`
}

function kpi(key, symbol, label, amount, hint) {
  return `<button class="panel kpi ${key}" data-do="${key}">
    <span class="caption"><i>${icon(symbol)}</i>${label}${icon('up')}</span>
    <strong style="--chars:${money(amount).length}">${money(amount)}</strong><span class="hint">${hint}</span>
  </button>`
}

function indicators(r) {
  const best = r.byMarket.toSorted((a, b) => b.expenses - a.expenses)[0]
  return `<section class="indicators" aria-label="Основные показатели">
    ${kpi('profit','profit','Прибыль',r.total.profit, 'Маржа <b>' + percent(r.total.margin) + '</b>')}
    ${kpi('revenue','wallet','Выручка',r.total.revenue, 'Продано ' + qty(r.total.qty))}
    ${kpi('expenses','expense','Расходы',r.total.expenses, best?.expenses ? 'Макс. на ' + escapeHtml(best.key) + ' — ' + money(best.expenses) : 'Нет расходов')}
    ${kpi('stock','box','В остатках',r.stockValue, qty(r.stockQty) + ' на ' + date(r.period.to))}
  </section>`
}

// Нулевая ось может оказаться внутри графика, если есть убыточный день.
function bars(days) {
  if (!days.length) return empty('Нет продаж за выбранный период')
  const acrossYears = days[0].key.slice(0,4) !== days.at(-1).key.slice(0,4)
  const rows = days.map(d => [d.revenue, d.profit])
  const low = Math.min(0, ...rows.flat())
  const high = Math.max(...rows.flat())
  const step = Math.max(1, Math.ceil((high - low) / 4))
  const order = 10 ** Math.floor(Math.log10(step))
  const tick = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(v => Math.ceil(v * order)).find(v => v >= step)
  const top = Math.ceil(high / tick)
  const bottom = Math.floor(low / tick)
  const span = (top - bottom) * tick
  const lines = Array.from({length: top - bottom + 1}, (_,i) => {
    const n = (bottom+i) * tick
    return `<div class="gridline ${n===0?'baseline':''}" style="bottom:${100*i*tick/span}%"><span>${money(n)}</span></div>`
  }).join('')
  const bar = (n, color) => `<i class="bar ${color} ${n<0?'loss':''}" style="height:${100*Math.abs(n)/span}%;bottom:${100*(Math.min(0,n)-bottom*tick)/span}%"></i>`
  const cols = days.map(d => {
    const label = `${date(d.key)}. Выручка ${money(d.revenue)}, прибыль ${money(d.profit)}`
    return `<button data-do="day" data-id="${d.key}" aria-label="${label}">
      ${bar(d.revenue,'blue')}${bar(d.profit,'mint')}<span>${acrossYears ? date(d.key) : short(d.key)}</span>
      <span class="tooltip">${date(d.key)}<br>Выручка ${money(d.revenue)}<br>Прибыль ${money(d.profit)}</span>
    </button>`
  }).join('')
  const axis = Math.max(money(top*tick).length, money(bottom*tick).length)
  return `<div class="bar-scroll"><div class="plot" style="--axis:${axis}ch;--width:${days.length * (acrossYears ? 88 : 70)}px">${lines}<div class="columns">${cols}</div></div></div>`
}

function donut({total: t, feeTypes}) {
  if (!t.expenses) return empty('Нет расходов за выбранный период')
  let offset = 0
  const parts = feeTypes.filter(f => t.fees[f.id])
  const arcs = parts.map(f => {
    const length = 100*t.fees[f.id]/t.expenses
    const gap = parts.length === 1 ? 0 : Math.min(0.65,length/4)
    const ring = `<circle class="fee-${feeTypes.indexOf(f) % 6}" cx="60" cy="60" r="51" pathLength="100"
      stroke-dasharray="${length-gap} 100" stroke-dashoffset="${-offset}" />`
    offset += length
    return ring
  }).join('')
  return `<div class="distribution">
    <button class="ring" data-do="expenses" aria-label="Расшифровка расходов">
      <svg viewBox="0 0 120 120" aria-hidden="true">${arcs}</svg>
      <span>Всего</span><strong style="--chars:${money(t.expenses).length}">${money(t.expenses)}</strong>
    </button>
    <div class="breakdown">${feeTypes.map(({id,name}, i) =>
      `<button data-do="category" data-id="${id}">${dot('fee-' + i%6)}<span>${escapeHtml(name)}<b>${money(t.fees[id])}</b></span>
       <small>${percent(Math.round(1000*t.fees[id]/t.expenses)/10)}</small></button>`).join('')}
    </div>
  </div>`
}

function table(headers, rows, label, emptyMessage = 'Нет операций за выбранный период') {
  if (!rows.length) return empty(emptyMessage)
  return `<div class="table-wrap">
    <table aria-label="${label}"><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.join('')}</tbody></table>
  </div>`
}

function performance(r, mode) {
  const byProduct = mode === 'byProduct'
  const headers = [byProduct ? 'Товар' : 'Площадка','Продано','Выручка','Себестоимость','Расходы','Прибыль','Маржа']
  const rows = r[mode].map(row => {
    const label = byProduct ? product(r,row.key) : market(r,row.key)
    return `<tr><th scope="row"><button class="row-link" data-do="${mode}" data-id="${escapeHtml(row.key)}">${badge(row.key,!byProduct)}${label}</button></th>
      <td>${qty(row.qty)}</td><td>${money(row.revenue)}</td><td>${money(row.cost)}</td>
      <td>${money(row.expenses)}</td><td class="bold ${tone(row.profit)}">${money(row.profit)}</td>
      <td><span class="pill ${tone(row.profit)}">${percent(row.margin)}</span>${icon('next')}</td></tr>`
  })
  return `<section class="panel results"><div class="section-head"><h2>Эффективность</h2>
    ${segments('mode',{byProduct:'По товарам', byMarket:'По площадкам'},mode)}</div>
    ${table(headers, rows, 'Эффективность продаж', 'Нет продаж за выбранный период')}</section>`
}

export function overview(r, mode) {
  return `${indicators(r)}
    <div class="charts">
      <section class="panel chart"><div class="section-head"><h2>Динамика продаж</h2>
        <div class="legend">${dot('blue')}Выручка ${dot('mint')}Прибыль
          ${r.byDay.some(d => d.profit < 0) ? dot('loss') + 'Убыток' : ''}</div></div>
        ${bars(r.byDay)}
      </section>
      <section class="panel chart"><div class="section-head"><h2>Структура расходов</h2></div>${donut(r)}</section>
    </div>
    ${performance(r,mode)}`
}

export function journal(r, filter) {
  const events = [
    ...r.receipts.map(row => ({...row, type:'receipt'})),
    ...r.sales.map(row => ({...row, type:'sale'}))
  ].filter(row => filter === 'all' || row.type === filter)
    .sort((a,b) => b.date.localeCompare(a.date) || b.type.localeCompare(a.type) || b.id-a.id)
  const headers = ['Операция','Дата','Товар','Площадка','Кол-во','Цена за шт.','Сумма']
  const rows = events.map(row => {
    const sale = row.type === 'sale'
    return `<tr><th scope="row"><button class="row-link" data-do="${row.type}" data-id="${row.id}">
       <span class="pill ${sale?'sale':'receipt'}">${sale?'Продажа':'Поступление'}</span> №${row.id}</button></th>
       <td>${date(row.date)}</td><td>${product(r,row.product)}</td><td>${sale?market(r,row.market):'—'}</td>
       <td>${qty(row.qty)}</td><td>${money(row.price)}</td><td class="bold">${money(row.qty*row.price)}${icon('next')}</td></tr>`
  })
  return `<section class="panel journal"><div class="section-head"><h2>Журнал операций</h2>
    ${segments('filter',{all:'Все',receipt:'Поступления',sale:'Продажи'},filter)}</div>
    ${table(headers,rows,'Операции за период')}</section>`
}

export function warehouse(r) {
  return `<section class="panel warehouse"><div class="section-head"><h2>На конец дня ${date(r.period.to)}</h2>
    <strong>${qty(r.stockQty)} на ${money(r.stockValue)}</strong></div>
    ${!r.stockQty ? empty('Нет остатков на эту дату') : r.stock.map(row => `<div class="stock-item">
      <div class="stock-title">${badge(row.product)}${product(r,row.product)}<span>${qty(row.qty)} · ${money(row.value)}</span></div>
      ${row.lots.length ? table(['Партия','Поступило','В остатке','Цена закупки','Стоимость'],
      row.lots.map(l => `<tr><th scope="row">№${l.id} от ${date(l.date)}</th>
        <td>${qty(l.received)}</td><td>${qty(l.qty)}</td><td>${money(l.price)}</td><td class="bold">${money(l.qty*l.price)}</td></tr>`),
      product(r,row.product)) : empty('Нет остатка на эту дату')}
    </div>`).join('')}</section>`
}

const line = (label, value, style='') => `<div class="line ${style}"><span>${label}</span><b>${value}</b></div>`
function totals(t) {
  return `<div class="totals">
    ${line('Выручка',money(t.revenue))}
    ${line('Себестоимость FIFO','− ' + money(t.cost))}
    ${line('Расходы','− ' + money(t.expenses))}
    ${line('Прибыль',money(t.profit),'sum ' + tone(t.profit))}
    ${line('Маржа от выручки',percent(t.margin))}
  </div>`
}

export function saleDetails(r, id) {
  const s = r.sales.find(s => s.id === Number(id))
  return `<p class="subtitle">${date(s.date)} · ${market(r,s.market)} · ${product(r,s.product)}</p>
    ${line(qty(s.qty) + ' × ' + money(s.price), money(s.revenue))}
    <h3>Списание по FIFO</h3>
    ${s.allocations.map(a => line(`Партия №${a.batch} от ${date(a.date)}<small>${qty(a.qty)} × ${money(a.price)}</small>`, money(a.qty*a.price))).join('')}
    <h3>Расходы на продажу</h3>
    ${r.feeTypes.map(f => line(escapeHtml(f.name), money(s.fees[f.id] ?? 0))).join('')}
    ${totals(s)}`
}

export function receiptDetails(r,id) {
  const row = r.receipts.find(b => b.id === Number(id))
  const left = r.stock.flatMap(b => b.lots).find(l => l.id === row.id)?.qty || 0
  return `<p class="subtitle">${date(row.date)} · ${product(r,row.product)}</p>
    ${line('Принято',qty(row.qty))}${line('Цена закупки за штуку',money(row.price))}
    ${line('Стоимость партии',money(row.price*row.qty),'sum')}
    <h3>На конец дня ${date(r.period.to)}</h3>
    ${line('Списано',qty(row.qty-left))}${line('Осталось',qty(left))}
    ${line('Стоимость остатка',money(left*row.price),'sum')}`
}

export function breakdown(r, action, id) {
  let total = r.total
  let sales = r.sales
  const fees = r.feeTypes
  const category = fees.find(f => f.id === id)
  let title = {profit:'Прибыль', revenue:'Выручка', expenses:'Расходы'}[action]
  const groupKey = {byProduct:'product',byMarket:'market',day:'date'}[action]
  if (groupKey) {
    total = r[action === 'day' ? 'byDay' : action].find(item => item.key === id)
    sales = sales.filter(s => s[groupKey] === id)
    title = action === 'byProduct' ? product(r,id) : action === 'day' ? date(id) : market(r,id)
  }
  if (action === 'category') {
    title = escapeHtml(category.name)
    sales = sales.filter(s => s.fees[id] > 0)
  }
  const list = sales.map(s => {
    const contribution = {
      profit: ['Прибыль', s.profit], expenses: ['Расходы', s.expenses], revenue: ['Выручка', s.revenue],
      category: [title, s.fees[id]]
    }[action] ?? ['Прибыль', s.profit]
    const [label, value] = contribution
    const second = action === 'expenses' || action === 'category' ? 'Выручка ' + money(s.revenue) : 'Расходы ' + money(s.expenses)
    return `<button class="sale-row" data-do="sale" data-id="${s.id}">
      <span>${product(r,s.product)} · ${market(r,s.market)}<small>№${s.id} · ${date(s.date)} · ${qty(s.qty)}</small></span>
      <span>${label} ${money(value)}<small>${second}</small></span>${icon('next')}</button>`
  }).join('')
  const detail = action === 'category' ? line('За период',money(total.fees[id]),'sum') :
    totals(total) + '<h3>В составе расходов</h3>' + fees.map(f => line(escapeHtml(f.name),money(total.fees[f.id]))).join('')
  const none = action === 'category' ? 'Нет продаж с этой статьёй расходов' : 'Нет продаж за выбранный период'
  return [title, `${detail}<h3>Продажи · ${sales.length}</h3>${list || empty(none)}`]
}
