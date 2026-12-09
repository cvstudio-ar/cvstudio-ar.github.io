import { modules } from './schema.js';
import { seed } from './seed.js';

export const dynamicRoutes=['noticia','vista-previa','disciplina','categoria','transmision','video','entrevista','album','campana'];
export function browserHref(base,route){
 const parts=route.match(/^([^/?]+)\/([^/?]+)\/$/);
 return parts && dynamicRoutes.includes(parts[1]) ? base+parts[1]+'/?id='+encodeURIComponent(parts[2]) : base+route;
}
export function initialState(){
 const defaults=seed();
 return {records:Object.fromEntries(Object.keys(modules).map(key=>[key,defaults[key] || []])),
  files:{},activity:[],metrics:[],session:null,draft:null};
}
