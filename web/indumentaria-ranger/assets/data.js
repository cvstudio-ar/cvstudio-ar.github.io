(() => {
  'use strict';
  const key = 'indumentaria-ranger-demo-v1';
  const categories = [
    ['indumentaria','Indumentaria'], ['uniformes','Uniformes'], ['pantalones','Pantalones'],
    ['remeras','Remeras'], ['camperas','Camperas'], ['calzado','Calzado'],
    ['mochilas','Mochilas'], ['accesorios','Accesorios textiles']
  ].map(([id,name]) => ({id,name,visible:true,image:'assets/'+({indumentaria:'chaleco',uniformes:'uniforme',pantalones:'cargo',remeras:'remera',camperas:'campera',calzado:'botas',mochilas:'mochila',accesorios:'gorra'}[id])+'.webp'}));
  const products = [
    ['cargo','Pantalón Cargo Ripstop','pantalones',68900,15,'Resistente al uso diario, con bolsillos cargo y cintura con presillas.','40,42,44,46','Oliva,Arena,Negro'],
    ['botas','Botas de Trekking Terreno','calzado',124900,0,'Botas de caña media con suela de buen agarre y cuello acolchado para caminatas.','39,40,41,42,43,44','Arena'],
    ['campera','Campera Softshell Andes','camperas',112900,10,'Campera de abrigo liviana con cuello alto, cierre frontal y bolsillos con cierre.','S,M,L,XL,XXL','Oliva,Negro'],
    ['mochila','Mochila Expedición 30 L','mochilas',79900,0,'Mochila de 30 litros con compartimentos separados y correas acolchadas regulables.','Único','Arena,Oliva'],
    ['remera','Remera Técnica Base','remeras',29900,0,'Remera liviana de manga corta con cuello redondo y tejido de secado rápido.','S,M,L,XL,XXL','Negro,Oliva'],
    ['uniforme','Uniforme Ripstop de Campo','uniformes',149900,0,'Conjunto de camisa de manga larga y pantalón en tejido ripstop.','S,M,L,XL','Oliva'],
    ['gorra','Gorra Ripstop Ranger','accesorios',19900,0,'Gorra de visera curva con ajuste trasero y ojales de ventilación.','Único','Marrón,Negro'],
    ['chaleco','Chaleco Utilitario Sierra','indumentaria',74900,0,'Chaleco textil de trabajo con cierre frontal y bolsillos de acceso rápido.','S,M,L,XL','Oliva']
  ].map(([id,name,category,price,discount,description,sizes,colors],index) => ({
    id,name,category,price,discount,description,image:'assets/'+id+'.webp',gallery:['assets/'+id+'-detail.webp'],featured:index<4,newItem:index===4||index===5,hidden:false,offerStart:'',offerEnd:'',
    variants:sizes.split(',').flatMap((size,i)=>colors.split(',').map((color,j)=>({size,color,stock:index===0&&i===0&&j===1?0:index===2&&i===0&&j===0?2:4+(index+i+j)%9})))
  }));
  const seedLine = (id, quantity) => {
    const product = products.find(p => p.id === id);
    return {id, name:product.name, size:product.variants[0].size, color:product.variants[0].color, quantity, price:net(product)};
  };
  const statuses = ['Pendiente','Confirmado','Preparando','Enviado','Entregado','Cancelado'];
  const shipping = {
    standard:{name:'Envío estándar',cost:6900,detail:'3 a 6 días hábiles'},
    express:{name:'Envío exprés',cost:10900,detail:'1 a 3 días hábiles'},
    pickup:{name:'Retiro sin cargo',cost:0,detail:'Buenos Aires'}
  };
  const payments = {card:'Tarjeta de crédito o débito',transfer:'Transferencia bancaria',pickup:'Pago al retirar'};
  const originals = {
    products,categories,cart:[],favorites:[],session:'',nextOrder:1044,
    clients:[{id:'valentina',name:'Valentina R.',email:'valentina@example.test',phone:'',pin:'1234'},{id:'lautaro',name:'Lautaro M.',email:'lautaro@example.test',phone:'',pin:'1234'},{id:'sofia',name:'Sofía C.',email:'sofia@example.test',phone:'',pin:'1234'}],
    coupons:[{id:'ranger10',code:'RANGER10',discount:10,start:'',end:'',active:true}],
    orders:[
      {id:'RG-1043',date:'2026-11-26T15:00:00Z',client:'valentina',customer:'Valentina R. (demo)',status:'Pendiente',items:[seedLine('mochila',1)],shipping:'Envío estándar',shippingCost:6900,payment:payments.card,total:86800},
      {id:'RG-1042',date:'2026-11-24T15:00:00Z',client:'lautaro',customer:'Lautaro M. (demo)',status:'Enviado',items:[seedLine('cargo',2)],shipping:'Envío estándar',shippingCost:6900,payment:payments.transfer,total:124030},
      {id:'RG-1041',date:'2026-10-20T15:00:00Z',client:'sofia',customer:'Sofía C. (demo)',status:'Entregado',items:[seedLine('campera',1)],shipping:'Retiro sin cargo',shippingCost:0,payment:payments.pickup,total:101610}
    ],
    content:{kicker:'UNIFORMES E INDUMENTARIA TÁCTICA',title:'Equipate\npara el terreno.',copy:'Indumentaria resistente y accesorios textiles para el trabajo, el aire libre y el uso diario.',banner:'DEMO INTERACTIVA',button:'Explorar catálogo',promoTitle:'Equipate con un 10% de descuento',promoCopy:'Probá el cupón RANGER10 en tu compra simulada.',promoButton:'Ver ofertas',sections:[{id:'portada',visible:true},{id:'beneficios',visible:true},{id:'catalogo',visible:true},{id:'promocion',visible:true},{id:'preguntas',visible:true}],image:'assets/hero.webp',footer:'Uniformes, indumentaria y accesorios textiles tácticos. Buenos Aires, Argentina.'},
    settings:{name:'Indumentaria Ranger',city:'Buenos Aires, Argentina',logo:'assets/logo-ranger.webp',email:'',phone:'',instagram:'',facebook:'',whatsapp:'',whatsappMessage:'Hola, quisiera consultar por Indumentaria Ranger.',accent:'#d7dea2',background:'#191c16',surface:'#23271e',payments:Object.keys(payments),shipping:Object.entries(shipping).map(([id,option])=>({id,...option,active:true})),remoteFee:2500,policy:'Compra de prueba. Los precios, plazos, envíos y medios de pago son simulados.',pickupAddress:'Buenos Aires, Argentina'}
  };
  function read() {
    try { const value = JSON.parse(localStorage.getItem(key)); if (value?.products && value?.content && value?.settings) return value; } catch {}
    return structuredClone(originals);
  }
  function mutate(callback) {
    const data = read();
    const result = callback(data);
    try { localStorage.setItem(key,JSON.stringify(data)); }
    catch { throw new Error('No se pudo guardar. Probá con una imagen más liviana o habilitá el almacenamiento del navegador.'); }
    return result;
  }
  function offer(p) {const day=today();return (!p.offerStart||p.offerStart<=day)&&(!p.offerEnd||p.offerEnd>=day)?p.discount:0;}
  function net(p) { return Math.round(p.price*(100-offer(p))/100); }
  const currency = new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0});
  const money = n => currency.format(n);
  const date = d => new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeZone:'America/Argentina/Buenos_Aires'}).format(new Date(d));
  const esc = str => String(str ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const norm = str => str.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function today() { return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format(new Date()); }
  const activeCoupon = (data,code) => data.coupons.find(c=>c.active&&c.code===code.trim().toUpperCase()&&(!c.start||c.start<=today())&&(!c.end||c.end>=today()));
  const available = (data,p) => p && !p.hidden && data.categories.some(c=>c.id===p.category&&c.visible);
  const uid = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+Math.random().toString(36).slice(2);
  const unique = values => [...new Set(values)];
  const sumStock = p => p.variants.reduce((sum,v)=>sum+v.stock,0);
  const variant = (p,size,color) => p?.variants.find(v=>v.size===size&&v.color===color);
  const same = (a,b) => a.id===b.id&&a.size===b.size&&a.color===b.color;
  const colorHex = {'Oliva':'#68704a','Arena':'#c5aa7c','Negro':'#292a26','Marrón':'#82583e','Gris':'#858681','Verde':'#526b4a','Azul':'#4b6383','Blanco':'#f3f0dd'};
  const paths = {
    search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
    bag:'<path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>',
    menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    truck:'<path d="M2 5h13v12H2zM15 10h4l3 4v3h-7"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    layers:'<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
    card:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M6 15h4"/>',
    chart:'<path d="M4 3v17h17M8 16v-4m5 4V8m5 8V5"/>',
    tag:'<path d="M3 4h8l10 10-7 7L3 10V4Z"/><circle cx="7.5" cy="8.5" r="1"/>',
    image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 17 4-4 4 4 5-6 4 5"/>',
    settings:'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
    heart:'<path d="M20.8 9c0 4-8.8 10-8.8 10S3.2 13 3.2 9a4.6 4.6 0 0 1 8.8-2 4.6 4.6 0 0 1 8.8 2Z"/>',
    user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    check:'<path d="m4 12 5 5L20 6"/>'
  };
  const icon = name => '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+(paths[name]||'')+'</svg>';
  const picture = src => /^(assets\/[a-z0-9.-]+|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/i.test(src||'') ? src : 'assets/mark.svg';
  function brand(settings) {
    for (const [name,value] of Object.entries({accent:settings.accent,bg:settings.background,surface:settings.surface})) {
      if (/^#[0-9a-f]{6}$/i.test(value)) document.documentElement.style.setProperty('--'+name,value);
    }
    document.querySelectorAll('[data-brand]').forEach(el=>{
      const name = settings.name === 'Indumentaria Ranger' ? '<small>INDUMENTARIA</small><strong>RANGER</strong>' : '<strong>'+esc(settings.name)+'</strong>';
      el.setAttribute('aria-label',settings.name+(document.body.classList.contains('admin')?', administración':', inicio'));
      el.innerHTML = '<img src="'+picture(settings.logo)+'" alt="" width="54" height="54"><span>'+name+'</span>';
    });
  }
  let timer;
  function toast(message) {
    const host=document.querySelector('dialog[open]');
    document.querySelectorAll('.toast').forEach(node=>{node.hidden=true;});
    let el=host?.querySelector('.dialog-notice')||document.querySelector('#toast');
    if(host&&!el.classList.contains('dialog-notice')) {
      el=document.createElement('div');
      el.className='toast dialog-notice';
      el.setAttribute('role','status');
      host.append(el);
      host.addEventListener('close',()=>{el.hidden=true;});
    }
    clearTimeout(timer);
    el.textContent=message;
    el.hidden=false;
    timer=setTimeout(()=>{el.hidden=true;},3800);
  }
  document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);});
  window.Ranger={key,read,mutate,originals,offer,activeCoupon,available,today,net,money,date,esc,norm,uid,unique,sumStock,variant,same,colorHex,icon,picture,brand,toast,statuses,shipping,payments};
})();





