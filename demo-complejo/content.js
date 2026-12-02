export const palette={ink:'#141414',graphite:'#242321',gold:'#C5A36D',sand:'#E8DFD0',white:'#F8F5EF'};
export const photos={
 quincho:'Quincho iluminado con mesa preparada y vista a la piscina', parque:'Vista aérea del complejo y el parque al atardecer',
 piscina:'Piscina climatizada junto al quincho', parrilla:'Parrilla encendida y mesa de madera bajo techo',
 entrada:'Ingreso al complejo con iluminación cálida', terraza:'Terraza amueblada con vista al jardín',
 'evento-cumpleanos':'Pastel de cumpleaños con tres velas',
 'evento-familia':'Familia compartiendo una mesa',
 'evento-aniversario':'Dos anillos entrelazados',
 'evento-empresarial':'Equipo reunido frente a una presentación',
 'evento-privado':'Dos copas de champán brindando',
 'evento-amigos':'Grupo de amigos brindando alrededor de una mesa'
};
export const content={
 name:'El Quincho', tagline:'Eventos & Encuentros', logo:'', capacity:65, colors:palette, hero:'quincho', intro:'parque', location:'entrada', closing:'terraza',
 heroTitle:'Los mejores momentos\nmerecen un lugar\nespecial.',
 heroText:'Un espacio exclusivo para celebrar, compartir y disfrutar. Naturaleza, confort y experiencias inolvidables en un mismo lugar.',
 explore:'Descubrí nuestro espacio', reserve:'Consultá disponibilidad',
 introTitle:'Mucho más que un lugar para celebrar.',
 introText:'Un entorno especialmente pensado para disfrutar encuentros únicos, rodeado de naturaleza y con todas las comodidades necesarias para convertir cada celebración en una experiencia memorable.',
 features:['Piscina climatizada','Quincho con cocina','Parque y espacios al aire libre','Espacio para eventos privados'],
 spacesTitle:'Un lugar, muchas formas de disfrutar.',galleryTitle:'Una mirada al lugar.',eventsTitle:'Cada encuentro tiene su lugar.',
 bookingTitle:'Tu próximo encuentro comienza con una fecha.',
 locationTitle:'Un rincón para hacer una pausa.',faqTitle:'Antes de celebrar.',closingTitle:'Creá recuerdos en un lugar inolvidable.',
 contact:{whatsapp:'',phone:'',email:'',instagram:'',facebook:'',address:'',maps:'',hours:'',terms:''},
 pricing:{public:false,rows:[]},
 spaces:[
  {id:'quincho',name:'Quincho y parrilla',image:'parrilla',text:'El lugar donde todos terminan reunidos. Una mesa amplia, la parrilla encendida y una cocina para acompañar cada momento.',details:'Parrilla · Cocina · Comedor cubierto',visible:true},
  {id:'piscina',name:'Piscina climatizada',image:'piscina',text:'Un espacio para relajarse al sol y disfrutar del agua en un entorno rodeado de verde.',details:'Piscina climatizada · Sector de descanso',visible:true},
  {id:'terraza',name:'Espacios comunes',image:'terraza',text:'Sectores de descanso y terrazas que conectan el interior con el jardín.',details:'Terraza · Área de estar · Jardín',visible:true},
  {id:'parque',name:'Parque y naturaleza',image:'parque',text:'Senderos, árboles y espacios abiertos para disfrutar el encuentro al aire libre.',details:'Parque · Senderos · Espacios abiertos',visible:true},
  {id:'entrada',name:'Acceso al complejo',image:'entrada',text:'Un ingreso amplio y arbolado que anticipa la experiencia del lugar.',details:'Acceso al predio · Recepción',visible:true},
  {id:'eventos',name:'Eventos y celebraciones',image:'quincho',text:'Un espacio flexible que se adapta a una sobremesa íntima o una celebración con todos tus invitados.',details:'Encuentros privados · Espacios cubiertos y exteriores',visible:true}
 ],
 gallery:[
  {id:'g1',name:'El quincho al atardecer',image:'quincho',visible:true},{id:'g2',name:'Piscina y jardines',image:'piscina',visible:true},
  {id:'g3',name:'Terraza al aire libre',image:'terraza',visible:true},{id:'g4',name:'Vista del complejo',image:'parque',visible:true},
  {id:'g5',name:'La parrilla',image:'parrilla',visible:true},{id:'g6',name:'Llegada al complejo',image:'entrada',visible:true}
 ],
 events:[
  {id:'e1',name:'Cumpleaños',text:'Una mesa larga y espacio para celebrar a tu manera.',image:'evento-cumpleanos',visible:true},
  {id:'e2',name:'Reuniones familiares',text:'El escenario para compartir una sobremesa sin apuro.',image:'evento-familia',visible:true},
  {id:'e3',name:'Aniversarios',text:'Una noche cálida para celebrar una fecha importante.',image:'evento-aniversario',visible:true},
  {id:'e4',name:'Encuentros empresariales',text:'Un entorno distinto para reunir a tu equipo.',image:'evento-empresarial',visible:true},
  {id:'e5',name:'Celebraciones privadas',text:'Un lugar reservado para festejar con tus invitados.',image:'evento-privado',visible:true},
  {id:'e6',name:'Reuniones con amigos',text:'Una tarde de pileta, parrilla y buena compañía.',image:'evento-amigos',visible:true}
 ],
 faq:[
  ['¿Cuántas personas pueden asistir?','La capacidad de esta propuesta es de hasta {capacidad} personas.'],
  ['¿Cómo funciona la reserva?','Elegí una fecha disponible y enviá una solicitud. La reserva se confirma desde gestión.'],
  ['¿El complejo cuenta con piscina climatizada?','Sí, la propuesta incluye una piscina climatizada.'],
  ['¿Qué horarios están disponibles?','Indicá el horario que necesitás al solicitar una fecha para consultar su disponibilidad.'],
  ['¿Qué servicios incluye?','Consultá los espacios del complejo. Los servicios específicos se acuerdan para cada encuentro.'],
  ['¿Dónde puedo consultar las condiciones de contratación?','Las condiciones comerciales definitivas están pendientes de confirmación.'],
  ['¿Cómo se realiza el pago?','La modalidad de pago se informará al momento de confirmar las condiciones de la reserva.'],
  ['¿Puedo cancelar o reprogramar?','Consultá las condiciones de cambios y cancelación con el equipo responsable.']
 ].map(([name,text],i)=>({id:'faq'+i,name,text,visible:true}))
};
