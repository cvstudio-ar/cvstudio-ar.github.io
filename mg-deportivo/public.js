const search=document.querySelector('#search-dialog');
document.querySelector('[data-search]')?.addEventListener('click',()=>search.showModal());
document.querySelector('[data-close]')?.addEventListener('click',()=>search.close());
const mobile=document.querySelector('#mobile-nav');
document.querySelector('[data-menu]')?.addEventListener('click',event=>{
 mobile.hidden=!mobile.hidden;
 event.currentTarget.setAttribute('aria-expanded',String(!mobile.hidden));
});
for(const carousel of document.querySelectorAll('[data-carousel]')){
 const slides=[...carousel.querySelectorAll('[data-slide]')];
 let i=0;
 const move=step=>{
  slides[i].hidden=true;
  i=(i+step+slides.length)%slides.length;
  slides[i].hidden=false;
  carousel.querySelector('[data-counter]').textContent=(i+1)+' / '+slides.length;
 };
 carousel.querySelector('[data-next]')?.addEventListener('click',()=>move(1));
 carousel.querySelector('[data-prev]')?.addEventListener('click',()=>move(-1));
}
const clocks=[...document.querySelectorAll('[data-countdown]')];
function countdown(){
 for(const target of clocks){
  const seconds=Math.ceil((Date.parse(target.dataset.countdown)-Date.now())/1000);
  if(!Number.isFinite(seconds)) continue;
  if(seconds<=0){target.textContent='Horario programado alcanzado';continue;}
  const hours=Math.floor(seconds/3600), mins=Math.floor(seconds%3600/60), secs=seconds%60;
  target.textContent='Empieza en '+hours+' h '+String(mins).padStart(2,'0')+' min '+String(secs).padStart(2,'0')+' s';
 }
}
if(clocks.length){countdown();setInterval(countdown,1000);}
document.querySelector('[data-copy]')?.addEventListener('click',async event=>{
 const button=event.currentTarget;
 try{await navigator.clipboard.writeText(location.href);button.textContent='Enlace copiado';}
 catch{button.textContent='Copiá la URL de la barra';}
});
for(const grid of document.querySelectorAll('[data-gallery]')){
 const photos=[...grid.querySelectorAll('[data-photo]')];
 const dialog=document.createElement('dialog');
 dialog.className='gallery-dialog';
 dialog.setAttribute('aria-label','Visor de fotografías');
 dialog.innerHTML='<button class="icon-button close-dialog" aria-label="Cerrar" data-close>×</button><figure><img alt=""><figcaption></figcaption></figure><div class="gallery-controls"><button class="button" data-prev>Anterior</button><p aria-live="polite"></p><button class="button" data-next>Siguiente</button><a class="button" data-download download>Descargar</a></div>';
 document.body.append(dialog);
 let i=0, touch=0;
 const show=index=>{
  i=(index+photos.length)%photos.length;
  const {photo,caption,credit,mark,download}=photos[i].dataset;
  const img=dialog.querySelector('img');
  img.src=photo;
  img.alt=caption;
  dialog.querySelector('figure').classList.toggle('watermark',mark==='true');
  const captionNode=dialog.querySelector('figcaption');
  captionNode.textContent=[caption,credit].filter(Boolean).join(' · ');
  dialog.querySelector('.gallery-controls p').textContent=(i+1)+' / '+photos.length;
  const link=dialog.querySelector('[data-download]');
  link.hidden=download!=='true';
  link.href=photo;
 };
 photos.forEach((photo,index)=>photo.addEventListener('click',()=>{show(index);dialog.showModal();}));
 dialog.querySelector('[data-close]').addEventListener('click',()=>dialog.close());
 dialog.querySelector('[data-prev]').addEventListener('click',()=>show(i-1));
 dialog.querySelector('[data-next]').addEventListener('click',()=>show(i+1));
 dialog.addEventListener('keydown',event=>{
  if(event.key==='ArrowLeft' || event.key==='ArrowRight'){event.preventDefault();show(i+(event.key==='ArrowRight'?1:-1));}
 });
 dialog.querySelector('figure').addEventListener('touchstart',event=>{touch=event.changedTouches[0].clientX;},{passive:true});
 dialog.querySelector('figure').addEventListener('touchend',event=>{
  const dx=event.changedTouches[0].clientX-touch;
  if(Math.abs(dx)>45) show(i+(dx<0?1:-1));
 },{passive:true});
}
