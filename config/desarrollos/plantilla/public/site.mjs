const choose=selector=>document.querySelector(selector);
const status=text=>{choose('[data-status]').textContent=text;};
let token='', items=[];
async function api(path,method='GET',body){
  const headers=new Headers();
  if(token)headers.set('Authorization',`Bearer ${token}`);
  if(body && !(body instanceof File)){headers.set('Content-Type','application/json');body=JSON.stringify(body);}
  const response=await fetch(`/api/${path}`,{method,headers,body});
  if(response.ok && path.startsWith('admin/files/'))return response.blob();
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Operación no disponible');
  return result;
}
function element(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
function showItems(admin){
  const editor=choose('[data-editor]');
  const cards=items.map(item=>{
    const card=element('article','');card.className='card';
    card.append(element('h3',item.title),element('p',item.body),element('p',item.detail));
    if(admin){const edit=element('button','Editar');edit.addEventListener('click',()=>{
      for(const key of ['id','title','body','detail'])editor.elements[key].value=item[key];
      editor.elements.published.checked=Boolean(item.published);editor.elements.title.focus();
    });card.append(edit);}
    return card;
  });
  choose('[data-items]').replaceChildren(...(cards.length?cards:[element('p','Todavía no hay fichas.')]));
}
async function refresh(){
  const [next,files,inquiries]=await Promise.all([api('admin/items'),api('admin/files'),api('admin/inquiries')]);
  items=next;showItems(true);
  choose('[data-files]').replaceChildren(...files.map(file=>{
    const button=element('button',`Descargar ${file.label}`);
    button.onclick=async()=>{try{const url=URL.createObjectURL(await api(`admin/files/${file.id}`));const a=element('a','');a.href=url;a.download=file.label;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(error){status(error.message);}};
    return button;
  }));
  choose('[data-inbox]').replaceChildren(...inquiries.map(item=>element('p',item.message)));
}
function handle(selector,callback){choose(selector)?.addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget;const button=form.querySelector('button');button.disabled=true;
  try{await callback(form,Object.fromEntries(new FormData(form)));}catch(error){status(error.message);}finally{button.disabled=false;}
});}
async function initialize(){
  const project=await api('project');
  document.title=project.name;
  document.querySelectorAll('[data-name]').forEach(node=>{node.textContent=project.name;});
  if(document.body.hasAttribute('data-admin')){
    choose('[data-entity]').textContent=project.entity;
    handle('[data-auth]',async(form,values)=>{token=values.key;try{await refresh();}catch(error){token='';throw error;}form.reset();form.hidden=true;choose('[data-console]').hidden=false;status('');});
    choose('[data-logout]').onclick=()=>{token='';location.reload();};
    handle('[data-editor]',async(form,values)=>{await api('admin/items','POST',{...values,published:form.elements.published.checked});form.reset();await refresh();status('Ficha guardada.');});
    handle('[data-upload]',async(form,values)=>{await api('admin/files','POST',values.file);form.reset();await refresh();status('Archivo guardado.');});
  }else{
    choose('[data-cta]').textContent=project.callToAction;
    items=await api('items');showItems(false);
    choose('[data-inquiry-items]').append(...items.map(item=>new Option(item.title,item.id)));
    handle('[data-inquiry]',async(form,values)=>{await api('inquiries','POST',values);form.reset();status('Consulta registrada.');});
  }
}
initialize().catch(error=>status(error.message));
