import {dateKey,db,esc,formValues,run} from './api.js';

const pesos=new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',minimumFractionDigits:0,maximumFractionDigits:2});
export const ars=value=>pesos.format(Number(value))+' ARS';
const monthly=n=>n===1?'1 mes':n+' meses';
const calendarDate=value=>String(value||'').split('-').reverse().join('/');
const note=(value)=>'<p class="commerce-lines">'+esc(value)+'</p>';
const btn=(label,action,id='',className='')=>'<button type="button" class="'+className+'" data-action="'+action+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
const text=(name,label,value,attrs='')=>'<label>'+label+'<input name="'+name+'" value="'+esc(value)+'" '+attrs+'></label>';
const area=(name,label,value,attrs='')=>'<label>'+label+'<textarea name="'+name+'" '+attrs+'>'+esc(value)+'</textarea></label>';
const day=(name,label,value)=>text(name,label,value,'type="date"');
const list=values=>values?.length?'<ul class="commerce-features">'+values.map(value=>'<li>'+esc(value)+'</li>').join('')+'</ul>':'';

export const readCommerce=(token=null)=>run(db.rpc('fit_commercial_view',{p_token:token}));
export const readPublicCommerce=()=>run(db.rpc('fit_public_commercial_plans').abortSignal(AbortSignal.timeout?.(8000)));
export const commercialPending=row=>row.offer_snapshot&&!row.paid_on&&!row.cancelled_at;
export const dueSoon=(row,today=dateKey())=>{
  if(!row?.paid||row.due_on<today||(row.commercial&&row.due_on===today))return false;
  const limit=new Date(today+'T12:00:00Z');limit.setUTCDate(limit.getUTCDate()+7);
  return row.due_on<=limit.toISOString().slice(0,10);
};
export function serviceStatus(row){
  if(!row?.paid)return 'Pendiente de pago';
  if(row.due_on<dateKey()||(row.commercial&&row.due_on===dateKey()))return 'Vencido';
  return dueSoon(row)?'Próximo a vencer':'Activo';
}
function termView(row,next){
  if(!row&&!next)return '';
  return '<section class="tracking-record commerce-term"><h3>Mi plan contratado</h3>'+
    (row?'<strong>'+esc(row.plan)+'</strong> <span class="commerce-status">'+serviceStatus(row)+'</span>'+
      '<p>'+(row.paid?'Vencimiento':'Fecha registrada')+' · '+esc(calendarDate(row.due_on))+'</p>':'')+
    (next?'<p>Renovación confirmada · '+esc(next.plan)+' · comienza el '+esc(calendarDate(next.starts_on))+
      ' · vence el '+esc(calendarDate(next.due_on))+'</p>':'')+'</section>';
}
export function renewalNotice(data){
  if(!dueSoon(data?.current))return '';
  return '<article class="tracking-record commerce-term"><strong>'+esc(data.current.plan)+' · Próximo a vencer</strong>'+
    '<p>Vencimiento el '+esc(calendarDate(data.current.due_on))+'.'+
    (data.next?' Ya hay una renovación confirmada.':' Podés solicitar una renovación desde Planes y contratación.')+'</p>'+
    btn('Ver plan y renovaciones','nav','commerce')+'</article>';
}
function transferView(data){
  const items=[['Alias',data?.alias],['CBU o CVU',data?.bank_number],['Titular',data?.account_holder]].filter(([,v])=>v);
  const href=data?.payment_url;
  if(!items.length&&!data?.instructions&&!href)
    return '<p>Todavía no hay datos de cobro cargados. Consultá a tu entrenador antes de transferir.</p>';
  return (items.length?'<dl class="commerce-transfer">'+items.map(([label,val])=>'<div><dt>'+label+'</dt><dd>'+esc(val)+'</dd></div>').join('')+'</dl>':'')+
    (data.instructions?note(data.instructions):'')+
    (href&&/^https:\/\/[a-z0-9.-]+(?=[:/?#]|$)/i.test(href)?'<a class="action" href="'+esc(href)+'" rel="noopener noreferrer" target="_blank">Abrir enlace de pago</a>':'');
}
export function commercialCards(offers, action,{compact=false}={}){
  const benchmark=offers.find(row=>row.months===1);
  const saving=row=>benchmark?Math.round((benchmark.total*row.months-row.total)*100)/100:0;
  const best=compact&&offers.reduce((winner,row)=>saving(row)>(winner?saving(winner):0)?row:winner,null);
  return offers.map(row=>{
    const savings=saving(row);
    const promotion=!compact&&Number(row.total)<Number(row.list_price);
    const savingsText=row===benchmark?'Precio de referencia mensual':savings>0?
      'Ahorrás '+ars(savings)+' frente al plan mensual':benchmark?'Sin ahorro frente al plan mensual':'';
    return '<article class="commerce-card'+(row===best?' commerce-card-best':'')+'" data-plan-months="'+esc(row.months)+'" data-offer-id="'+esc(row.offer_id)+'"><header><h3>'+esc(row.name)+'</h3><p>'+esc(monthly(row.months))+'</p></header>'+
      '<div class="commerce-price">'+(promotion?'<s>'+esc(ars(row.list_price))+'</s>':'')+'<strong>'+esc(ars(row.total))+'</strong>'+
      '<span>'+esc(ars(Math.round(row.total/row.months*100)/100))+' por mes</span></div>'+
      (savingsText?'<p class="commerce-saving">'+esc(savingsText)+'</p>':'')+
      (compact?'':(row.description?note(row.description):'')+list(row.services))+action(row)+'</article>';
  }).join('');
}
export function studentCommerce(data,{intro=false,overview=false}={}){
  if(!data)return '';
  if(overview)return termView(data.current,data.next)+renewalNotice(data);
  const pending=data.pending.length>0;
  const cards=commercialCards(data.offers,row=>
      '<form data-form="commerce-select" data-id="'+esc(row.offer_id)+'" data-amount="'+esc(row.total)+'">'+
      '<button type="submit" class="primary"'+(pending?' disabled':'')+'>Seleccionar plan</button></form>');
  return '<section class="panel commerce-panel"><h2>Planes y contratación</h2>'+
    (intro?'<p>Podés elegir un plan durante tu incorporación. La confirmación del pago se realiza después de vincular tu expediente.</p>':'')+
    termView(data.current,data.next)+
    (pending?'<section class="commerce-pending"><h3>Pendiente de pago</h3>'+data.pending.map(row=>
      '<article><strong>'+esc(row.plan)+' · '+esc(ars(row.amount))+'</strong><p>'+esc(monthly(row.offer_snapshot.months))+' · Importe de tu solicitud</p>'+
      (row.id?btn('Cancelar solicitud','commerce-cancel',row.id):'')+'</article>').join('')+
      '<h3>Datos de cobro</h3>'+transferView(data.payment)+
      '<p>Federico activa el plan al confirmar el pago.</p></section>':'')+
    (data.current&&!pending?'<p>Seleccioná un plan para renovar. Si tu período actual sigue vigente, el nuevo comienza cuando termine.</p>':'')+
    (cards?'<div class="commerce-grid">'+cards+'</div>':'<p class="muted">Por ahora no hay planes disponibles para seleccionar.</p>')+'</section>';
}

function offerForm(row,readonly){
  return '<details class="tracking-record"><summary>'+esc(row?row.name+' · '+ars(row.price)+(row.visible?'':' · Oculto'):'Crear plan comercial')+
    '</summary><form data-form="commerce-offer" data-id="'+esc(row?.id)+'">'+
    '<fieldset '+(readonly?'disabled':'')+'><div class="grid">'+text('name','Nombre del plan',row?.name,'required maxlength="140"')+
    text('months','Duración en meses',row?.months||1,'type="number" min="1" max="36" required')+
    text('price','Precio total en ARS',row?.price,'type="number" min="0" max="999999999999.99" step=".01" required')+
    day('available_from','Disponible desde (opcional)',row?.available_from)+day('available_until','Disponible hasta (opcional)',row?.available_until)+
    text('promotion_percent','Descuento promocional (%)',row?.promotion_percent||0,'type="number" min="0" max="100" step=".01" required')+
    day('promotion_from','Promoción desde (opcional)',row?.promotion_from)+day('promotion_until','Promoción hasta (opcional)',row?.promotion_until)+
    '</div>'+area('description','Descripción',row?.description,'maxlength="1400"')+
    area('services','Servicios incluidos, uno por línea',row?.services?.join('\n'),'maxlength="2200"')+
    '<label class="tracking-check"><input name="visible" type="checkbox"'+(row?.visible!==false?' checked':'')+
    '> Mostrar en el catálogo del alumno</label><button type="submit" class="primary">Guardar plan comercial</button></fieldset></form></details>';
}
export function coachCommerce(model,readonly){
  const bank=model.collection||{};
  const students=new Map(model.students.map(row=>[row.id,row.name]));
  const pending=model.payments.filter(commercialPending);
  const intake=model.inbox.filter(row=>row.commercial_quote&&['created','sent','received'].includes(row.state));
  return '<section class="panel commerce-panel"><h2>Planes y precios</h2>'+
    '<p>Editá el catálogo, programá promociones o dejá un plan oculto para asignarlo solo desde un expediente. Los períodos ya contratados conservan su precio y condiciones.</p>'+
    '<div class="commerce-settings"><section><h3>Catálogo comercial</h3>'+offerForm(null,readonly)+model.offers.map(row=>offerForm(row,readonly)).join('')+
    '</section><section><h3>Datos de cobro</h3><form data-form="commerce-collection"><fieldset '+(readonly?'disabled':'')+'>'+
    '<div class="grid">'+text('alias','Alias',bank.alias,'maxlength="80"')+
    text('bank_number','CBU o CVU',bank.bank_number,'inputmode="numeric" pattern="[0-9]{22}" maxlength="22"')+
    text('account_holder','Titular de la cuenta',bank.account_holder,'maxlength="160"')+
    text('payment_url','Enlace de pago (opcional)',bank.payment_url,'type="url" maxlength="400" placeholder="https://"')+'</div>'+
    area('instructions','Instrucciones de transferencia',bank.instructions,'maxlength="2000"')+
    '<button type="submit" class="primary">Guardar datos de cobro</button></fieldset></form></section></div>'+
    '<h3>Solicitudes pendientes de pago</h3>'+
    (pending.length||intake.length?'<div class="records">'+pending.map(row=>'<article><strong>'+esc(students.get(row.student_id)||'')+
      '</strong><p>'+esc(row.plan+' · '+ars(row.amount))+'</p>'+btn('Abrir expediente','commerce-dossier',row.student_id)+'</article>').join('')+
      intake.map(row=>'<article><strong>'+esc(row.email)+'</strong><p>'+esc(row.commercial_quote.name+' · '+ars(row.commercial_quote.total))+
      '</p>'+btn('Abrir incorporación','nav','inbox')+'</article>').join('')+'</div>':'<p class="muted">Todavía no hay solicitudes pendientes.</p>')+
    '</section>';
}
export function assignOffer(student,offers){
  if(!offers.length||student.status==='archived')return '';
  return '<details class="tracking-section"><summary>Asignar plan comercial</summary><form data-form="commerce-assign" data-student="'+
    esc(student.id)+'"><div class="grid"><label>Plan<select name="offer" required><option value="">Seleccioná un plan</option>'+
    offers.map(row=>'<option value="'+esc(row.id)+'">'+esc(row.name+' · '+monthly(row.months)+(row.visible?'':' · Oculto'))+'</option>').join('')+
    '</select></label>'+text('discount','Descuento individual en ARS (opcional)','','type="number" min="0" step=".01"')+
    '</div><p class="muted">Podés confirmar el pago y ajustar el vencimiento desde el historial.</p><button class="primary" type="submit">Asignar plan</button></form></details>';
}
export function commercialRecord(row,administration=''){
  const quote=row.offer_snapshot;
  const scheduled=row.starts_on>dateKey();
  const status=row.cancelled_at?(row.paid_on?'Anulado':'Retirado'):scheduled?'Renovación confirmada':serviceStatus({...row,paid:!!row.paid_on,commercial:true});
  const date=row.paid_on?'<p>Inicio '+esc(calendarDate(row.starts_on))+' · Vence '+esc(calendarDate(row.due_on))+
    ' · Pago '+esc(calendarDate(row.paid_on))+(row.method?' · '+esc(row.method):'')+'</p>':'';
  return '<article class="tracking-record"><strong>'+esc(row.plan)+'</strong> <span class="commerce-status">'+status+'</span>'+
    '<p>'+esc(ars(row.amount)+' · '+monthly(quote.months))+'</p>'+date+
    (quote.individual_discount?'<p>Descuento individual · '+esc(ars(quote.individual_discount))+'</p>':'')+
    (row.notes?note(row.notes):'')+
    '<details><summary>Condiciones pactadas</summary>'+(quote.description?note(quote.description):'')+list(quote.services)+'</details>'+
    (row.cancelled_at?'':'<details><summary>'+(row.paid_on?'Editar pago o vencimiento':'Confirmar pago')+'</summary>'+
      '<form data-form="commerce-payment" data-id="'+esc(row.id)+'" data-mode="'+(row.paid_on?'edit':'confirm')+'"><div class="grid">'+
      text('amount','Importe registrado (ARS)',row.amount,'type="number" step=".01" min="0" max="999999999999.99" required')+
      text('paid_on','Fecha de pago',row.paid_on||dateKey(),'type="date" required max="'+dateKey()+'"')+
      day('due_on','Vencimiento'+(row.paid_on?'':' (opcional, se calcula al confirmar)'),row.paid_on?row.due_on:'')+
      text('method','Medio de pago',row.method,'maxlength="80"')+'</div>'+
      area('notes','Observaciones administrativas',row.notes,'maxlength="2000"')+
      '<div class="actions"><button type="submit" class="primary">'+(row.paid_on?'Guardar cambios':'Confirmar pago')+'</button>'+
      '</div></form></details>')+(administration?'<div class="actions">'+administration+'</div>':'')+'</article>';
}
export function selectOffer(form,token=null){
  const data=formValues(form),student=form.dataset.student||null;
  return run(db.rpc('fit_commerce_select',{p_offer:student?data.offer:form.dataset.id,p_token:token,p_student:student,
    p_expected:student?null:Number(form.dataset.amount),p_discount:student?Number(data.discount||0):0}));
}
export function manageCommercial(id,action,form){
  const data=form?formValues(form):{};
  const params={p_id:id,p_action:action,p_paid:data.paid_on||null,p_due:data.due_on||null,
    p_method:data.method?.trim()||'',p_notes:data.notes?.trim()||''};
  return run(action==='cancel'?db.rpc('fit_commerce_manage',params):
    db.rpc('fit_correct_commercial_payment',{...params,p_amount:Number(data.amount)}));
}
export async function saveCommercialOffer(form){
  const data=formValues(form);
  const values={name:data.name.trim(),description:data.description.trim(),months:Number(data.months),price:Number(data.price),
    services:data.services.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),visible:form.elements.visible.checked,
    promotion_percent:Number(data.promotion_percent)};
  if(values.services.length>16)throw new Error('Incorporá hasta 16 servicios por plan.');
  for(const key of ['available_from','available_until','promotion_from','promotion_until'])values[key]=data[key]||null;
  if(values.available_from&&values.available_until&&values.available_from>values.available_until)
    throw new Error('La disponibilidad debe terminar después de comenzar.');
  if(values.promotion_from&&values.promotion_until&&values.promotion_from>values.promotion_until)
    throw new Error('La promoción debe terminar después de comenzar.');
  const offers=db.from('fit_commercial_offers');
  const operation=form.dataset.id?offers.update(values).eq('id',form.dataset.id):offers.insert(values);
  await run(operation.select('id').single());
}
export async function saveCollection(form,coachId,existing){
  const values=Object.fromEntries(Object.entries(formValues(form)).map(([key,value])=>[key,value.trim()]));
  if(values.payment_url){
    const url=new URL(values.payment_url);
    if(url.protocol!=='https:'||url.username||url.password)throw new Error('Ingresá un enlace de pago seguro que empiece con https://.');
  }
  const settings=db.from('fit_collection_settings');
  const operation=existing?settings.update(values).eq('coach_id',coachId):settings.insert(values);
  await run(operation.select('coach_id').single());
}
