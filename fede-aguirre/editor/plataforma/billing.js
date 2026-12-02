import {dateKey,db,esc,run} from './api.js';
import {commercialRecord} from './commerce.js?v=estabilidad1';

const terms={monthly:'Mensual',quarterly:'Trimestral',semiannual:'Semestral',custom:'Personalizada'};
export const paymentStatus=row=>row.cancelled_at?'Anulado':row.paid_on||row.paid?'Pagado':row.due_on<dateKey()?'Vencido':'Pendiente';
export const money=(amount,currency)=>new Intl.NumberFormat('es-AR',{style:'currency',currency,currencyDisplay:'code'}).format(amount);
const field=(key,label,row,attributes='')=>'<label>'+label+'<input name="'+key+'" value="'+esc(row?.[key]??'')+'" '+attributes+'></label>';
const btn=(label,id)=>'<button type="button" data-action="payment-edit" data-id="'+esc(id)+'">'+label+'</button>';
export const voidPayment=(id,paid)=>run(db.rpc('fit_void_payment',{p_id:id,p_paid:paid}));
const voidButton=row=>row.cancelled_at?'':'<button type="button" data-action="'+(row.paid_on?'payment-void':'payment-remove')+
  '" data-id="'+esc(row.id)+'">'+(row.paid_on?'Anular pago':'Retirar registro pendiente')+'</button>';

export function paymentsView(student,rows,editing,assignment=''){
  return '<section class="tracking-section" id="dossier-payments"><h3>Pagos y vencimientos</h3>'+assignment+
    '<details'+(editing?' open':'')+'><summary>'+
    (editing?'Editar pago o renovación':'Registrar pago o renovación')+'</summary><form data-form="membership-payment" data-student="'+
    esc(student.id)+'" data-id="'+esc(editing?.id)+'"><div class="grid">'+field('plan','Plan contratado',editing,'required maxlength="140"')+
    '<label>Modalidad<select name="term">'+Object.entries(terms).map(([key,label])=>
      '<option value="'+key+'"'+(key===editing?.term?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
    field('amount','Importe',editing,'type="number" min="0" max="999999999999.99" step=".01" required')+
    field('currency','Moneda (código de tres letras)',editing||{currency:'ARS'},'maxlength="3" pattern="[A-Za-z]{3}" required')+
    field('paid_on','Fecha de pago (vacía si está pendiente)',editing,'type="date" max="'+dateKey()+'"')+
    field('due_on','Fecha de vencimiento',editing,'type="date" required')+field('method','Medio de pago',editing,'maxlength="80"')+
    '</div><label>Observaciones administrativas<textarea name="notes" maxlength="2000">'+esc(editing?.notes)+'</textarea></label>'+
    '<div class="actions"><button type="submit" class="primary">Guardar pago</button>'+
    (editing?'<button type="button" data-action="payment-cancel">Volver al historial</button>':'')+'</div></form></details>'+
    '<h4>Historial de pagos y renovaciones</h4>'+ (rows.length?rows.map(row=>row.offer_snapshot?commercialRecord(row,voidButton(row)):'<article class="tracking-record"><strong>'+esc(row.plan)+'</strong><p>'+
      esc([terms[row.term],money(row.amount,row.currency),paymentStatus(row)].join(' · '))+'</p><p>'+
      esc('Vence '+row.due_on+(row.paid_on?' · Pago '+row.paid_on:'')+(row.method?' · '+row.method:''))+'</p>'+
      (row.notes?'<p class="tracking-note">'+esc(row.notes)+'</p>':'')+
      (row.cancelled_at?'':'<div class="actions">'+btn('Editar pago',row.id)+voidButton(row)+'</div>')+'</article>').join(''):
      '<p class="muted">Todavía no hay pagos ni renovaciones registrados.</p>')+'</section>';
}
export async function savePayment(form){
  const {plan,term,amount,currency,paid_on,due_on,method,notes}=Object.fromEntries(new FormData(form));
  const payload={plan:plan.trim(),term,amount:Number(amount),currency:currency.toUpperCase(),
    paid_on:paid_on||null,due_on,method:method.trim(),notes:notes.trim()};
  const table=db.from('fit_payments');
  if(form.dataset.id)return run(table.update(payload).eq('id',form.dataset.id).eq('student_id',form.dataset.student).select('id').single());
  return run(table.insert({...payload,student_id:form.dataset.student}).select('id').single());
}
