import { defaultAddress } from './maps.js';

const storageKey = 'cvstudio.demo-monzon.content.v1';
export const defaultAboutImage = 'assets/taller-transparente.png';
const previousAboutText = 'Fabricamos, instalamos, reparamos y automatizamos cortinas metálicas. Te asesoramos para elegir una solución acorde a las dimensiones y al uso de tu espacio.';
const previousExpandedAboutText = [
  'Nos especializamos en la fabricación e instalación de cortinas metálicas a medida, ofreciendo soluciones de seguridad para comercios, industrias, depósitos y propiedades particulares.',
  'Brindamos un servicio integral que abarca desde el asesoramiento inicial y la fabricación hasta la instalación, automatización, reparación y mantenimiento de cortinas y motores.',
  'Nuestro compromiso es ofrecer soluciones resistentes, funcionales y adaptadas a las necesidades de cada cliente, priorizando la calidad, la seguridad y la confianza en cada trabajo.',
  'Contamos con atención personalizada, presupuestos sin cargo, servicio de urgencias las 24 horas y envíos a nivel nacional.'
].join('\n\n');
const aboutText = [
  'Fabricamos e instalamos cortinas metálicas a medida para comercios, industrias, depósitos y viviendas. Te asesoramos para elegir un cierre seguro y adecuado al uso de cada espacio.',
  'También automatizamos, reparamos y mantenemos cortinas y motores. Ofrecemos presupuestos sin cargo, atención de urgencias las 24 horas y envíos a todo el país.'
].join('\n\n');

const defaults = {
  heroLead: 'Cortinas metálicas',
  heroHighlight: 'a medida.',
  heroDescription: 'Seguridad y resistencia para comercios, industrias y hogares. Fabricamos, instalamos y automatizamos cortinas según las necesidades de cada espacio.',
  heroBenefits: ['Precios de fábrica', 'Fabricación a medida', 'Urgencias 24 horas', 'Envíos a todo el país'],
  heroImage: 'assets/portada.webp',
  aboutTitle: 'NOSOTROS',
  aboutText,
  aboutImage: defaultAboutImage,
  aboutUsePhoto: false,
  illustrationAnimated: true,
  weldSparks: true,
  weldIntensity: 70,
  weldReflections: true,
  shutterEnabled: true,
  shutterDuration: 1.8,
  shutterSymbol: '',
  shutterColor: '#d50000',
  differentials: [
    { title: 'Fabricación a medida', icon: 'measure', visible: true },
    { title: 'Trabajos garantizados', icon: 'shield', visible: true },
    { title: 'Atención personalizada', icon: 'contact', visible: true },
    { title: 'Asistencia técnica', icon: 'tool', visible: true }
  ],
  logo: 'assets/logo.webp',
  red: '#d50000',
  graphite: '#292b30',
  location: defaultAddress,
  mapTitle: 'NUESTRA UBICACIÓN',
  mapQuery: '',
  mapLink: '',
  mapVisible: true,
  mapHeight: 280,
  mapMobileHeight: 220,
  phone: '+54 9 11 2823-5850',
  urgent: '+54 9 11 3689-7146',
  email: 'cortinasmonzon@gmail.com',
  otherEmail: 'info@monzoncortinasmetalicas.com.ar',
  message: 'Hola, estoy interesado en solicitar información y un presupuesto para una cortina metálica',
  facebook: 'https://www.facebook.com/cortinasmonzon',
  instagram: 'https://www.instagram.com/cmetalicasmonzon/',
  showWelcome: true,
  projects: [],
  hours: ['08:00 a 18:00', '08:00 a 18:00', '08:00 a 18:00', '08:00 a 18:00', '08:00 a 18:00', '08:00 a 13:00', 'Cerrado'],
  products: [
    { title: 'Cortinas ciegas', description: 'Cierre de lamas continuas para proteger el acceso y dar privacidad.', image: 'assets/cortina-ciega.webp', visible: true },
    { title: 'Con puerta peatonal', description: 'Acceso integrado para entrar sin levantar toda la cortina.', image: 'assets/puerta-peatonal.webp', visible: true },
    { title: 'Cortinas automatizadas', description: 'Apertura y cierre motorizados para facilitar el uso diario.', image: 'assets/cortina-automatizada.webp', visible: true }
  ],
  services: [
    { title: 'Fabricación a medida', description: 'Cortinas adaptadas a las dimensiones y necesidades de cada espacio.', visible: true },
    { title: 'Instalación', description: 'Colocación para comercios, industrias, depósitos y propiedades.', visible: true },
    { title: 'Automatizaciones', description: 'Sistemas motorizados para facilitar la apertura y el cierre.', visible: true },
    { title: 'Reparaciones', description: 'Reparación de cortinas metálicas, motores y componentes.', visible: true },
    { title: 'Mantenimiento', description: 'Mantenimiento preventivo y correctivo de las instalaciones.', visible: true },
    { title: 'Venta de accesorios', description: 'Motores, repuestos y accesorios para cortinas metálicas.', visible: true },
    { title: 'Urgencias las 24 horas', description: 'Atención para inconvenientes que requieren asistencia urgente.', visible: true },
    { title: 'Envíos a nivel nacional', description: 'Coordinación de envíos a distintos puntos del país.', visible: true }
  ]
};

