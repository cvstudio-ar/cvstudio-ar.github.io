export const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const slugify = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export const ordered = rows => [...rows].sort((a,b)=>(a.order ?? 999)-(b.order ?? 999));
export const visible = rows => ordered(rows.filter(v=>v.visible!==false));
export const published = rows => rows.filter(v=>['Publicada','Programada'].includes(v.status) && Date.parse(v.date+'-03:00')<=Date.now());
export const current = row => row && row.visible!==false && (!row.start || Date.parse(row.start+'-03:00')<=Date.now()) && (!row.end || Date.parse(row.end+'-03:00')>Date.now());
export const dateText = (value,opts={day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}) =>
  Number.isFinite(Date.parse(value+'-03:00')) ? new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Buenos_Aires',...opts}).format(new Date(value+'-03:00')) : '';
export const argentinaToday = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format(new Date());
export const sortDate = rows => [...rows].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
export const url = value => {
  if(!value) return '';
  try { const u=new URL(value); return ['https:','http:'].includes(u.protocol) && !u.username && !u.password ? u.href : ''; }
  catch {return '';}
};
export function youtube(value){
  const parsed=url(value);
  if(!parsed) return '';
  const u=new URL(parsed);
  const id=u.hostname==='youtu.be' ? u.pathname.split('/')[1] :
    ['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname) ?
      u.searchParams.get('v') || u.pathname.match(/^\/(?:live|embed|shorts)\/([^/]+)/)?.[1] : '';
  return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : '';
}
export function sanitizeRich(value){
  const tags=new Set(['p','br','div','h2','h3','strong','b','i','em','ul','ol','li','blockquote','u']);
  return String(value ?? '').split(/(<[^>]*>)/g).map((piece,i)=>{
    if(i%2===0) return escape(piece).replace(/&amp;(amp|lt|gt|quot|nbsp|#39);/g,'&$1;');
    const m=piece.match(/^<(\/?)\s*([a-z0-9]+)\b[^>]*>$/i);
    return m && tags.has(m[2].toLowerCase()) ? '<'+m[1]+m[2].toLowerCase()+'>' : '';
  }).join('');
}
export function computeStandings(league,state){
  const teams=new Map((league?.teams || []).map(team=>[team,{team,PJ:0,PG:0,PE:0,PP:0,AF:0,EC:0,PTS:0}]));
  for(const m of state.matches){
    if(m.league!==league.id || m.status!=='Finalizado' || m.homeScore==null || m.awayScore==null) continue;
    const a=teams.get(m.home), b=teams.get(m.away);
    if(!a || !b) continue;
    for(const [row,scored,against] of [[a,m.homeScore,m.awayScore],[b,m.awayScore,m.homeScore]]){
      row.PJ++; row.AF+=scored; row.EC+=against;
      const [column,points]=scored>against ? ['PG',league.win ?? 3] : scored===against ? ['PE',league.draw ?? 1] : ['PP',league.loss ?? 0];
      row[column]++; row.PTS+=points;
    }
  }
  for(const adj of state.adjustments.filter(a=>a.league===league.id && teams.has(a.team))){
    const row=teams.get(adj.team);
    for(const key of ['PJ','PG','PE','PP','AF','EC','PTS']) row[key]+=adj[key] || 0;
  }
  return [...teams.values()].map(r=>({...r,DIF:r.AF-r.EC})).sort((a,b)=>b.PTS-a.PTS || b.DIF-a.DIF || b.AF-a.AF ||
    (state.teams.find(t=>t.id===a.team)?.title || '').localeCompare(state.teams.find(t=>t.id===b.team)?.title || '','es'));
}
