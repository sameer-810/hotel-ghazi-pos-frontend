(()=>{'use strict';
const filters=window.cashflowFilters||(window.cashflowFilters={from:'',to:'',method:'All',status:'All'});
window.renderCashFlow=function(root,orders,state,ui,rerender){
  const today=ui.localDateInput(new Date());
  filters.from=filters.from||today;filters.to=filters.to||today;
  const inRange=value=>ui.inDateRange(value,filters.from,filters.to);
  const activeOrders=(orders||[]).filter(o=>o.status!=='Cancelled');
  const orderRange=activeOrders.filter(o=>inRange(o.createdAt||o.time));
  const movements=(state.cashMovements||[]).filter(x=>inRange(x.date||x.createdAt));
  const expenses=(state.expenses||[]).filter(x=>inRange(x.date||x.createdAt));
  const tenders=[];
  for(const order of activeOrders){
    const paid=Math.min(Number(order.total||0),Math.max(0,Number(order.amountPaid??(order.payment==='Paid'?order.total:0))));
    const parts=Array.isArray(order.paymentParts)&&order.paymentParts.length?order.paymentParts:paid>0?[{amount:paid,method:order.paymentMethod||'Cash',createdAt:order.createdAt||order.time}]:[];
    for(const part of parts)if(inRange(part.createdAt||order.createdAt||order.time))tenders.push({order,amount:Number(part.amount||0),method:part.method||order.paymentMethod||'Cash',date:ui.localDateInput(part.createdAt||order.createdAt||order.time)});
  }
  const byMethod=method=>tenders.filter(x=>String(x.method).toLowerCase()===method.toLowerCase()).reduce((sum,x)=>sum+x.amount,0);
  const cash=byMethod('Cash'),upi=byMethod('UPI'),card=byMethod('Card');
  const other=tenders.filter(x=>!['cash','upi','card'].includes(String(x.method).toLowerCase())).reduce((sum,x)=>sum+x.amount,0);
  const totalCollected=cash+upi+card+other;
  const unpaid=orderRange.reduce((sum,o)=>sum+Math.max(0,Number(o.total||0)-Number(o.amountPaid??(o.payment==='Paid'?o.total:0))),0);
  const topups=movements.filter(x=>x.kind==='topup').reduce((sum,x)=>sum+Number(x.amount||0),0);
  const withdrawals=movements.filter(x=>x.kind==='withdrawal').reduce((sum,x)=>sum+Number(x.amount||0),0);
  const cashExpenses=expenses.filter(x=>String(x.paymentMethod||'Cash').toLowerCase()==='cash').reduce((sum,x)=>sum+Number(x.amount||0),0);
  const rows=orderRange.map(order=>{
    const paid=Math.min(Number(order.total||0),Math.max(0,Number(order.amountPaid??(order.payment==='Paid'?order.total:0))));
    const methods=[...new Set(tenders.filter(x=>x.order.id===order.id).map(x=>x.method))];
    return {date:ui.localDateInput(order.createdAt||order.time),bill:order.id,description:order.customer||'Walk-in',method:methods.join(', ')||order.paymentMethod||'Unpaid',total:Number(order.total||0),paid,due:Math.max(0,Number(order.total||0)-paid),status:paid>=Number(order.total||0)&&Number(order.total||0)>0?'Paid':paid>0?'Part-paid':'Unpaid'};
  });
  for(const movement of movements)rows.push({date:movement.date||ui.localDateInput(movement.createdAt),bill:'Cash movement',description:(movement.kind==='topup'?'Top-up · ':'Withdrawal · ')+(movement.note||''),method:'Cash',total:0,paid:Number(movement.amount||0),due:0,status:movement.kind==='topup'?'Top-up':'Withdrawal'});
  for(const expense of expenses)rows.push({date:expense.date||ui.localDateInput(expense.createdAt),bill:'Expense',description:expense.description||expense.note||expense.category||'Cash expense',method:expense.paymentMethod||'Cash',total:0,paid:Number(expense.amount||0),due:0,status:'Expense'});
  const shown=rows.filter(row=>{
    const rowMethods=row.method.toLowerCase().split(', ');const methodMatch=filters.method==='All'||(filters.method==='Other'?rowMethods.some(method=>!['cash','upi','card'].includes(method)):rowMethods.includes(filters.method.toLowerCase()));
    const statusMatch=filters.status==='All'||row.status===filters.status;
    return methodMatch&&statusMatch;
  }).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const methods=['All','Cash','UPI','Card','Other'];
  const statuses=['All','Paid','Part-paid','Unpaid','Top-up','Withdrawal','Expense'];
  root.innerHTML=ui.pageHead('Cash flow','Choose any dates to review collections and cash movements.')+
    `<form class="panel report-range-form cashflow-range-form" id="cashflow-range-form">
      <label class="field">From<input id="cashflow-from" type="date" value="${filters.from}" required></label>
      <label class="field">To<input id="cashflow-to" type="date" value="${filters.to}" required></label>
      <label class="field">Payment method<select id="cashflow-method">${methods.map(x=>`<option ${filters.method===x?'selected':''}>${x}</option>`).join('')}</select></label>
      <label class="field">Payment status<select id="cashflow-status">${statuses.map(x=>`<option ${filters.status===x?'selected':''}>${x}</option>`).join('')}</select></label>
      <button class="btn primary" type="submit">Update cash flow</button><div class="error report-range-error" id="cashflow-error" role="alert"></div>
    </form>
    <div class="metrics">${ui.met('Total collected',ui.money(totalCollected))}${ui.met('Cash received',ui.money(cash))}${ui.met('UPI received',ui.money(upi))}${ui.met('Card received',ui.money(card))}${ui.met('Other received',ui.money(other))}${ui.met('Unpaid balance',ui.money(unpaid))}${ui.met('Cash top-ups',ui.money(topups))}${ui.met('Withdrawals',ui.money(withdrawals))}${ui.met('Cash expenses',ui.money(cashExpenses))}${ui.met('Drawer movement',ui.money(cash+topups-withdrawals-cashExpenses))}</div>
    <article class="panel"><div class="panel-head"><div><h2>Payments by method</h2><p>Payments received ${filters.from} through ${filters.to}</p></div></div>${[['Cash',cash],['UPI',upi],['Card',card],['Other',other]].map(([name,value])=>`<div class="bill-line"><span>${name}</span><b>${ui.money(value)}</b></div>`).join('')}</article>
    <article class="panel"><div class="panel-head"><div><h2>Transactions</h2><p>${shown.length} records · selected dates and filters</p></div></div>${shown.length?`<div class="scroll orders-table-scroll"><table><thead><tr><th>DATE</th><th>BILL / TYPE</th><th>CUSTOMER / REASON</th><th>METHOD</th><th>BILL TOTAL</th><th>PAID / MOVEMENT</th><th>UNPAID</th><th>STATUS</th></tr></thead><tbody>${shown.map(row=>`<tr><td>${ui.esc(row.date||'')}</td><td>${ui.esc(row.bill)}</td><td>${ui.esc(row.description)}</td><td>${ui.esc(row.method)}</td><td>${row.total?ui.money(row.total):'—'}</td><td>${ui.money(row.paid)}</td><td>${row.total?ui.money(row.due):'—'}</td><td><span class="badge ${row.status==='Paid'||row.status==='Top-up'?'ready':'pending'}">${ui.esc(row.status)}</span></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">No transactions match these dates and filters.</div>'}</article>
    <article class="panel"><h2>Record cash movement</h2><form id="cash-movement-form" class="form-grid cash-movement-form"><label class="field">Movement<select name="kind"><option value="topup">Cash top-up</option><option value="withdrawal">Withdrawal</option></select></label><label class="field">Amount (₹)<input name="amount" type="number" min="0.01" step="0.01" required></label><label class="field">Reason<input name="note" maxlength="120" placeholder="e.g. Opening cash or bank deposit" required></label><button class="btn primary">Save movement</button></form></article>`;
  root.querySelector('#cashflow-range-form').onsubmit=event=>{event.preventDefault();const from=root.querySelector('#cashflow-from').value,to=root.querySelector('#cashflow-to').value,error=root.querySelector('#cashflow-error');if(!from||!to){error.textContent='Choose both start and end dates.';return}if(from>to){error.textContent='The start date must be on or before the end date.';return}filters.from=from;filters.to=to;rerender()};
  root.querySelector('#cashflow-method').onchange=event=>{filters.method=event.target.value;rerender()};
  root.querySelector('#cashflow-status').onchange=event=>{filters.status=event.target.value;rerender()};
};
})();
