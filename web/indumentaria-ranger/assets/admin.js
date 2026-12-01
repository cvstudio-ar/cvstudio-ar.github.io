(() => {
  'use strict';
  const R=window.Ranger;
  const {esc,money,picture,icon}=R;
  const main=document.getElementById('admin-main');
  const modal=document.getElementById('admin-dialog');
  const body=document.getElementById('admin-dialog-content');
  const pages={resumen:'Inicio',productos:'Productos',categorias:'Categorías',pedidos:'Pedidos',clientes:'Clientes',promociones:'Promociones',contenido:'Personalización web',configuracion:'Configuración comercial'};
  const filters={status:'',from:'',to:'',products:''};
  let editor=null, pendingUpload=false;
  const title=(heading,copy,action='')=>`<div class="admin-heading"><div><p class="eyebrow">PANEL DE DEMOSTRACIÓN</p><h1>${heading}</h1><p>${copy}</p></div>${action}</div>`;
  const btn=(name,label,id='',style='secondary')=>`<button type="button" class="button ${style}" data-action="${name}" data-id="${esc(id)}">${label}</button>`;
  const input=(name,label,value='',attrs='')=>`<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
  const textarea=(name,label,value='',attrs='')=>`<label class="span-all">${label}<textarea name="${name}" rows="3" ${attrs}>${esc(value)}</textarea></label>`;
  const check=(name,label,value)=>`<label class="check-line"><input name="${name}" type="checkbox" ${value?'checked':''}> ${label}</label>`;
  const select=(name,label,options,value,attrs='')=>`<label>${label}<select name="${name}" ${attrs}>${options.map(([key,text])=>`<option value="${esc(key)}" ${key===value?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
  const empty=message=>`<p class="empty">${message}</p>`;
  const rowImage=(src)=>`<img class="row-image" src="${picture(src)}" alt="" width="48" height="48">`;
  const price=p=>money(R.net(p));
  const pane=(heading,content)=>`<section class="admin-card"><h2>${heading}</h2>${content}</section>`;
  const submit=label=>`<button class="button primary" type="submit">${label}</button>`;
  const table=(heads,rows)=>rows.length?`<div class="table-scroll" tabindex="0" role="region" aria-label="Tabla de datos"><table><thead><tr>${heads.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>{let column=0;return row.replace(/<td>/g,()=>`<td data-label="${esc(heads[column++])}">`);}).join('')}</tbody></table></div>`:empty('No hay registros para mostrar.');
  const statusPill=value=>`<span class="status-pill ${R.norm(value)}">${esc(value)}</span>`;
  const at=()=>location.hash.slice(1) in pages?location.hash.slice(1):'resumen';
  function write(fn,message='Cambios guardados.') {
    try {R.mutate(fn); render(); if(message) R.toast(message); return true;}
    catch(error) {
      const field=modal.open?body.querySelector('.form-error'):main.querySelector('.form-error');
      if(field) {field.textContent=error.message;field.hidden=false;}
      R.toast(error.message); return false;
    }
  }
  function overview(data) {
    const orders=data.orders.filter(o=>o.status!=='Cancelado');
    const gross=orders.reduce((a,o)=>a+o.total,0);
    const stock=data.products.filter(p=>R.available(data,p)&&R.sumStock(p)>0).length;
    const alerts=data.products.flatMap(p=>p.variants.filter(v=>v.stock<=2).map(v=>({p,v})));
    const groups=orders.reduce((m,o)=>{
      const month=new Intl.DateTimeFormat('es-AR',{month:'short',year:'numeric',timeZone:'America/Argentina/Buenos_Aires'}).format(new Date(o.date));
      m.set(month,(m.get(month)||0)+o.total); return m;
    },new Map());
    const max=Math.max(1,...groups.values());
    return title('Inicio','Resumen de ventas y actividad de la demostración.')+
      `<div class="stats">${[['Ventas simuladas',money(gross),'chart'],['Pedidos',data.orders.length,'bag'],['Productos disponibles',stock,'layers'],['Variantes con stock bajo',alerts.length,'tag']].map(([name,value,i])=>`<article class="admin-card"><span>${icon(i)}</span><p>${name}</p><strong>${value}</strong></article>`).join('')}</div>`+
      `<div class="admin-two">${pane('Ventas por mes',groups.size?`<div class="chart">${[...groups].reverse().map(([month,n])=>`<div><span>${esc(month)}</span><div class="bar-track"><i style="--bar:${Math.round(n/max*100)}%"></i></div><strong>${money(n)}</strong></div>`).join('')}</div>`:empty('Aún no hay ventas simuladas.'))}
      ${pane('Pedidos por estado',`<div class="plain-list">${R.statuses.map(s=>`<div>${statusPill(s)}<strong>${data.orders.filter(o=>o.status===s).length}</strong></div>`).join('')}</div>`)}</div>`+
      pane('Alertas de stock',table(['Producto','Variante','Stock'],alerts.map(({p,v})=>`<tr><td>${esc(p.name)}</td><td>${esc(v.size)} · ${esc(v.color)}</td><td>${v.stock}</td></tr>`)));
  }
  function products(data) {
    const rows=data.products.filter(p=>R.norm(p.name).includes(R.norm(filters.products))).map(p=>{
      const category=data.categories.find(c=>c.id===p.category);
      return `<tr><td><div class="image-cell">${rowImage(p.image)}<div><strong>${esc(p.name)}</strong><small>${esc(category?.name||'Sin categoría')}</small></div></div></td><td>${price(p)}${p.discount?` <small>−${p.discount}%</small>`:''}</td><td>${R.sumStock(p)}</td><td>${statusPill(p.hidden?'Oculto':category?.visible?'Visible':'Categoría oculta')}${p.featured?' <small>Destacado</small>':''}</td><td><div class="row-actions">${btn('edit-product','Editar',p.id)}${btn('clone-product','Duplicar',p.id)}${btn('hide-product',p.hidden?'Mostrar':'Ocultar',p.id)}${btn('delete-product','Eliminar',p.id,'danger')}</div></td></tr>`;
    });
    return title('Productos','Administrá el catálogo, las fotos, los precios y el stock por variante.',btn('new-product','Nuevo producto','','primary'))+
      `<section class="admin-card"><div class="compact-filter">${input('products-filter','Buscar productos',filters.products,'id="products-filter" type="search" placeholder="Nombre del producto"')}</div>${table(['Producto','Precio','Stock','Visibilidad','Acciones'],rows)}</section>`;
  }
  function categories(data) {
    return title('Categorías','Ordená las categorías tal como aparecen en los filtros de la tienda.',btn('new-category','Nueva categoría','','primary'))+
      pane('Categorías del catálogo',table(['Categoría','Productos','Visibilidad','Orden','Acciones'],data.categories.map((c,index)=>`<tr><td><div class="image-cell">${rowImage(c.image)}<strong>${esc(c.name)}</strong></div></td><td>${data.products.filter(p=>p.category===c.id).length}</td><td>${statusPill(c.visible?'Visible':'Oculta')}</td><td><div class="row-actions">${index?btn('move-category-up','Subir',c.id):''}${index<data.categories.length-1?btn('move-category-down','Bajar',c.id):''}</div></td><td><div class="row-actions">${btn('edit-category','Editar',c.id)}${btn('delete-category','Eliminar',c.id,'danger')}</div></td></tr>`)));
  }
  function orders(data) {
    const formatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'});
    const list=data.orders.filter(o=>{
      const day=formatter.format(new Date(o.date));
      return (!filters.status||o.status===filters.status)&&(!filters.from||day>=filters.from)&&(!filters.to||day<=filters.to);
    });
    return title('Pedidos','Consultá los pedidos simulados y actualizá su seguimiento.')+
      `<section class="admin-card"><div class="compact-filter">${select('status','Estado',[['','Todos'],...R.statuses.map(s=>[s,s])],filters.status,'data-filter="status"')}${input('from','Desde',filters.from,'type="date" data-filter="from"')}${input('to','Hasta',filters.to,'type="date" data-filter="to"')}${btn('clear-orders','Limpiar filtros')}</div>
      ${table(['Pedido','Fecha','Cliente','Estado','Total','Detalle'],list.map(o=>`<tr><td><strong>${esc(o.id)}</strong></td><td>${R.date(o.date)}</td><td>${esc(o.customer)}</td><td>${statusPill(o.status)}</td><td>${money(o.total)}</td><td>${btn('order','Ver pedido',o.id)}</td></tr>`))}</section>`;
  }
  function clients(data) {
    return title('Clientes','Cuentas ficticias y compras vinculadas.',btn('new-client','Nuevo cliente','','primary'))+
      pane('Clientes registrados',table(['Nombre','Correo de prueba','Teléfono','Pedidos','Detalle'],data.clients.map(c=>`<tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.email)}</td><td>${esc(c.phone||'—')}</td><td>${data.orders.filter(o=>o.client===c.id).length}</td><td>${btn('client','Ver historial',c.id)}</td></tr>`)));
  }
  function promotions(data) {
    return title('Promociones','Configurá cupones con fechas de vigencia y administrá descuentos del catálogo.',btn('new-coupon','Nuevo cupón','','primary'))+
      pane('Cupones',table(['Código','Descuento','Vigencia','Estado','Acciones'],data.coupons.map(c=>`<tr><td><strong>${esc(c.code)}</strong></td><td>${c.discount}%</td><td>${esc(c.start||'Sin inicio')} · ${esc(c.end||'Sin vencimiento')}</td><td>${statusPill(R.activeCoupon(data,c.code)?'Activo':c.active?'Fuera de vigencia':'Inactivo')}</td><td><div class="row-actions">${btn('edit-coupon','Editar',c.id)}${btn('delete-coupon','Eliminar',c.id,'danger')}</div></td></tr>`)))+
      pane('Ofertas de productos',table(['Producto','Descuento','Precio actual','Acciones'],data.products.map(p=>`<tr><td>${esc(p.name)}</td><td>${p.discount}%</td><td>${price(p)}</td><td>${btn('discount','Editar descuento',p.id)}</td></tr>`)));
  }
  const upload=(slot,label,src='',multiple=false)=>`<div class="upload span-all"><div class="upload-preview" data-preview="${slot}">${src?rowImage(src):''}</div><label>${label}<input type="file" accept="image/png,image/jpeg,image/webp" data-upload="${slot}" ${multiple?'multiple':''}></label></div>`;
  const form=(id,fields,label='Guardar cambios')=>`<form id="${id}" class="form-grid">${fields}<p class="form-error span-all" role="alert" hidden></p><div class="span-all form-actions">${submit(label)}</div></form>`;
  const offerDates=p=>input('offerStart','Oferta desde',p.offerStart||'','type="date"')+input('offerEnd','Oferta hasta',p.offerEnd||'','type="date"');
  const validateDates=(start,end)=>{if(start&&end&&start>end)throw new Error('El vencimiento debe ser igual o posterior al inicio.');};
  const required='required maxlength="100"';
  function content(data) {
    const {content:c,settings:s}=data;
    return title('Personalización web','Editá la identidad, la portada, las promociones y la distribución de la tienda.')+
      pane('Identidad y portada',form('content-form',
      input('name','Nombre comercial',s.name,required)+input('banner','Texto de la barra superior',c.banner,required)+
      upload('logo','Logo (PNG o WebP con transparencia)',s.logo)+upload('hero','Fotografía de portada',c.image)+
      input('kicker','Antetítulo',c.kicker,required)+input('button','Botón de portada',c.button,required)+textarea('title','Título de portada',c.title,'required maxlength="100"')+textarea('copy','Descripción de portada',c.copy,'required maxlength="240"')+
      input('accent','Color de acento',s.accent,'type="color"')+input('background','Color de fondo',s.background,'type="color"')+input('surface','Color de paneles',s.surface,'type="color"')+
      '<h3 class="span-all">Banner promocional</h3>'+input('promoTitle','Título del banner',c.promoTitle,required)+input('promoButton','Botón del banner',c.promoButton,required)+textarea('promoCopy','Descripción del banner',c.promoCopy,'required maxlength="240"')+textarea('footer','Texto del pie de página',c.footer,'required maxlength="250"')))+
      pane('Secciones de la tienda',`<div class="plain-list">${c.sections.map((section,i)=>`<div><strong>${({portada:'Portada',beneficios:'Información de compra',catalogo:'Catálogo',promocion:'Banner promocional',preguntas:'Preguntas frecuentes'})[section.id]}</strong><div class="row-actions">${btn('toggle-section',section.visible?'Ocultar':'Mostrar',section.id)}${i?btn('section-up','Subir',section.id):''}${i<c.sections.length-1?btn('section-down','Bajar',section.id):''}</div></div>`).join('')}</div>`)+
      pane('Contacto y redes',contactForm(s));
  }
  function contactForm(s) {
    return form('contact-form',input('city','Ciudad y provincia',s.city,'maxlength="100"')+input('email','Correo comercial',s.email,'type="email" maxlength="120"')+input('phone','Teléfono comercial',s.phone,'type="tel" maxlength="40"')+input('whatsapp','WhatsApp con código de país',s.whatsapp,'type="tel" maxlength="40" placeholder="+54 9 …"')+input('instagram','URL de Instagram',s.instagram,'type="url" placeholder="https://…"')+input('facebook','URL de Facebook',s.facebook,'type="url" placeholder="https://…"')+textarea('whatsappMessage','Mensaje inicial de WhatsApp',s.whatsappMessage,'maxlength="180"'));
  }
  function settings(data) {
    const s=data.settings;
    return title('Configuración comercial','Configurá cómo compran, pagan y reciben sus pedidos los clientes de la demo.')+
      pane('Pagos y entregas',form('commerce-form',
        '<h3 class="span-all">Medios de pago simulados</h3>'+Object.entries(R.payments).map(([key,label])=>check('payment-'+key,label,s.payments.includes(key))).join('')+
        '<h3 class="span-all">Modalidades de entrega</h3>'+s.shipping.map(o=>`<fieldset class="span-all form-grid"><legend>${esc(R.shipping[o.id]?.name||o.id)}</legend>${check('ship-active-'+o.id,'Habilitada',o.active)}${input('ship-name-'+o.id,'Nombre visible',o.name,required)}
        ${o.id==='pickup'?'':input('ship-cost-'+o.id,'Costo en ARS',o.cost,'type="number" min="0" max="99999999" required')+input('ship-detail-'+o.id,'Plazo',o.detail,required)}</fieldset>`).join('')+
        input('remoteFee','Recargo simulado para CP desde 3000',s.remoteFee,'type="number" min="0" max="99999999" required')+input('pickupAddress','Dirección de retiro',s.pickupAddress,required)+textarea('policy','Políticas comerciales',s.policy,'required maxlength="1800"')))+
      pane('Datos del negocio',contactForm(s))+
      pane('Restablecer demostración','<p>Recupera los productos, clientes, pedidos y ajustes originales en este navegador.</p>'+btn('reset','Restablecer datos','','danger'));
  }
  const renderers={resumen:overview,productos:products,categorias:categories,pedidos:orders,clientes:clients,promociones:promotions,contenido:content,configuracion:settings};
  function render() {
    const data=R.read(), page=at();
    R.brand(data.settings);
    document.querySelectorAll('[data-page]').forEach(a=>{if(a.dataset.page===page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
    main.innerHTML=renderers[page](data);
  }
  const open=(name,html,model=null)=>{
    editor=model;
    body.innerHTML=`<form method="dialog"><button class="icon-button close-button" aria-label="Cerrar">${icon('close')}</button></form><div class="editor"><h2 id="editor-title">${name}</h2>${html}</div>`;
    if(!modal.open) modal.showModal();
  };
  function variantRow(v) {
    return `<div class="variant-row">${input('size','Talle',v.size,'required maxlength="30"')}${input('color','Color',v.color,'required maxlength="30"')}${input('stock','Stock',v.stock,'type="number" min="0" max="99999" required')}${btn('remove-variant','Quitar','','danger')}</div>`;
  }
  const photosMarkup=photos=>photos.map((src,i)=>`<div>${rowImage(src)}${btn('remove-photo','Quitar',i,'danger')}</div>`).join('');
  function editProduct(data,id) {
    if(!data.categories.length) {R.toast('Creá una categoría antes de agregar productos.'); return;}
    const p=data.products.find(x=>x.id===id)||{name:'',category:data.categories[0].id,price:0,description:'',discount:0,variants:[{size:'Único',color:'Oliva',stock:0}],gallery:[]};
    open(id?'Editar producto':'Nuevo producto',form('product-form',
      input('name','Nombre',p.name,required)+select('category','Categoría',data.categories.map(c=>[c.id,c.name]),p.category,'required')+
      input('price','Precio en ARS',p.price,'type="number" min="1" max="99999999" required')+input('discount','Descuento (%)',p.discount,'type="number" min="0" max="100" required')+offerDates(p)+
      textarea('description','Descripción',p.description,'required maxlength="600"')+upload('primary','Foto principal',p.image)+upload('gallery','Agregar fotos a la galería','',true)+
      `<div class="gallery-editor span-all">${photosMarkup(p.gallery)}</div><div class="span-all"><h3>Stock por variante</h3><div id="variant-rows">${p.variants.map(variantRow).join('')}</div>${btn('add-variant','Agregar variante')}</div>`+
      check('featured','Destacado',p.featured)+check('newItem','Novedad',p.newItem)+check('hidden','Ocultar en tienda',p.hidden)),{id,image:p.image,gallery:[...p.gallery]});
  }
  function editCategory(data,id) {
    const c=data.categories.find(x=>x.id===id)||{name:'',visible:true};
    open(id?'Editar categoría':'Nueva categoría',form('category-form',input('name','Nombre',c.name,required)+check('visible','Mostrar en tienda',c.visible)+upload('category','Imagen de categoría',c.image)),{id,image:c.image});
  }
  function editCoupon(data,id) {
    const c=data.coupons.find(x=>x.id===id)||{code:'',discount:10,start:'',end:'',active:true};
    open(id?'Editar cupón':'Nuevo cupón',form('coupon-form',
      input('code','Código',c.code,'required maxlength="30" pattern="[A-Za-z0-9\\-]{3,30}"')+input('discount','Descuento (%)',c.discount,'type="number" min="1" max="100" required')+
      input('start','Desde',c.start,'type="date"')+input('end','Hasta',c.end,'type="date"')+check('active','Habilitado',c.active)),{id});
  }
  function orderDetail(data,id) {
    const o=data.orders.find(x=>x.id===id), c=data.clients.find(x=>x.id===o.client);
    open('Pedido '+esc(o.id),`<p>${R.date(o.date)} · Pedido simulado</p><dl class="order-details">
      ${[['Cliente',o.customer],['Correo',o.email||c?.email],['Teléfono',c?.phone],['Dirección',o.address],['Código postal',o.postal],['Entrega',o.shipping],['Costo de envío',money(o.shippingCost)],['Pago simulado',o.payment],['Cupón',o.coupon],['Descuento',money(o.discount||0)],['Total',money(o.total)]].filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${table(['Artículo','Variante','Cantidad','Subtotal'],o.items.map(i=>`<tr><td>${esc(i.name)}</td><td>${esc(i.size)} · ${esc(i.color)}</td><td>${i.quantity}</td><td>${money(i.quantity*i.price)}</td></tr>`))}
      ${form('order-form',select('status','Estado',R.statuses.map(s=>[s,s]),o.status),'Actualizar estado')}`,{id});
  }
  function clientDetail(data,id) {
    const c=data.clients.find(x=>x.id===id);
    open('Cliente de prueba',`<h3>${esc(c.name)}</h3><p>${esc(c.email)}${c.phone?' · '+esc(c.phone):''}</p><h3>Historial de compras</h3>
      ${table(['Pedido','Fecha','Estado','Total','Detalle'],data.orders.filter(o=>o.client===id).map(o=>`<tr><td>${esc(o.id)}</td><td>${R.date(o.date)}</td><td>${statusPill(o.status)}</td><td>${money(o.total)}</td><td>${btn('order','Ver pedido',o.id)}</td></tr>`))}`);
  }
  function ask(heading,message,callback,label='Confirmar') {
    open(heading,`<p>${esc(message)}</p>${form('confirm-form','',label)}`,{callback});
  }
  function amend(list,id,delta) {
    const i=list.findIndex(p=>p.id===id);
    if(i<0||!list[i+delta]) return;
    [list[i],list[i+delta]]=[list[i+delta],list[i]];
  }
  let uploads={};
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-action]'); if(!b||pendingUpload) return;
    const {action,id}=b.dataset, data=R.read();
    switch(action) {
      case 'new-product': editProduct(data); break;
      case 'edit-product': editProduct(data,id); break;
      case 'clone-product': write(d=>{const p=structuredClone(d.products.find(x=>x.id===id));d.products.push({...p,id:R.uid(),name:p.name+' (copia)',hidden:true});},'Producto duplicado y oculto.'); break;
      case 'hide-product': write(d=>{const p=d.products.find(x=>x.id===id);p.hidden=!p.hidden;}); break;
      case 'delete-product': ask('Eliminar producto','El producto se quitará del catálogo y del carrito. Los pedidos anteriores conservarán el detalle.',d=>{d.products=d.products.filter(x=>x.id!==id);d.cart=d.cart.filter(x=>x.id!==id);d.favorites=d.favorites.filter(x=>x!==id);},'Eliminar producto'); break;
      case 'add-variant': body.querySelector('#variant-rows').insertAdjacentHTML('beforeend',variantRow({size:'',color:'',stock:0})); body.querySelector('.variant-row:last-child input').focus(); break;
      case 'remove-variant': if(body.querySelectorAll('.variant-row').length>1)b.closest('.variant-row').remove();else R.toast('El producto necesita al menos una variante.');break;
      case 'remove-photo': editor.gallery.splice(Number(id),1);body.querySelector('.gallery-editor').innerHTML=photosMarkup(editor.gallery);break;
      case 'new-category': editCategory(data); break;
      case 'edit-category': editCategory(data,id); break;
      case 'move-category-up': case 'move-category-down': write(d=>amend(d.categories,id,action.endsWith('up')?-1:1)); break;
      case 'delete-category':
        if(data.products.some(p=>p.category===id)) {
          const others=data.categories.filter(c=>c.id!==id);
          if(!others.length) {R.toast('Creá otra categoría para reasignar sus productos.'); break;}
          open('Eliminar categoría',form('delete-category-form',select('target','Mover sus productos a',others.map(c=>[c.id,c.name]),others[0].id),'Mover y eliminar'),{id});
        } else ask('Eliminar categoría','La categoría dejará de aparecer en el catálogo.',d=>{d.categories=d.categories.filter(c=>c.id!==id);},'Eliminar categoría');
        break;
      case 'order': orderDetail(data,id); break;
      case 'clear-orders': Object.assign(filters,{status:'',from:'',to:''});render();break;
      case 'client': clientDetail(data,id); break;
      case 'new-client': open('Nuevo cliente de prueba',form('client-form',input('name','Nombre','',required)+input('email','Correo ficticio','','type="email" required maxlength="120"')+input('phone','Teléfono de prueba','','type="tel" maxlength="40"')+input('pin','PIN de 4 dígitos','','inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required'),'Registrar cliente'));break;
      case 'new-coupon': editCoupon(data);break;
      case 'edit-coupon': editCoupon(data,id);break;
      case 'delete-coupon': ask('Eliminar cupón','El código dejará de aplicarse a nuevas compras.',d=>{d.coupons=d.coupons.filter(c=>c.id!==id);},'Eliminar cupón');break;
      case 'discount': {const p=data.products.find(p=>p.id===id);open('Editar descuento',form('discount-form',input('discount','Descuento (%)',p.discount,'type="number" min="0" max="100" required')+offerDates(p)),{id});break;}
      case 'toggle-section': write(d=>{const s=d.content.sections.find(x=>x.id===id);s.visible=!s.visible;});break;
      case 'section-up': case 'section-down': write(d=>amend(d.content.sections,id,action.endsWith('up')?-1:1));break;
      case 'reset': ask('Restablecer demostración','Esta acción borra las modificaciones y las compras realizadas durante las pruebas de este navegador.',d=>Object.assign(d,structuredClone(R.originals)),'Restablecer datos');break;
    }
  });
  const put=(list,item)=>{const i=list.findIndex(v=>v.id===item.id);if(i<0)list.push(item);else list[i]=item;};
  const nonempty=(value,label)=>{if(!value?.trim())throw new Error('Completá '+label+'.');return value.trim();};
  document.addEventListener('submit',e=>{
    const f=e.target;
    if(!f.id) return;
    e.preventDefault();
    if(pendingUpload) {R.toast('Esperá a que termine la carga de la imagen.');return;}
    const raw=Object.fromEntries(new FormData(f));
    const values=Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,v.trim()]));
    const id=editor?.id;
    if(write(data=>{
      switch(f.id) {
        case 'product-form': {
          const variants=[...f.querySelectorAll('.variant-row')].map(row=>({
            size:nonempty(row.querySelector('[name="size"]').value,'el talle'),
            color:nonempty(row.querySelector('[name="color"]').value,'el color'),
            stock:Number(row.querySelector('[name="stock"]').value)
          }));
          if(new Set(variants.map(v=>JSON.stringify([R.norm(v.size),R.norm(v.color)]))).size!==variants.length) throw new Error('Cada combinación de talle y color debe ser única.');
          if(!data.categories.some(c=>c.id===values.category)) throw new Error('Elegí una categoría vigente.');
          const product={id:id||R.uid(),name:nonempty(values.name,'el nombre'),category:values.category,description:nonempty(values.description,'la descripción'),price:Number(values.price),discount:Number(values.discount),offerStart:values.offerStart,offerEnd:values.offerEnd,variants,image:editor.image||'assets/mark.svg',gallery:editor.gallery,featured:!!raw.featured,newItem:!!raw.newItem,hidden:!!raw.hidden};
          validateDates(product.offerStart,product.offerEnd);
          put(data.products,product);break;
        }
        case 'category-form': {
          const name=nonempty(values.name,'el nombre');
          if(data.categories.some(c=>R.norm(c.name)===R.norm(name)&&c.id!==id))throw new Error('Ya hay una categoría con ese nombre.');
          put(data.categories,{id:id||R.uid(),name,visible:!!raw.visible,image:editor.image||''});break;
        }
        case 'delete-category-form':
          if(!data.categories.some(c=>c.id===values.target&&c.id!==id))throw new Error('Elegí una categoría vigente.');
          data.products.forEach(p=>{if(p.category===id)p.category=values.target;});data.categories=data.categories.filter(c=>c.id!==id);break;
        case 'coupon-form': {
          const code=values.code.toUpperCase();
          if(data.coupons.some(c=>c.code===code&&c.id!==id))throw new Error('Ese cupón ya existe.');
          if(values.start&&values.end&&values.start>values.end)throw new Error('El vencimiento debe ser igual o posterior al inicio.');
          put(data.coupons,{...values,id:id||R.uid(),code,discount:Number(values.discount),active:!!raw.active});break;
        }
        case 'client-form':
          values.email=values.email.toLowerCase();
          if(data.clients.some(c=>c.email===values.email))throw new Error('Ese correo ficticio ya está registrado.');
          data.clients.push({...values,name:nonempty(values.name,'el nombre'),id:R.uid()});break;
        case 'order-form': data.orders.find(o=>o.id===id).status=values.status;break;
        case 'discount-form': validateDates(values.offerStart,values.offerEnd);Object.assign(data.products.find(p=>p.id===id),{discount:Number(values.discount),offerStart:values.offerStart,offerEnd:values.offerEnd});break;
        case 'confirm-form': editor.callback(data);break;
        case 'content-form': {
          const {name,accent,background,surface,...copy}=values;
          Object.assign(data.settings,{name:nonempty(name,'el nombre comercial'),accent,background,surface});
          Object.assign(data.content,copy,{title:nonempty(copy.title,'el título')});
          if(uploads.logo)data.settings.logo=uploads.logo;
          if(uploads.hero)data.content.image=uploads.hero;
          break;
        }
        case 'contact-form':
          for(const key of ['instagram','facebook']) if(values[key]&&!/^https:\/\/[^\s]+$/i.test(values[key])) throw new Error('Las redes sociales deben usar enlaces HTTPS.');
          if(values.whatsapp&&!/^[1-9]\d{7,14}$/.test(values.whatsapp.replace(/\D/g,''))) throw new Error('Ingresá un número de WhatsApp con código de país.');
          Object.assign(data.settings,values);break;
        case 'commerce-form':
          data.settings.payments=Object.keys(R.payments).filter(k=>raw['payment-'+k]);
          data.settings.shipping=data.settings.shipping.map(o=>({...o,active:!!raw['ship-active-'+o.id],name:nonempty(values['ship-name-'+o.id],'el nombre de la modalidad'),cost:o.id==='pickup'?0:Number(values['ship-cost-'+o.id]),detail:o.id==='pickup'?values.pickupAddress:nonempty(values['ship-detail-'+o.id],'el plazo')}));
          Object.assign(data.settings,{remoteFee:Number(values.remoteFee),pickupAddress:nonempty(values.pickupAddress,'la dirección de retiro'),policy:nonempty(values.policy,'las políticas comerciales')});break;
      }
    })) {if(f.id==='content-form')uploads={};if(modal.open&&modal.contains(f))modal.close();}
  });
  async function encodeImage(file,slot) {
    if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>12*1024*1024)throw new Error('Elegí una imagen JPG, PNG o WebP de hasta 12 MB.');
    const source=await createImageBitmap(file);
    try{
      const longest=slot==='hero'?1440:slot==='logo'?480:slot==='category'?260:760;
      const scale=Math.min(1,longest/Math.max(source.width,source.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(source.width*scale));canvas.height=Math.max(1,Math.round(source.height*scale));
      canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/webp',0.8);
    } finally {source.close();}
  }
  document.addEventListener('change',async e=>{
    const field=e.target;
    if(field.dataset.filter) {
      const key=field.dataset.filter;filters[key]=field.value;render();main.querySelector(`[data-filter="${key}"]`)?.focus();return;
    }
    const slot=field.dataset.upload;
    if(!slot||!field.files.length||pendingUpload)return;
    const currentEditor=editor;
    pendingUpload=true;
    try {
      const files=[...field.files];
      if(slot==='gallery'&&editor.gallery.length+files.length>6)throw new Error('La galería admite hasta seis fotos adicionales.');
      const results=await Promise.all(files.map(file=>encodeImage(file,slot)));
      if(!field.isConnected||editor!==currentEditor)return;
      if(slot==='gallery'){editor.gallery.push(...results);body.querySelector('.gallery-editor').innerHTML=photosMarkup(editor.gallery);}
      else {
        if(slot==='primary'||slot==='category')editor.image=results[0];else uploads[slot]=results[0];
        field.closest('.upload').querySelector('.upload-preview').innerHTML=rowImage(results[0]);
      }
      R.toast('Imagen preparada. Guardá los cambios para aplicarla.');
    } catch(error){R.toast(error.message||'No se pudo abrir la imagen.');}
    finally{pendingUpload=false;field.value='';}
  });
  document.addEventListener('input',e=>{
    if(e.target.id!=='products-filter')return;
    filters.products=e.target.value;
    const updated=document.createElement('div');
    updated.innerHTML=products(R.read());
    const current=main.querySelector('.table-scroll,.empty');
    current?.replaceWith(updated.querySelector('.table-scroll,.empty'));
  });
  modal.addEventListener('close',()=>{if(!modal.open)editor=null;});
  window.addEventListener('hashchange',()=>{uploads={};render();main.focus({preventScroll:true});});
  window.addEventListener('storage',e=>{
    if(e.key!==R.key&&e.key!==null)return;
    const currentForm=document.activeElement?.closest('form');
    if(at()==='contenido'||at()==='configuracion') {if(currentForm&&main.contains(currentForm))return;}
    render();
  });
  render();
})();



