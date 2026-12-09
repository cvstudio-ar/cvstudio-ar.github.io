export const statuses = ['Próximamente', 'En juego', 'Finalizado', 'Suspendido', 'Reprogramado'];
export const roles = ['Administrador', 'Editor', 'Periodista', 'Colaborador', 'Gestor comercial'];
export const placements = ['Encabezado', 'Portada', 'Lateral', 'Entre noticias', 'Artículo', 'Resultados', 'Transmisiones', 'Pie', 'Sponsors'];
export const sections = {
  ticker:'Último momento', featured:'Destacadas', latest:'Últimas noticias', disciplines:'Por disciplina',
  scores:'Resultados', agenda:'Agenda deportiva', standings:'Posiciones', live:'Transmisiones',
  videos:'Últimos videos', interviews:'Entrevistas', galleries:'Galería', ads:'Publicidad',
  popular:'Más leídas', socials:'Redes sociales'
};
export const navigation = [
  ['Inicio',''], ['Últimas noticias','noticias/'], ['Fútbol','disciplina/futbol/'],
  ['Futsal','disciplina/futsal/'], ['Básquet','disciplina/basquet/'], ['Vóley','disciplina/voley/'],
  ['Polideportivo','disciplina/polideportivo/'], ['Resultados','resultados/'], ['Posiciones','posiciones/'],
  ['Calendario deportivo','calendario/'], ['Transmisiones en vivo','transmisiones/'],
  ['Entrevistas','entrevistas/'], ['Galería','galeria/'], ['Contacto','contacto/']
];
const f = (key,label,type='text',extra={}) => ({key,label,type,...extra});
const ref = (key,label,collection,extra) => f(key,label,'ref',{collection,...extra});
const select = (key,label,options) => f(key,label,'select',{options});
const title = (label='Título') => f('title',label,'text',{required:true});
const description = f('description','Descripción','textarea');
const order = f('order','Orden','number');
const visible = f('visible','Visible','bool',{default:true});
const image = f('image','Imagen de portada','image');
const date = f('date','Fecha y hora (Argentina)','date',{required:true});
const credit = f('credit','Crédito fotográfico');
const category = ref('category','Categoría','categories');
const discipline = ref('discipline','Disciplina','sports');
const video = f('video','Enlace de YouTube','url');
const gallery = f('photos','Fotografías','photos');
const media = [title(),description,discipline,category,f('event','Evento'),date,image,credit,video,f('file','Archivo de video','mediaVideo'),f('link','Enlace externo','url'),gallery,visible,order];
export const modules = {
  articles: {label:'Noticias',group:'Redacción',fields:[title(),f('subtitle','Subtítulo'),description,
    f('body','Contenido','rich'),image,gallery,video,category,f('tags','Etiquetas (separadas por coma)'),
    ref('author','Autor','authors'),credit,date,select('status','Estado',['Borrador','En revisión','Programada','Publicada']),
    f('featured','Destacada','bool'),order,f('slug','URL amigable'),f('seoTitle','Título SEO'),f('seoDescription','Descripción SEO','textarea')]},
  categories:{label:'Categorías',group:'Redacción',fields:[title('Nombre'),f('slug','URL amigable'),discipline,f('route','Ruta del menú'),visible,order]},
  authors:{label:'Autores',group:'Redacción',fields:[title('Nombre'),description,image]},
  sports:{label:'Disciplinas deportivas',group:'Competencias',fields:[title('Nombre'),f('slug','URL amigable'),image,order]},
  teams:{label:'Equipos',group:'Competencias',fields:[title('Nombre'),discipline,f('image','Escudo','image')]},
  leagues:{label:'Competencias',group:'Competencias',fields:[title('Liga o torneo'),discipline,f('season','Temporada'),f('division','División'),f('category','Categoría'),
    f('teams','Equipos participantes','refs',{collection:'teams'}),select('model','Modelo de tabla',['Goles','Puntos a favor','Sets']),
    f('win','Puntos por victoria','number',{default:3}),f('draw','Puntos por empate','number',{default:1}),f('loss','Puntos por derrota','number',{default:0})]},
  matches:{label:'Resultados',group:'Competencias',fields:[ref('league','Competencia','leagues',{required:true}),date,
    ref('home','Local','teams',{required:true}),ref('away','Visitante','teams',{required:true}),f('homeScore','Marcador local','score'),
    f('awayScore','Marcador visitante','score'),f('venue','Estadio o lugar'),select('status','Estado',statuses),f('notes','Observaciones','textarea')]},
  adjustments:{label:'Tablas de posiciones',group:'Competencias',fields:[ref('league','Competencia','leagues',{required:true}),ref('team','Equipo','teams',{required:true}),
    ...['PJ','PG','PE','PP','AF','EC','PTS'].map(k=>f(k,`Ajuste ${k}`,'number',{default:0})),f('notes','Motivo','textarea')]},
  events:{label:'Fixture y calendario',group:'Competencias',fields:[title(),discipline,ref('league','Competencia','leagues'),date,f('venue','Lugar'),select('status','Estado',statuses),description]},
  streams:{label:'Transmisiones',group:'Multimedia',fields:[title(),description,discipline,date,image,video,
    select('status','Estado',['Programada','En vivo','Finalizada']),f('featured','Destacada','bool'),visible,order]},
  interviews:{label:'Entrevistas',group:'Multimedia',fields:media},
  videos:{label:'Videos',group:'Multimedia',fields:media},
  albums:{label:'Galerías',group:'Multimedia',fields:[title(),description,discipline,category,f('event','Evento'),date,image,gallery,credit,
    f('watermark','Marca de agua','bool'),f('download','Permitir descarga','bool'),visible,order]},
  assets:{label:'Biblioteca multimedia',group:'Multimedia',fields:[title('Nombre'),f('image','Archivo','media'),description,credit]},
  ads:{label:'Publicidad',group:'Comercial',fields:[title('Campaña'),ref('sponsor','Anunciante','sponsors',{required:true}),
    image,f('link','Destino','url'),select('placement','Ubicación',placements),f('start','Inicio','date'),f('end','Fin','date'),
    visible,f('priority','Prioridad','number',{default:0})]},
  sponsors:{label:'Sponsors',group:'Comercial',fields:[title('Anunciante'),image,f('link','Sitio web','url'),f('email','Correo','email'),f('start','Inicio','date'),f('end','Fin','date'),visible,description]},
  inquiries:{label:'Consultas recibidas',group:'Comercial',fields:[title('Nombre'),f('email','Correo','email',{required:true}),f('company','Organización'),
    select('kind','Tipo',['Contacto','Publicidad']),f('message','Mensaje','textarea',{required:true}),select('status','Estado',['Pendiente','Respondida','Archivada'])]},
  users:{label:'Usuarios y permisos',group:'Portal',fields:[title('Usuario'),select('role','Perfil',roles),f('password','Contraseña','password'),visible]},
  design:{label:'Diseño de la web',group:'Portal',singleton:true,fields:[f('logo','Logo','image'),f('favicon','Favicon','image'),f('hero','Portada PC','image'),
    f('mobile','Portada móvil','image'),f('accent','Color principal','color'),f('background','Color secundario','color'),
    f('tagline','Frase de portada'),f('footer','Texto institucional del pie','textarea')]},
  sections:{label:'Secciones de inicio',group:'Portal',fields:[title('Nombre'),order,visible]},
  socials:{label:'Redes sociales',group:'Portal',singleton:true,fields:[f('instagram','Instagram','url'),f('facebook','Facebook','url'),
    f('youtube','YouTube','url'),f('whatsapp','WhatsApp con código internacional'),f('message','Mensaje de WhatsApp','textarea')]},
  settings:{label:'Configuración general',group:'Portal',singleton:true,fields:[f('name','Nombre del medio'),f('email','Correo de contacto','email'),
    f('location','Localidad'),f('description','Descripción del portal','textarea')]}
};
