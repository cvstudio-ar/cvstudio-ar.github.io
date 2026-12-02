import {config} from './config.js';

if (!window.supabase?.createClient) throw new Error('No se pudo cargar el cliente de autenticación.');
export const db = window.supabase.createClient(config.url, config.publishableKey, {
  auth: {storage: window.sessionStorage, storageKey: 'fede-fit-private-auth-v1', flowType: 'pkce'}
});

export async function run(request) {
  const {data,error} = await request;
  if (error) throw error;
  return data;
}

export function download(filename, content, type='application/json') {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const link = document.createElement('a');
  link.href=url;
  link.download=filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url), 10000);
}
export function whatsapp(phone, message) {
  const digits=String(phone || '').replace(/\D/g, '');
  return 'https://wa.me/'+digits+'?text='+encodeURIComponent(message);
}
export const home = new URL('../', import.meta.url);
export const routes = {
  coach: new URL('entrenador/', import.meta.url),
  student: new URL('alumno/', import.meta.url),
  invite: new URL('invitacion/', import.meta.url),
  recovery: new URL('recuperar/', import.meta.url)
};
export function dateKey(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format(date);
}
export const when = date => new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Argentina/Buenos_Aires'}).format(new Date(date));
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
export function formValues(form) { return Object.fromEntries(new FormData(form)); }
export const titleByKind={training:'Entrenamiento',nutrition:'Alimentación',supplements:'Suplementación'};
export const stateLabel={sent:'Invitación enviada',created:'Invitación preparada',questionnaire_pending:'Cuestionario pendiente',received:'Cuestionario recibido',accepted:'Solicitud admitida',evaluation:'Pendiente de evaluación',active:'Alumno activo',paused:'Pausado',archived:'Archivado',revoked:'Revocada',expired:'Vencida'};
