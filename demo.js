import {allocateFifo} from './fifo.js'
import {buildReport} from './report.js'
import {dateOf,parseOperation} from './operations.js'

const key='expim:portfolio:1'
const markets=[{id:'Ozon',name:'Ozon'},{id:'WB',name:'Wildberries'}]
const products=[{id:'A',name:'Товар А'},{id:'B',name:'Товар Б'}].map(p=>({...p,markets:['Ozon','WB']}))
const feeTypes=[{id:'commission',name:'Комиссия'},{id:'logistics',name:'Логистика'},{id:'ads',name:'Реклама'}]
const sample={
 receipts:[
   {id:1,date:'2026-12-01',product:'A',qty:1,price:80000},
   {id:2,date:'2026-12-03',product:'A',qty:3,price:100000},
   {id:3,date:'2026-12-04',product:'B',qty:5,price:60000}
 ],
 sales:[
   {id:1,date:'2026-12-05',product:'A',market:'Ozon',qty:2,price:150000,fees:{commission:30000,logistics:10000,ads:15000}},
   {id:2,date:'2026-12-06',product:'A',market:'WB',qty:1,price:150000,fees:{commission:15000,logistics:5000,ads:10000}},
   {id:3,date:'2026-12-07',product:'B',market:'Ozon',qty:2,price:120000,fees:{commission:24000,logistics:12000,ads:8000}}
 ]
}
function calculate(db,query){
 const order=(x,y)=>x.date.localeCompare(y.date)||x.id-y.id
 const receipts=db.receipts.slice().sort(order)
 const sales=db.sales.map(s=>({...s,allocations:[],cost:0})).sort(order)
 const dates=[...receipts,...sales].map(s=>s.date).sort()
 const period={from:dateOf(query.get('from')||dates[0]),to:dateOf(query.get('to')||dates.at(-1))}
 if(period.from>period.to) throw Error('Начало периода не может быть позже окончания.')
 const chosen=r=>r.date>=period.from && r.date<=period.to
 const lots=receipts.map(r=>({...r,received:r.qty}))
 for(const {id,name} of products){
    const same=r=>r.product===id
    const lines=allocateFifo(receipts.filter(same),sales.filter(same).map(s=>({...s,name})))
    for(const {batch,sale,qty} of lines){
       const lot=lots.find(r=>r.id===batch),s=sales.find(r=>r.id===sale)
       s.allocations.push({batch,qty,date:lot.date,price:lot.price})
       s.cost+=qty*lot.price
       if(s.date<=period.to)lot.qty-=qty
    }
 }
 for(const s of sales){
   s.revenue=s.qty*s.price
   s.expenses=Object.values(s.fees).reduce((a,b)=>a+b,0)
   s.profit=s.revenue-s.cost-s.expenses
 }
 return buildReport({period,products,feeTypes,markets,receipts:receipts.filter(chosen),sales:sales.filter(chosen),lots:lots.filter(r=>r.date<=period.to&&r.qty)})
}
export async function request(path,data){
 const [action,query]=path.split('?')
 if(action==='reset')return sessionStorage.removeItem(key)
 const db=JSON.parse(sessionStorage.getItem(key))||structuredClone(sample)
 if(action==='operations'){
   const row=parseOperation(data,feeTypes)
   const list=row.type==='sale'?db.sales:db.receipts
   if(list.some(r=>r.requestId===data.requestId))return
   list.push({...row,id:list.length+1,requestId:data.requestId})
 }
 const report=calculate(db,new URLSearchParams(query))
 if(action==='operations')sessionStorage.setItem(key,JSON.stringify(db))
 return report
}