const productDetails = {
  'assets/cortina-ciega.webp': {
    category: 'Cerramientos',
    details: 'Las lamas continuas forman un cierre opaco que protege el acceso y da privacidad cuando el local está cerrado. Consultanos por una configuración adecuada para tu abertura.',
    features: 'Lamas continuas\nCierre opaco\nFabricación a medida'
  },
  'assets/puerta-peatonal.webp': {
    category: 'Accesos peatonales',
    details: 'La puerta integrada permite el paso de personas sin levantar toda la cortina. Es una opción práctica para espacios que necesitan accesos peatonales frecuentes.',
    features: 'Puerta integrada\nPaso peatonal independiente\nFabricación a medida'
  },
  'assets/cortina-automatizada.webp': {
    category: 'Automatización',
    details: 'El sistema motorizado facilita la apertura y el cierre en accesos de uso cotidiano. Consultanos por la motorización adecuada según las dimensiones y el uso del portón.',
    features: 'Apertura y cierre motorizados\nConfiguración según el uso del acceso'
  }
};

export const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

function normalizeContent(saved) {
  const data = { ...structuredClone(defaults), ...saved };
  if (data.location === 'Francisco Álvarez, Moreno, Buenos Aires') data.location = defaultAddress;
  if (data.aboutImage === 'assets/taller.webp') data.aboutImage = defaultAboutImage;
  if (data.aboutTitle === 'Monzón Cortinas Metálicas') data.aboutTitle = defaults.aboutTitle;
  if (data.aboutText === previousAboutText || data.aboutText === previousExpandedAboutText) data.aboutText = aboutText;
  if (saved && !Object.hasOwn(saved, 'aboutUsePhoto') && Object.hasOwn(saved, 'aboutImage')) {
    data.aboutUsePhoto = data.aboutImage !== defaultAboutImage;
  }
  data.products = (Array.isArray(data.products) ? data.products : defaults.products).map(item => ({
    category: '', details: '', features: '', ...productDetails[item.image], ...item,
    images: Array.isArray(item.images) ? item.images : []
  }));
  if (!Array.isArray(data.projects)) data.projects = [];
  if (!Array.isArray(data.differentials)) data.differentials = structuredClone(defaults.differentials);
  return data;
}

export function readContent() {
  try {
    return normalizeContent(JSON.parse(localStorage.getItem(storageKey)));
  } catch {
    return normalizeContent();
  }
}

export function saveContent(content) {
  localStorage.setItem(storageKey, JSON.stringify(content));
}

export function resetContent() {
  localStorage.removeItem(storageKey);
}

export function watchContent(update) {
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) update();
  });
}

export function socialUrl(value) {
  try {
    const url = new URL(value.trim());
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    return null;
  }
  return null;
}

export function imageUrl(value) {
  if (value === defaultAboutImage) return value;
  return typeof value === 'string' && /^(?:assets\/[\w-]+\.webp$|data:image\/webp;base64,[A-Za-z0-9+/]+=*$)/.test(value) ? value : '';
}
