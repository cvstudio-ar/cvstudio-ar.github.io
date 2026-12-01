(() => {
  'use strict';
  const R=window.Ranger;
  const $=id=>document.getElementById(id);
  const {esc, money, icon, picture}=R;
  const state={category:'',collection:'',favorites:false};
  const view={};
  const fallback='assets/mark.svg';
  const fieldIds=['search','size-filter','color-filter','min-price','max-price','sort'];
  const cart=$('cart-dialog'), product=$('product-dialog'), account=$('account-dialog');
  const close=()=>`<form method="dialog"><button class="icon-button close-button" aria-label="Cerrar">${icon('close')}</button></form>`;
  const image=(src,alt,extra='')=>`<img src="${picture(src)}" alt="${esc(alt)}" ${extra}>`;
  const empty=(title,copy='')=>`<div class="empty"><h3>${esc(title)}</h3><p>${esc(copy)}</p></div>`;
  const briefPrice=p=>`<span class="price">${money(R.net(p))}</span>${R.offer(p)?`<del>${money(p.price)}</del>`:''}`;
  function save(callback) {
    try { R.mutate(callback); refresh(); return true; }
    catch(error) { R.toast(error.message); return false; }
  }
  function catalogs() {
    const data=R.read();
    const visible=data.products.filter(p=>R.available(data,p));
    const categories=data.categories.filter(c=>c.visible);
    if (!categories.some(c=>c.id===state.category)) state.category='';
    $('categories').innerHTML=[{id:'',name:'Todas las categorías'},...categories].map(c=>
      `<button type="button" class="category" data-category="${esc(c.id)}" aria-pressed="${c.id===state.category}">${c.image?image(c.image,'','loading="lazy" width="28" height="28"'):icon('layers')}<span>${esc(c.name)}</span></button>`).join('');
    const variants=visible.flatMap(p=>p.variants);
    for (const [id,key,name] of [['size-filter','size','Todos los talles'],['color-filter','color','Todos los colores']]) {
      const element=$(id), current=element.value;
      element.innerHTML=`<option value="">${name}</option>`+R.unique(variants.map(v=>v[key])).map(v=>`<option>${esc(v)}</option>`).join('');
      if ([...element.options].some(option=>option.value===current)) element.value=current;
    }
    let filtered=visible.filter(p=>{
      const query=R.norm($('search').value.trim()).split(/\s+/);
      const text=R.norm([p.name,p.description,categories.find(c=>c.id===p.category)?.name,...p.variants.map(v=>v.color)].join(' '));
      const stock=$('in-stock').checked, size=$('size-filter').value, color=$('color-filter').value;
      return (!state.favorites||data.favorites.includes(p.id))
        && (!state.category||state.category===p.category)
        && query.every(word=>text.includes(word))
        && (!$('min-price').value||R.net(p)>=Number($('min-price').value))
        && (!$('max-price').value||R.net(p)<=Number($('max-price').value))
        && (!state.collection||(state.collection==='offer'?R.offer(p)>0:p[state.collection]))
        && p.variants.some(v=>(!stock||v.stock>0)&&(!size||v.size===size)&&(!color||v.color===color));
    });
    const sort=$('sort').value;
    if(sort) filtered.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'es'):sort==='asc'?R.net(a)-R.net(b):R.net(b)-R.net(a));
    $('catalog-title').textContent=state.favorites?'Tus favoritos':'Explorá el catálogo';
    $('favorites-button').setAttribute('aria-pressed',String(state.favorites));
    $('results').textContent=`${filtered.length} ${filtered.length===1?'producto':'productos'}`;
    document.querySelectorAll('[data-collection]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.collection===state.collection)));
    $('products').innerHTML=filtered.map(p=>{
      const category=categories.find(c=>c.id===p.category);
      const favored=data.favorites.includes(p.id);
      const badge=R.offer(p)?`−${R.offer(p)}%`:p.newItem?'Nuevo':'';
      return `<article class="product-card">
        <div class="product-photo"><button class="photo-button" data-product="${esc(p.id)}" aria-label="Ver ${esc(p.name)}">${image(p.image,p.name,'loading="lazy" width="439" height="439"')}</button>
        ${badge?`<span class="product-badge">${badge}</span>`:''}<button class="icon-button favorite" type="button" data-favorite="${esc(p.id)}" aria-label="Favorito: ${esc(p.name)}" aria-pressed="${favored}">${icon('heart')}</button></div>
        <div class="product-card-body"><p class="card-category">${esc(category?.name)}</p><h3>${esc(p.name)}</h3><p class="price-line">${briefPrice(p)}</p>
        <button class="button card-button" type="button" data-product="${esc(p.id)}">Ver producto</button></div></article>`;
    }).join('')||empty(state.favorites?'No hay favoritos con estos filtros':'No encontramos productos','Probá cambiar o limpiar los filtros.');
  }
  function refresh() {
    const {content:c,settings:s,cart:lines}=R.read();
    R.brand(s);
    document.title=s.name+' | Tienda demo';
    document.querySelector('.footer-bottom span').textContent=s.name;
    $('hero-image').src=picture(c.image);
    for (const [id,value] of Object.entries({'demo-banner':c.banner,'hero-kicker':c.kicker,'hero-title':c.title,'hero-copy':c.copy,'hero-button':c.button,'footer-copy':c.footer,'promo-title':c.promoTitle,'promo-copy':c.promoCopy,'promo-button':c.promoButton,policy:s.policy})) $(id).textContent=value;
    for (const item of c.sections) {
      const section=$(item.id);
      if (!section) continue;
      section.hidden=!item.visible;
      $('shop-sections').append(section);
      const link=document.querySelector(`#navigation [href="#${item.id}"]`);
      if(link) link.hidden=section.hidden;
    }
    $('shop-fallback-title').textContent=s.name;
    $('shop-fallback-title').hidden=!$('portada').hidden;
    const catalogHidden=$('catalogo').hidden;
    $('hero-button').href=catalogHidden?'#contacto':'#catalogo';
    $('promo-button').hidden=catalogHidden;
    const wa=s.whatsapp.replace(/\D/g,'');
    const contact=[];
    if(s.city) contact.push(`<span>${esc(s.city)}</span>`);
    if(s.email) contact.push(`<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>`);
    if(s.phone) contact.push(`<a href="tel:${s.phone.replace(/[^\d+]/g,'')}">${esc(s.phone)}</a>`);
    if(wa) contact.push(`<a href="https://wa.me/${wa}?text=${esc(encodeURIComponent(s.whatsappMessage))}" target="_blank" rel="noopener noreferrer">WhatsApp</a>`);
    for(const [url,label] of [[s.instagram,'Instagram'],[s.facebook,'Facebook']]) if(/^https:\/\/[^\s]+$/i.test(url)) contact.push(`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    if(!s.email&&!s.phone&&!wa&&!s.instagram&&!s.facebook) contact.push('<span>Canales comerciales por configurar.</span>');
    $('contact-links').innerHTML=contact.join('');
    const count=lines.reduce((n,l)=>n+l.quantity,0);
    $('cart-count').textContent=count;
    $('cart-button').setAttribute('aria-label',`Carrito, ${count} productos`);
    catalogs();
  }
  function resetFilters() {
    for(const id of fieldIds) $(id).value='';
    $('in-stock').checked=false;
    state.category=''; state.collection='';
  }
  function showDialog(dialog) { if(!dialog.open) dialog.showModal(); }
  function showProduct(id) {
    const data=R.read(), p=data.products.find(p=>p.id===id);
    if(!R.available(data,p)) { if(product.open) product.close(); R.toast('El producto ya no está disponible.'); return; }
    const size=$('size-filter').value, color=$('color-filter').value;
    const selected=p.variants.find(v=>(!size||v.size===size)&&(!color||v.color===color)&&v.stock>0)??p.variants.find(v=>v.stock>0)??p.variants[0];
    Object.assign(view,{id,size:selected?.size,color:selected?.color,photo:0});
    drawProduct();
    showDialog(product);
  }
  function drawProduct() {
    const data=R.read(), p=data.products.find(p=>p.id===view.id);
    if(!R.available(data,p)) { if(product.open) product.close(); return; }
    const photos=[p.image,...p.gallery];
    const sizes=R.unique(p.variants.map(v=>v.size));
    if(!sizes.includes(view.size)) view.size=sizes[0];
    const colors=p.variants.filter(v=>v.size===view.size);
    if(!colors.some(v=>v.color===view.color)) view.color=colors[0]?.color;
    const v=R.variant(p,view.size,view.color);
    const reserved=data.cart.find(l=>R.same(l,{id:p.id,size:view.size,color:view.color}))?.quantity||0;
    const stock=Math.max(0,(v?.stock||0)-reserved);
    const related=data.products.filter(x=>x.id!==p.id&&R.available(data,x)).sort((a,b)=>Number(b.category===p.category)-Number(a.category===p.category)).slice(0,3);
    $('product-content').innerHTML=close()+`<div class="product-detail-grid"><div class="gallery">
      ${image(photos[view.photo]||p.image,view.photo?'Detalle de '+p.name:p.name,'class="gallery-main" width="439" height="439"')}
      <div class="thumbnails">${photos.map((src,i)=>`<button type="button" data-photo="${i}" aria-pressed="${i===view.photo}" aria-label="Foto ${i+1}">${image(src,'','width="55" height="55"')}</button>`).join('')}</div>
      </div><div class="product-info"><p class="eyebrow">${esc(data.categories.find(c=>c.id===p.category)?.name)}</p>
      <h2 id="product-title">${esc(p.name)}</h2><p class="price-line">${briefPrice(p)}</p><p>${esc(p.description)}</p>
      <form id="variant-form" class="form-grid">
      <label>Talle<select id="product-size">${sizes.map(s=>`<option ${s===view.size?'selected':''}>${esc(s)}</option>`).join('')}</select></label>
      <label>Color<select id="product-color">${colors.map(c=>`<option ${c.color===view.color?'selected':''}>${esc(c.color)}</option>`).join('')}</select></label>
      <label>Cantidad<input id="product-qty" type="number" min="1" max="${Math.max(1,stock)}" value="1" required ${stock?'':'disabled'}></label>
      <p class="availability">${stock?`${stock} disponibles para agregar`:'Sin unidades disponibles para agregar'}</p>
      <button class="button primary span-all" ${stock?'':'disabled'}>Agregar al carrito</button>
      <button class="button secondary span-all" type="button" data-favorite="${esc(p.id)}" aria-pressed="${data.favorites.includes(p.id)}">${icon('heart')} ${data.favorites.includes(p.id)?'Quitar de favoritos':'Guardar en favoritos'}</button>
      </form></div></div>
      ${related.length?`<section class="related"><h3>También te puede interesar</h3><div>${related.map(x=>`<button type="button" data-product="${esc(x.id)}">${image(x.image,'','loading="lazy" width="52" height="52"')}<span>${esc(x.name)}</span></button>`).join('')}</div></section>`:''}`;
  }
  let checkout=false;
  let orderDone='';
  let orderForm={shipping:'',payment:'',coupon:'',name:'',email:'',postal:'',address:''}, couponMessage='';
  function totals(data) {
    const rows=data.cart.map(line=>{
      const p=data.products.find(x=>x.id===line.id), v=R.variant(p,line.size,line.color);
      const valid=R.available(data,p)&&line.quantity<=v?.stock;
      return {line,p,v,valid,price:p?R.net(p):0};
    });
    const subtotal=rows.reduce((n,r)=>n+r.price*r.line.quantity,0);
    const option=data.settings.shipping.find(s=>s.active&&s.id===orderForm.shipping);
    const postal=orderForm.postal.trim();
    const remote=/^\d{4}$/.test(postal)&&Number(postal)>=3000;
    const fee=option?(option.cost+(option.id!=='pickup'&&remote?data.settings.remoteFee:0)):0;
    const coupon=R.activeCoupon(data,orderForm.coupon||'');
    const discount=coupon?Math.round(subtotal*coupon.discount/100):0;
    return {rows,subtotal,option,fee,discount,total:subtotal+fee-discount,coupon};
  }
  function drawCart() {
    const data=R.read(), t=totals(data);
    if(orderDone) {
      $('cart-content').innerHTML=close()+`<div class="cart-content"><p class="eyebrow">SIMULACIÓN FINALIZADA</p><h2 id="cart-title">Pedido confirmado</h2><p>El pedido <strong>${esc(orderDone)}</strong> se guardó en esta demo. No se realizó ningún cobro.</p><form method="dialog"><button class="button primary">Seguir explorando</button></form></div>`;
      return;
    }
    const current=data.clients.find(c=>c.id===data.session);
    const options=data.settings.shipping.filter(s=>s.active);
    if(!options.some(s=>s.id===orderForm.shipping)) orderForm.shipping=options[0]?.id||'';
    const pickup=orderForm.shipping==='pickup';
    const choices=Object.entries(R.payments).filter(([id])=>data.settings.payments.includes(id)&&(id!=='pickup'||pickup));
    if(!choices.some(([id])=>id===orderForm.payment)) orderForm.payment=choices[0]?.[0]||'';
    const selectOptions=(rows,value)=>rows.map(([id,label])=>`<option value="${esc(id)}" ${id===value?'selected':''}>${esc(label)}</option>`).join('');
    $('cart-content').innerHTML=close()+`<div class="cart-content"><p class="eyebrow">COMPRA SIMULADA</p><h2 id="cart-title">${checkout?'Finalizar compra':'Tu carrito'}</h2>
      ${!t.rows.length?empty('Tu carrito está vacío','Agregá un producto del catálogo para empezar.'):`
      <div class="cart-lines">${t.rows.map(({line:l,p,v,valid,price},i)=>`<article class="cart-row">${image(p?.image,p?.name||'','width="64" height="64"')}
      <div><strong>${esc(p?.name||'Producto eliminado')}</strong><span>${esc(l.size)} · ${esc(l.color)}</span><span data-line-total>${money(price*l.quantity)}</span><span class="warning" data-line-warning ${valid?'hidden':''}>Revisá la disponibilidad</span></div>
      <div class="cart-line-actions"><label>Cant.<input type="number" value="${l.quantity}" min="1" max="${Math.max(1,v?.stock||0)}" data-quantity="${i}" ${v?.stock&&R.available(data,p)?'':'disabled'}></label><button class="text-button" data-remove="${i}">Quitar</button></div></article>`).join('')}</div>
      <form id="checkout-form" class="form-grid">
      <label class="span-all">Cupón de descuento<div class="inline-field"><input id="coupon-field" value="${esc(orderForm.coupon)}" maxlength="30" placeholder="Ej.: RANGER10"><button type="button" class="button secondary" id="apply-coupon">Aplicar</button></div></label>
      <p class="span-all coupon-message">${esc(couponMessage||(t.coupon?'Cupón aplicado: '+t.coupon.code:''))}</p>
      <label class="span-all">Modalidad de entrega<select name="shipping" required>${options.length?selectOptions(options.map(s=>[s.id,s.name]),orderForm.shipping):'<option value="">Sin opciones disponibles</option>'}</select></label>
      ${pickup?`<p class="span-all">Retiro: ${esc(data.settings.pickupAddress)}</p>`:`<label class="span-all">Código postal<input name="postal" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" value="${esc(orderForm.postal)}" placeholder="Ej.: 1425" ${checkout?'required':''}></label><p class="span-all muted">El cálculo se actualiza con un código postal de 4 dígitos.</p>`}
      ${checkout?`<label class="span-all">Medio de pago simulado<select name="payment" required>${choices.length?selectOptions(choices,orderForm.payment):'<option value="">Sin medios disponibles</option>'}</select></label>
      <label>Nombre de prueba<input name="name" required maxlength="80" value="${esc(orderForm.name||current?.name||'')}" placeholder="Ej.: Alex Demo"></label>
      <label>Correo de prueba<input type="email" name="email" required maxlength="120" value="${esc(orderForm.email||current?.email||'')}" placeholder="alex@example.test"></label>
      ${pickup?'':`<label class="span-all">Dirección de prueba<input name="address" required maxlength="140" value="${esc(orderForm.address)}" placeholder="Ej.: Calle Demo 123"></label>`}
      <p class="span-all muted">Usá datos ficticios. No se solicitan datos bancarios.</p>`:''}
      <dl class="totals span-all"><div><dt>Subtotal</dt><dd id="cart-subtotal">${money(t.subtotal)}</dd></div><div><dt>Envío simulado</dt><dd id="ship-estimate"></dd></div><div><dt>Descuento</dt><dd id="cart-discount">−${money(t.discount)}</dd></div><div><dt>Total</dt><dd id="cart-total"></dd></div></dl>
      <button class="button primary span-all" ${t.rows.every(r=>r.valid)&&options.length&&(!checkout||choices.length)?'':'disabled'}>${checkout?'Confirmar pedido simulado':'Continuar con la compra'}</button>
      ${checkout?'<button type="button" id="back-cart" class="text-button span-all">Volver al carrito</button>':''}</form>`}</div>`;
    updateEstimate();
  }
  function updateEstimate() {
    if(!$('ship-estimate')) return;
    const t=totals(R.read());
    $('ship-estimate').textContent=t.option?`${money(t.fee)} · ${t.option.detail}`:'Sin opciones';
    $('cart-total').textContent=money(t.total);
  }
  let creatingAccount=false;
  function renderAccount() {
    const data=R.read(), c=data.clients.find(x=>x.id===data.session);
    $('account-content').innerHTML=close()+`<div class="editor"><p class="eyebrow">CLIENTES DE DEMOSTRACIÓN</p>
      <h2 id="account-title">${c?'Mi cuenta':creatingAccount?'Crear cuenta de prueba':'Ingresar a mi cuenta'}</h2>
      ${c?`<p>${esc(c.name)} · ${esc(c.email)}</p><h3>Historial y seguimiento</h3>
        ${data.orders.filter(o=>o.client===c.id).map(o=>`<details class="order-track"><summary><strong>${esc(o.id)}</strong> · ${esc(o.status)} · ${money(o.total)}</summary>
          <p>${R.date(o.date)} · ${esc(o.shipping)} · ${esc(o.payment)}</p><ul>${o.items.map(i=>`<li>${esc(i.name)} (${esc(i.size)} · ${esc(i.color)}) × ${i.quantity}</li>`).join('')}</ul></details>`).join('')||'<p>Todavía no hay pedidos vinculados a esta cuenta.</p>'}
        <button class="button secondary" id="sign-out">Cerrar sesión</button>`:`
        <p>Usá un correo ficticio y un PIN de prueba. Para explorar un historial, ingresá con <strong>valentina@example.test</strong> y PIN <strong>1234</strong>.</p>
        <form id="account-form" class="form-grid">
        ${creatingAccount?'<label class="span-all">Nombre de prueba<input name="name" required maxlength="80"></label><label class="span-all">Teléfono de prueba (opcional)<input name="phone" type="tel" maxlength="40"></label>':''}
        <label class="span-all">Correo ficticio<input name="email" type="email" required maxlength="120" autocomplete="off"></label>
        <label class="span-all">PIN de 4 dígitos<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off"></label>
        <p class="span-all form-error" role="alert" id="account-error" hidden></p>
        <button class="button primary span-all">${creatingAccount?'Crear cuenta':'Ingresar'}</button>
        <button type="button" class="text-button span-all" id="account-toggle">${creatingAccount?'Ya tengo cuenta':'Registrarme para la demo'}</button></form>`}</div>`;
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b) return;
    const d=b.dataset;
    if('category' in d){state.category=d.category; catalogs();}
    if('collection' in d){state.collection=d.collection; catalogs();}
    if(d.product) showProduct(d.product);
    if(d.favorite) {
      const focus = document.activeElement===b;
      if(save(data=>{ data.favorites=data.favorites.includes(d.favorite)?data.favorites.filter(id=>id!==d.favorite):[...data.favorites,d.favorite]; })) {
        if(product.open) drawProduct();
        if(focus) (product.open?product:$('products')).querySelector(`[data-favorite="${CSS.escape(d.favorite)}"]`)?.focus();
      }
    }
    if('photo' in d) {view.photo=Number(d.photo); drawProduct(); product.querySelector(`[data-photo="${view.photo}"]`)?.focus();}
    if('remove' in d) { if(save(data=>data.cart.splice(Number(d.remove),1))) drawCart(); }
    switch(b.id) {
      case 'menu-button': {
        const open=b.getAttribute('aria-expanded')==='true';
        b.setAttribute('aria-expanded',String(!open)); $('navigation').classList.toggle('open',!open); break;
      }
      case 'search-button': $('sidebar').open=true; if($('catalogo').hidden) { R.toast('El catálogo está oculto.'); break; } $('catalogo').scrollIntoView(); $('search').focus({preventScroll:true}); break;
      case 'clear-filters': resetFilters(); catalogs(); break;
      case 'promo-button': resetFilters(); state.favorites=false; state.collection='offer'; catalogs(); $('catalogo').scrollIntoView(); break;
      case 'favorites-button':
        if($('catalogo').hidden) { R.toast('El catálogo está oculto.'); break; }
        state.favorites=!state.favorites; resetFilters(); catalogs(); $('catalogo').scrollIntoView(); break;
      case 'cart-button': checkout=false; orderDone=''; drawCart(); showDialog(cart); break;
      case 'back-cart': checkout=false; drawCart(); break;
      case 'apply-coupon': {
        orderForm.coupon=$('coupon-field').value.trim().toUpperCase();
        couponMessage=orderForm.coupon&&!R.activeCoupon(R.read(),orderForm.coupon)?'Cupón inválido o fuera de vigencia.':'';
        drawCart(); $('coupon-field').focus(); break;
      }
      case 'account-button': creatingAccount=false; renderAccount(); showDialog(account); break;
      case 'account-toggle': creatingAccount=!creatingAccount; renderAccount(); break;
      case 'sign-out': if(save(data=>{data.session='';})) {orderForm={shipping:'',payment:'',coupon:'',name:'',email:'',postal:'',address:''}; renderAccount();} break;
    }
  });
  $('navigation').addEventListener('click',e=>{if(e.target.closest('a')) { $('navigation').classList.remove('open'); $('menu-button').setAttribute('aria-expanded','false'); }});
  for(const id of [...fieldIds,'in-stock']) $(id).addEventListener('input',catalogs);
  document.addEventListener('input',e=>{
    const field=e.target;
    if(field.form?.id==='checkout-form'&&field.name) {
      orderForm[field.name]=field.value;
      if(field.name==='postal') updateEstimate();
    }
  });
  document.addEventListener('change',e=>{
    const el=e.target;
    if(el.id==='product-size'||el.id==='product-color') {
      if(el.id==='product-size') {
        view.size=el.value;
        const options=R.read().products.find(p=>p.id===view.id)?.variants.filter(v=>v.size===view.size)||[];
        view.color=(options.find(v=>v.stock&&v.color===view.color)||options.find(v=>v.stock)||options[0])?.color;
      } else view.color=el.value;
      drawProduct(); $(el.id)?.focus();
    }
    if(el.name==='shipping'&&el.form?.id==='checkout-form') {drawCart(); cart.querySelector('[name="shipping"]')?.focus();}
    if('quantity' in el.dataset) {
      const qty=Math.floor(Number(el.value));
      if(save(data=>{
        const line=data.cart[Number(el.dataset.quantity)];
        if(!line) throw new Error('El carrito se actualizó.');
        const v=R.variant(data.products.find(p=>p.id===line.id),line.size,line.color);
        if(!v?.stock) throw new Error('Esta variante ya no tiene stock.');
        line.quantity=Math.min(v.stock,Math.max(1,qty||1));
      })) {
        const data=R.read(), totalsNow=totals(data), row=totalsNow.rows[Number(el.dataset.quantity)];
        const item=el.closest('.cart-row');
        el.value=row.line.quantity;
        item.querySelector('[data-line-total]').textContent=money(row.price*row.line.quantity);
        item.querySelector('[data-line-warning]').hidden=row.valid;
        $('cart-subtotal').textContent=money(totalsNow.subtotal);
        $('cart-discount').textContent='−'+money(totalsNow.discount);
        const paymentAvailable=data.settings.payments.some(id=>id!=='pickup'||totalsNow.option?.id==='pickup');
        $('checkout-form').querySelector('button.primary').disabled=!totalsNow.option||!totalsNow.rows.every(r=>r.valid)||(checkout&&!paymentAvailable);
        updateEstimate();
      }
    }
  });
  document.addEventListener('submit',e=>{
    const form=e.target;
    if(form.id==='variant-form') {
      e.preventDefault(); const qty=Number($('product-qty').value);
      if(save(data=>{
        const p=data.products.find(p=>p.id===view.id);
        const incoming={id:view.id,size:view.size,color:view.color,quantity:qty};
        const existing=data.cart.find(l=>R.same(l,incoming));
        const stock=R.variant(p,view.size,view.color)?.stock||0;
        if(!R.available(data,p)||!Number.isInteger(qty)||qty<1||stock<qty+(existing?.quantity||0)) throw new Error('No hay stock suficiente para esta cantidad.');
        if(existing) existing.quantity+=qty; else data.cart.push(incoming);
      })) {product.close(); R.toast('Producto agregado al carrito.'); $('cart-button').focus();}
    }
    if(form.id==='checkout-form') {
      e.preventDefault();
      if(!checkout) { checkout=true; drawCart(); cart.querySelector('[name="name"]')?.focus(); return; }
      Object.assign(orderForm,Object.fromEntries(new FormData(form)));
      if(save(data=>{
        const t=totals(data);
        if(!t.rows.length||!t.rows.every(r=>r.valid)) throw new Error('Revisá las cantidades del carrito antes de confirmar.');
        if(!t.option||!data.settings.payments.includes(orderForm.payment)||(orderForm.payment==='pickup'&&t.option.id!=='pickup')) throw new Error('Revisá las opciones de envío y pago.');
        if(!orderForm.name.trim()) throw new Error('Ingresá un nombre de prueba.');
        if(t.option.id!=='pickup'&&(!/^\d{4}$/.test(orderForm.postal)||!orderForm.address.trim())) throw new Error('Ingresá una dirección y un código postal válidos.');
        const id='RG-'+data.nextOrder++;
        const items=t.rows.map(({line,p,v,price})=>{v.stock-=line.quantity;return {...line,name:p.name,price};});
        data.orders.unshift({id,date:new Date().toISOString(),client:data.session,customer:orderForm.name.trim(),email:orderForm.email,postal:orderForm.postal,address:t.option.id==='pickup'?'':orderForm.address,status:'Pendiente',items,shipping:t.option.name,shippingCost:t.fee,payment:R.payments[orderForm.payment],coupon:t.coupon?.code||'',discount:t.discount,total:t.total});
        data.cart=[];
        orderDone=id;
      })) {orderForm={shipping:'',payment:'',coupon:'',name:'',email:'',postal:'',address:''}; couponMessage=''; drawCart();}
    }
    if(form.id==='account-form') {
      e.preventDefault();
      const values=Object.fromEntries(new FormData(form));
      const email=values.email.trim().toLowerCase();
      try {
        R.mutate(data=>{
          const existing=data.clients.find(c=>c.email===email);
          if(creatingAccount) {
            if(existing) throw new Error('Ese correo ficticio ya está registrado.');
            if(!values.name.trim()) throw new Error('Ingresá un nombre de prueba.');
            const client={...values,name:values.name.trim(),email,id:R.uid()};
            data.clients.push(client); data.session=client.id;
          } else {
            if(!existing||existing.pin!==values.pin) throw new Error('El correo o el PIN de prueba son incorrectos.');
            data.session=existing.id;
          }
        });
        refresh(); renderAccount();
      } catch(error) {const msg=$('account-error'); msg.hidden=false; msg.textContent=error.message;}
    }
  });
  const mobile=matchMedia('(max-width: 740px)');
  const syncSidebar=()=>{$('sidebar').open=!mobile.matches;};
  mobile.addEventListener('change',syncSidebar);
  syncSidebar();
  window.addEventListener('storage',e=>{
    if(e.key!==R.key&&e.key!==null) return;
    refresh();
    if(cart.open) drawCart();
    if(product.open) drawProduct();
    if(account.open) renderAccount();
  });
  document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement&&!e.target.src.endsWith(fallback)) e.target.src=fallback;},true);
  refresh();
})();




