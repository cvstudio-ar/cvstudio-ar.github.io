import {esc} from './api.js';

const moments=[
  [/\bdesayun\w*\b/,'breakfast','<path d="M3 15h18M5 12a7 7 0 0 1 14 0M12 2v2M4 5l2 2m14-2-2 2M5 19h14"/>'],
  [/\b(almuerz\w*|mediodia|comida principal)\b/,'lunch','<circle cx="12" cy="12" r="7"/><path d="M9 12h6M12 9v6M3 12h2m14 0h2"/>'],
  [/\bmeriend\w*\b/,'tea','<path d="M4 8h12v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Zm12 1h3a2 2 0 0 1 0 4h-3M3 20h15M8 3v2m4-2v2"/>'],
  [/\b(cen[ar]\w*|nocturn\w*)\b/,'dinner','<path d="M20 15a8 8 0 0 1-11-11 8 8 0 1 0 11 11ZM17 3v4m-2-2h4"/>'],
  [/\b(colacion\w*|snack\w*|tentempie\w*|refrigerio\w*)\b/,'snack','<path d="M12 8c-2-2-7-2-7 3 0 4 2 8 5 8 1 0 1-1 2-1s1 1 2 1c3 0 5-4 5-8 0-5-5-5-7-3Zm0 0c0-2 1-4 4-5"/>']
];
const fallback=['meal','<path d="M3 3v5a3 3 0 0 0 6 0V3M6 3v18m14-18c-4 4-5 7-5 10h5m0-10v18"/>'];
const groups={
  produce:['Frutas y verduras','<path d="M12 7c-2-2-7-1-7 4 0 5 2 8 5 8l2-1 2 1c3 0 5-3 5-8 0-5-5-6-7-4Zm0 0c0-2 2-4 4-4"/>'],
  grains:['Cereales y derivados','<path d="M12 21V4m0 6c-4 0-6-2-6-5 3 0 6 2 6 5Zm0 4c4 0 6-2 6-5-3 0-6 2-6 5Zm0 3c-4 0-6-2-6-5 3 0 6 2 6 5Z"/>'],
  proteins:['Fuentes de proteína','<path d="M12 3c-4 0-8 8-8 12a8 6 0 0 0 16 0c0-4-4-12-8-12Z"/>'],
  dairy:['Lácteos','<path d="m7 3-3 5v13h16V8l-4-5H7Zm-3 5h16m-5 0v13"/>'],
  fats:['Grasas y aceites','<path d="M12 3c4 5 7 8 7 12a7 7 0 0 1-14 0c0-4 3-7 7-12Z"/>'],
  drinks:['Bebidas','<path d="m5 3 2 18h10l2-18H5Zm1 8c3-2 4 2 7 0s4-1 5 0"/>']
};
const supplementMark=['supplement','<path d="M8 3h8v4H8zm1 4v3l-3 3v6a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-6l-3-3V7m-9 8h12"/>'];

function icon(type,path){
  return '<span class="meal-icon" data-moment="'+type+'" aria-hidden="true">'+
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" focusable="false">'+path+'</svg></span>';
}
export const supplementIcon=()=>icon(...supplementMark);
export const foodGroupOptions=selected=>'<option value="">Sin grupo</option>'+
  Object.entries(groups).map(([key,[name]])=>'<option value="'+key+'"'+(key===selected?' selected':'')+'>'+name+'</option>').join('');

export function mealIcon(name){
  const normalized=String(name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const match=moments.find(([pattern])=>pattern.test(normalized));
  const [type,path]=match?match.slice(1):fallback;
  return icon(type,path);
}

function renderFood(entry){
  const portion=[entry.quantity,entry.unit].filter(Boolean).join(' ');
  const group=Object.hasOwn(groups,entry.group)?groups[entry.group]:null;
  return '<li class="nutrition-food"><div class="nutrition-food-line">'+(group?icon('food-group',group[1]):'')+
    '<strong>'+esc(entry.food)+(group?'<small class="nutrition-group">'+group[0]+'</small>':'')+'</strong>'+
    (portion?'<span class="nutrition-portion">'+esc(portion)+'</span>':'')+'</div>'+
    (entry.alternative?'<p><b>Alternativa</b> '+esc(entry.alternative)+'</p>':'')+'</li>';
}

function renderMeal(meal){
  const foods=(meal.foods || []).filter(entry=>entry.food);
  return '<article class="nutrition-meal"><div class="nutrition-meal-head">'+mealIcon(meal.name)+
    '<h4>'+esc(meal.name || 'Comida')+'</h4>'+
    (meal.time?'<time>'+esc(meal.time)+'</time>':'')+'</div>'+
    (foods.length?'<ul class="nutrition-foods">'+foods.map(renderFood).join('')+'</ul>':'')+
    (meal.notes?'<div class="nutrition-notes"><b>Preparación y observaciones</b><p>'+esc(meal.notes)+'</p></div>':'')+
    '</article>';
}

export function nutritionPreview(data){
  const days=(data.days || []).filter(day=>day.meals?.length);
  const professional=[data.professional,data.registration].filter(Boolean).join(' · ');
  return '<div class="nutrition-plan">'+
    (professional?'<p class="nutrition-professional">'+esc(professional)+'</p>':'')+
    note('Indicaciones generales',data.instructions)+note('Hidratación',data.hydration)+
    (days.length?days.map(day=>'<section class="nutrition-plan-day"><h3>'+esc(day.day)+'</h3>'+
      '<div class="nutrition-meals">'+day.meals.map(renderMeal).join('')+'</div></section>').join(''):
      '<p>Todavía no hay comidas cargadas en este plan.</p>')+'</div>';
}

function note(title,value){
  return value?'<div class="nutrition-notes"><b>'+title+'</b><p>'+esc(value)+'</p></div>':'';
}
export function supplementsPreview(data){
  return '<div class="nutrition-plan">'+(data.professional?'<p class="nutrition-professional">'+esc(data.professional)+'</p>':'')+
    '<div class="nutrition-meals">'+(data.items || []).map(item=>{
      const amount=[item.amount,item.unit].filter(Boolean).join(' ');
      const details=[amount,item.time,item.moment,item.frequency,item.duration,item.state==='paused'?'Suspendido':'Activo'].filter(Boolean);
      return '<article class="nutrition-meal"><div class="nutrition-meal-head">'+supplementIcon()+'<h4>'+esc(item.name)+'</h4></div>'+
        '<p class="supplement-details">'+details.map(esc).join(' · ')+'</p>'+note('Indicaciones particulares',item.notes)+'</article>';
    }).join('')+'</div></div>';
}
