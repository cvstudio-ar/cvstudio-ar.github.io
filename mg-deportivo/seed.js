import { navigation, sections } from './schema.js';

const asset = name => 'asset:' + name + '.webp';
const at = (days, time='19:00') => {
  const ref = new Date(Date.now() + days * 86400000);
  const date = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format(ref);
  return date + 'T' + time;
};
export function seed() {
  const sports = [
    ['futbol','Fútbol','futbol'], ['futsal','Futsal','futsal'], ['basquet','Básquet','basquet'],
    ['voley','Vóley','voley'], ['polideportivo','Polideportivo','hockey']
  ].map(([id,t,img],i)=>({id,title:t,slug:id,image:asset(img),order:i}));
  const categories = navigation.map(([title,route],order)=>{
    const discipline = route.split('/')[1] || '';
    const sport = sports.find(v=>v.id===discipline);
    return {id:sport?.id || 'nav-'+order,title,route,order,discipline:sport?.id || '',slug:sport?.slug || route.split('/')[0] || 'inicio',visible:true};
  });
  const teams = [
    ['norte','Deportivo Norte','futbol'], ['costa','Atlético Costa','futbol'], ['puerto','Club del Puerto','futbol'],
    ['union','Unión del Golfo','futbol'], ['patagonia','Patagonia FS','futsal'], ['sur','Estrella del Sur','futsal'],
    ['municipal','Municipal Básquet','basquet'], ['austral','Austral BC','basquet'], ['viento','Viento Sur','voley'], ['golfo','Golfo Vóley','voley']
  ].map(([id,title,discipline])=>({id,title,discipline}));
  const leagues = [
    ['apertura','Liga de Fútbol Caletense','futbol','Goles',3,1,0],
    ['futsal','Torneo Apertura de Futsal','futsal','Goles',3,1,0],
    ['basquet','Liga Regional de Básquet','basquet','Puntos a favor',2,0,1],
    ['voley','Torneo Costero de Vóley','voley','Sets',3,0,0]
  ].map(([id,title,discipline,model,win,draw,loss])=>({id,title,discipline,model,win,draw,loss,season:String(new Date().getFullYear()),division:'Primera',teams:teams.filter(x=>x.discipline===discipline).map(x=>x.id)}));
  const matches = [
    ['apertura','norte','costa',3,1,-2,'Estadio del Norte'], ['apertura','puerto','union',2,2,-2,'Campo Municipal'],
    ['futsal','patagonia','sur',5,3,-1,'Gimnasio Municipal'], ['basquet','municipal','austral',76,68,-1,'Complejo Deportivo'],
    ['voley','viento','golfo',3,1,-1,'Polideportivo del Golfo'], ['apertura','costa','puerto',null,null,3,'Campo Municipal'],
    ['futsal','sur','patagonia',null,null,4,'Gimnasio Municipal'], ['apertura','union','norte',null,null,4,'Estadio del Norte']
  ].map(([league,home,away,homeScore,awayScore,days,venue],i)=>({id:'partido-'+i,league,home,away,homeScore,awayScore,date:at(days, i%2?'18:30':'20:00'),venue,status:days<0?'Finalizado':'Próximamente'}));
  const articles = [
    ['futbol','Deportivo Norte ganó el clásico y se subió a la punta','Con un segundo tiempo decisivo, el local se quedó con los tres puntos en una fecha que movió la tabla.','futbol',true],
    ['futsal','Patagonia hizo pesar su localía en una noche de goles','El equipo cerró una victoria por 5 a 3 en el Gimnasio Municipal.','futsal',true],
    ['basquet','Municipal pisó fuerte en el arranque de la liga','El conjunto caletense encontró la diferencia en el último cuarto.','basquet',true],
    ['voley','Viento Sur marcó el ritmo en el Torneo Costero','El equipo se impuso en cuatro sets en el Polideportivo del Golfo.','voley',false],
    ['polideportivo','El hockey regional prepara un fin de semana a puro juego','Clubes de la zona ajustan los últimos detalles de una nueva jornada.','hockey',false],
    ['futbol','Del vestuario a la cancha: la previa de una fecha clave','Repasamos los cruces y horarios de la próxima jornada.','futbol',false]
  ].map(([category,title,subtitle,img,featured],i)=>({id:'nota-'+i,title,subtitle,description:subtitle,
    slug:title.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-'),
    body:`<p>${subtitle}</p><p>La jornada reunió a los clubes de la zona en el marco de la cobertura de ejemplo preparada por el equipo de MG Deportivo para ilustrar la experiencia del portal.</p><h2>Lo que viene</h2><p>El fixture, los resultados y las posiciones de esta competencia se pueden consultar en las secciones deportivas.</p>`,
    featured,category,image:asset(img),author:'redaccion',credit:'Arte ilustrativo · MG Deportivo',status:'Publicada',date:at(-1-Math.floor(i/2),'12:00'),order:i}));
  return {
    articles,categories,sports,teams,leagues,matches,authors:[{id:'redaccion',title:'Redacción MG Deportivo'}],
    events:[{id:'encuentro',title:'Encuentro regional de hockey',discipline:'polideportivo',date:at(4,'10:30'),venue:'Complejo Municipal',status:'Próximamente'}],
    streams:[{id:'previa',title:'La previa del fútbol caletense',description:'Una transmisión de ejemplo para mostrar la agenda audiovisual del portal.',discipline:'futbol',image:asset('montaje'),date:at(4),status:'Programada',visible:true,featured:true}],
    interviews:[{id:'vestuario',title:'Voces del vestuario',description:'Cómo se prepara un plantel antes de una fecha decisiva.',discipline:'futbol',event:'Liga local',date:at(-3),image:asset('futbol'),visible:true}],
    videos:[{id:'presentacion',title:'MG Deportivo en imágenes',description:'Una presentación audiovisual del portal y de las disciplinas que cubre.',image:asset('montaje'),file:'asset:presentacion.mp4',date:at(-2),visible:true}],
    albums:[{id:'fecha',title:'La fecha en imágenes',image:asset('montaje'),description:'Una vuelta por las disciplinas que tienen lugar en la portada.',date:at(-3),visible:true,watermark:true,
      photos:sports.map(s=>({image:s.image,caption:s.title,credit:'MG Deportivo'}))}],
    sponsors:[{id:'sponsor',title:'Más deporte, más comunidad',description:'Espacio para marcas que acompañan al deporte local.',visible:true}],
    ads:[{id:'campana',title:'Tu marca juega de local',sponsor:'sponsor',placement:'Portada',visible:true,priority:1}],
    sections:Object.entries(sections).map(([id,title],order)=>({id,title,order,visible:true})),
    design:[{id:'main',tagline:'Siguiendo el deporte caletense, regional y nacional.',logo:asset('logo'),favicon:asset('logo'),
      hero:asset('portada'),mobile:asset('portada-movil'),accent:'#DFFF00',background:'#080808',
      footer:'Toda la actualidad deportiva de Caleta Olivia, la región y el país.'}],
    settings:[{id:'main',name:'MG Deportivo',location:'Caleta Olivia, Santa Cruz',description:'Noticias, resultados y transmisiones del deporte caletense, regional y nacional.'}],
    socials:[{id:'main',instagram:'https://www.instagram.com/mgdeportivo_/',facebook:'https://web.facebook.com/profile.php?id=61552602039298',
      youtube:'https://www.youtube.com/@mgdeportivo_ok',message:'Hola, MG Deportivo. Quisiera hacer una consulta.'}]
  };
}
