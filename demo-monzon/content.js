const storageKey = 'cvstudio.demo-monzon.content.v1';
export const defaultAboutImage = 'assets/taller-transparente.png';

const defaults = {
  heroLead: 'Cortinas metálicas',
  heroHighlight: 'a medida.',
  heroDescription: 'Seguridad y resistencia para comercios, industrias y hogares. Fabricamos, instalamos y automatizamos cortinas según las necesidades de cada espacio.',
  heroImage: 'assets/portada.webp',
  aboutTitle: 'Monzón Cortinas Metálicas',
  aboutText: 'Fabricamos, instalamos, reparamos y automatizamos cortinas metálicas. Te asesoramos para elegir una solución acorde a las dimensiones y al uso de tu espacio.',
  aboutImage: defaultAboutImage,
  logo: 'assets/logo.webp',
  red: '#d50000',
  graphite: '#292b30',
  location: 'Francisco Álvarez, Moreno, Buenos Aires',
  phone: '+54 9 11 2823-5850',
  urgent: '+54 9 11 3689-7146',
  email: 'cortinasmonzon@gmail.com',
  otherEmail: 'info@monzoncortinasmetalicas.com.ar',
  message: 'Hola, estoy interesado en solicitar información y un presupuesto para una cortina metálica',
  facebook: 'https://www.facebook.com/cortinasmonzon',
  instagram: 'https://www.instagram.com/cmetalicasmonzon/',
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

export const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export function readContent() {
  try {
    const data = { ...structuredClone(defaults), ...JSON.parse(localStorage.getItem(storageKey)) };
    if (data.aboutImage === 'assets/taller.webp') data.aboutImage = defaultAboutImage;
    return data;
  } catch {
    return structuredClone(defaults);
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
