
const home=new URL('./',self.location.href);
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
  let message={};
  try{message=event.data?.json()||{};}catch{}
  const target=new URL(message.url||'alumno/?aviso=notifications',home);
  if(target.origin!==home.origin||!['entrenador/','alumno/'].some(path=>new URL(path,home).pathname===target.pathname))return;
  event.waitUntil(self.registration.showNotification('FEDE AGUIRRE FIT',{
    body:message.key==='test'?'Las notificaciones están activas en este dispositivo.':'Tenés un aviso nuevo en tu espacio privado.',
    icon:new URL('app-icon.png',home).href,tag:String(message.key||'fede-fit').slice(0,150),
    renotify:false,data:{url:target.href},
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const target=new URL(event.notification.data?.url||'alumno/',home);
    const valid=target.origin===home.origin&&['entrenador/','alumno/'].some(path=>new URL(path,home).pathname===target.pathname);
    if(!valid)return;
    const opened=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const exact=opened.find(client=>new URL(client.url).pathname===target.pathname);
    if(exact){
      const navigated=await exact.navigate(target.href).catch(()=>null);
      if(navigated){await navigated.focus();return;}
    }
    await self.clients.openWindow(target.href);
  })());
});
