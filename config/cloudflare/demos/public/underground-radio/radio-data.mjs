export const base = '/demos/underground-radio/';
export const assets = `${base}assets/`;
export const days = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
export const sections = [
  ['programs','Programación semanal'], ['djs','DJs y locutores'], ['news','Radar electrónico'], ['videos','Videos destacados'],
  ['podcasts','Podcasts y sesiones'], ['events','Próximos eventos'], ['gallery','Galería multimedia'], ['community','Comunidad'],
  ['sponsors','Sponsors y publicidad'], ['contact','Contacto'],
];

export const fields = {
  programs:[['title','Programa'],['host','DJ o locutor'],['genre','Género'],['description','Descripción','textarea'],['image','Fotografía','image'],['day','Día','day'],['start','Comienza','time'],['end','Finaliza','time'],['repeat','Repetir también (días separados por coma)'],['special','Programa especial','flag']],
  djs:[['title','Nombre artístico'],['genre','Género'],['description','Biografía','textarea'],['image','Fotografía','image'],['url','Red social','url'],['show','Programa asociado']],
  news:[['title','Titular'],['date','Fecha','date'],['image','Imagen','image'],['description','Contenido','textarea'],['featured','Destacar','flag'],['url','Enlace de lectura','url']],
  videos:[['title','Video'],['description','Descripción','textarea'],['image','Portada','image'],['url','Enlace de plataforma o archivo de video','video']],
  podcasts:[['title','Sesión'],['host','Artista'],['genre','Género'],['show','Programa'],['date','Fecha','date'],['description','Descripción','textarea'],['image','Portada','image'],['audio','Audio autorizado','audio'],['url','Enlace de plataforma','url']],
  events:[['title','Evento'],['date','Fecha','date'],['start','Horario','time'],['place','Ubicación'],['image','Imagen','image'],['description','Descripción','textarea'],['url','Enlace externo','url'],['featured','Destacar','flag']],
  gallery:[['title','Nombre'],['description','Descripción','textarea'],['image','Imagen','image']],
  sponsors:[['title','Patrocinador'],['placement','Ubicación'],['date','Desde','date'],['until','Hasta','date'],['priority','Prioridad','number'],['image','Logo o banner','image'],['description','Texto','textarea'],['url','Enlace','url']],
  users:[['title','Alias de demostración'],['role','Rol ilustrativo'],['description','Alcance ilustrativo','textarea']],
};

export function initial() {
  const art = `${assets}hero-wide.webp`;
  const mobile = `${assets}hero-mobile.webp`;
  const item = (id, title, rest) => ({id,title,active:true,...rest});
  return {
    settings:{name:'UR Underground Radio', headline:'La frecuencia\nsubterránea.', intro:'Un punto de encuentro para el techno, el house y los sonidos que se mueven fuera del circuito.', logo:`${assets}logo.svg`, favicon:`${assets}logo.svg`, wide:art, mobile, color:'#637dff', accent:'#a078f9', stream:'', backup:'', metadata:'', video:'', zone:'America/Argentina/Buenos_Aires', email:'', whatsapp:'', instagram:'', youtube:'', soundcloud:'', footer:'Música electrónica independiente · Buenos Aires, Argentina', chat:true, contact:'Los mensajes se guardan en este espacio de demostración.', advertise:'Consultá opciones de presencia en la programación y espacios publicitarios.'},
    sections:sections.map(([id,label])=>({id,label,show:true,menu:['programs','djs','news','events','community'].includes(id)})),
    programs:[item('p1','Subsuelo',{day:'Lunes',start:'20:00',end:'22:00',repeat:'Miércoles',host:'Nina Volt',genre:'Techno',image:art,description:'Selección de pistas profundas y texturas hipnóticas.'}),item('p2','Circuito nocturno',{day:'Viernes',start:'22:00',end:'01:00',host:'Sektor',genre:'Electro / breaks',image:mobile,description:'Un recorrido por frecuencias de club.',special:true}),item('p3','Después del pulso',{day:'Sábado',start:'19:00',end:'21:00',host:'Luz Vector',genre:'Deep house',description:'Sets cálidos para empezar la noche.'})],
    djs:[item('dj1','Nina Volt',{genre:'Techno',description:'Perfil ilustrativo de una selectora de texturas industriales.',show:'Subsuelo',image:mobile}),item('dj2','Sektor',{genre:'Electro / breaks',description:'Perfil ilustrativo dedicado a ritmos quebrados.',show:'Circuito nocturno',image:art}),item('dj3','Luz Vector',{genre:'Deep house',description:'Perfil ilustrativo sobre grooves y sintetizadores.',show:'Después del pulso'})],
    news:[item('n1','Una guía para escuchar el techno hipnótico',{description:'Capas largas, repetición y pequeños cambios que transforman la pista.',featured:true,image:art}),item('n2','Del club a los auriculares',{description:'Qué cambia cuando una sesión se produce para una audiencia remota.'})],
    videos:[item('v1','Cabina UR',{description:'Reel original de demostración con audio de UR Sessions.',image:art,url:`${assets}reel-ur.webm`})],
    podcasts:[item('s1','Pulso subterráneo',{host:'UR Sessions',genre:'Techno',show:'Subsuelo',description:'Pieza electrónica original de esta demostración.',image:mobile,audio:`${assets}pulso-subterraneo.mp3`})],
    events:[item('e1','Noche Vector',{date:'2027-01-16',start:'23:30',place:'Buenos Aires · ubicación ilustrativa',image:art,description:'Evento de demostración. No admite reservas reales.'})],
    gallery:[item('g1','Cabina · panorámica',{image:art}),item('g2','Cabina · retrato',{image:mobile})],
    sponsors:[item('a1','Espacio disponible',{placement:'Bloque de sponsors',description:'Ubicación ilustrativa para una marca asociada.',priority:'10'})],
    users:[item('u1','demo',{role:'Edición del espacio de prueba',description:'El acceso público habilita solo este espacio aislado.'})], blocked:[],
  };
}
