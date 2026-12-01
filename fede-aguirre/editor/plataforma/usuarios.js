import {db,esc,formValues,when} from './api.js';

export async function staffAction(body){
  const {data,error}=await db.functions.invoke('fit-staff',{body});
  if(!error)return data;
  const response=error.context;
  const detail=response instanceof Response?await response.json().catch(()=>null):null;
  throw new Error(detail?.error || 'No se pudo contactar al servicio de usuarios. Volvé a intentar.');
}

export function passwordToggle(parent){
  for(const button of parent.querySelectorAll('[data-password-toggle]')){
    button.onclick=()=>{
      const input=parent.querySelector('#'+button.dataset.passwordToggle);
      const visible=input.type==='password';
      input.type=visible?'text':'password';
      button.textContent=visible?'Ocultar':'Mostrar';
      button.setAttribute('aria-pressed',String(visible));
    };
  }
}

const passwordField=(id,name,label)=>'<label for="'+id+'"><span>'+label+'</span></label>'+
  '<div class="password-field"><input id="'+id+'" type="password" name="'+name+
  '" minlength="12" maxlength="72" autocomplete="new-password" required>'+
  '<button type="button" data-password-toggle="'+id+'" aria-controls="'+id+'" aria-pressed="false">Mostrar</button></div>';

export function changeTemporary(host,feedback,done){
  host.innerHTML='<section class="panel narrow"><h1>Cambiá la contraseña temporal</h1>'+
    '<p>Elegí una contraseña nueva de al menos 12 caracteres para habilitar tu espacio de trabajo.</p><form>'+
    passwordField('temporal','temporary','Contraseña temporal')+passwordField('nueva','password','Nueva contraseña')+
    passwordField('confirmacion','confirmation','Repetí la contraseña')+
    '<p><button class="primary" type="submit">Guardar contraseña</button></p></form></section>';
  passwordToggle(host);
  host.querySelector('form').onsubmit=async event=>{
    event.preventDefault();
    const values=formValues(event.target),submit=event.submitter;
    if(values.password!==values.confirmation){feedback('Las contraseñas nuevas no coinciden.',true);return;}
    submit.disabled=true;
    try{
      await staffAction({action:'change',temporary:values.temporary,password:values.password});
      await db.auth.signOut({scope:'local'});
      feedback('Contraseña actualizada. Volvé a ingresar con tu nueva contraseña.');
      await done();
    }catch(error){feedback(error.message,true);}
    finally{submit.disabled=false;}
  };
}

const roles={admin:'Administrador principal',coach:'Entrenador · edición',viewer:'Entrenador · solo lectura'};
const permitted=role=>'<label><span>Permiso</span><select name="role">'+['coach','viewer'].map(key=>
  '<option value="'+key+'"'+(role===key?' selected':'')+'>'+roles[key]+'</option>').join('')+'</select></label>';
const field=(name,label,value='',type='text',attributes='')=>'<label><span>'+label+'</span><input type="'+type+
  '" name="'+name+'" value="'+esc(value)+'" required '+attributes+'></label>';
const aliasField=value=>field('username','Usuario',value,'text','minlength="3" maxlength="32" pattern="[A-Za-z0-9][A-Za-z0-9_.\u002D]{2,31}" autocomplete="off"');
const btn=(action,label,id)=>'<button type="button" data-user-action="'+action+'" data-id="'+id+'">'+label+'</button>';

export async function userManagement(host,feedback){
  let selected=null,mode='create',users=[];
  function render(){
    const current=users.find(row=>row.id===selected);
    const edit=mode==='edit' && current;
    const reset=mode==='reset' && current;
    host.innerHTML='<div class="management-grid"><section class="panel"><h1>Gestión de usuarios</h1>'+
      '<p>Las fechas y los permisos corresponden al espacio de FEDE AGUIRRE FIT.</p>'+
      '<div class="management-list">'+users.map(row=>{
        const status=row.archived_at?'Eliminado':!row.enabled?'Desactivado':row.must_change?'Cambio de contraseña pendiente':'Activo';
        return '<article><h3>'+esc(row.name)+'</h3><p>'+esc(row.username)+' · '+esc(row.email)+'</p><p>'+
          esc(roles[row.role])+' · '+status+'</p><dl><dt>Creación</dt><dd>'+esc(when(row.created_at))+'</dd>'+
          '<dt>Último acceso</dt><dd>'+esc(row.last_access?when(row.last_access):'Todavía no ingresó')+'</dd></dl>'+
          (row.role==='admin'||row.archived_at?'':'<div class="actions">'+btn('edit','Editar',row.id)+
            btn('reset','Restablecer contraseña',row.id)+btn('access',row.enabled?'Desactivar':'Activar',row.id)+
            btn('archive','Eliminar acceso',row.id)+'</div>')+'</article>';
      }).join('')+'</div></section><section class="panel"><h2>'+
      (reset?'Restablecer contraseña':edit?'Editar usuario':'Crear usuario')+'</h2>'+
      (current?'<p>'+esc(current.email)+'</p>':'')+
      '<form data-user-form="'+(reset?'reset':edit?'update':'create')+'">'+
      (reset?'':field('name','Nombre visible',edit?current.name:'','text','maxlength="100"')+
        aliasField(edit?current.username:'')+(!edit?field('email','Correo electrónico','','email','maxlength="254"'):'')+
        permitted(edit?current.role:'coach'))+
      (!edit?passwordField('gestion-temporal','password','Contraseña temporal')+
        '<p class="muted">Compartila por un canal privado. El usuario deberá cambiarla la primera vez.</p>':'')+
      '<div class="actions"><button class="primary" type="submit">'+(reset?'Restablecer':edit?'Guardar cambios':'Crear usuario')+'</button>'+
      (current?btn('create','Volver a crear',''):'')+'</div></form></section></div>';
    passwordToggle(host);
  }
  async function reload(){users=(await staffAction({action:'list'})).users;render();}
  const click=async event=>{
    const button=event.target.closest('[data-user-action]');
    if(!button)return;
    const {userAction:action,id}=button.dataset;
    if(['create','edit','reset'].includes(action)){selected=id;mode=action;render();return;}
    const row=users.find(user=>user.id===id);
    if(!row)return;
    if(action==='archive'&&!confirm('¿Eliminar el acceso de '+row.name+'? Sus trabajos se conservan.'))return;
    button.disabled=true;
    try{
      await staffAction({action,id,enabled:!row.enabled});
      if(action==='archive'&&selected===id){mode='create';selected=null;}
      await reload();
      feedback(action==='archive'?'Acceso eliminado.':row.enabled?'Acceso desactivado.':'Acceso activado.');
    }catch(error){feedback(error.message,true);}finally{button.disabled=false;}
  };
  const submit=async event=>{
    const form=event.target,action=form.dataset.userForm;
    if(!action)return;
    event.preventDefault();
    const button=event.submitter;
    button.disabled=true;
    try{
      await staffAction({...formValues(form),action,id:selected});
      selected=null;mode='create';
      await reload();
      feedback(action==='create'?'Usuario creado.':action==='reset'?'Contraseña temporal restablecida.':'Cambios guardados.');
    }catch(error){feedback(error.message,true);}finally{button.disabled=false;}
  };
  await reload();
  host.addEventListener('click',click);
  host.addEventListener('submit',submit);
  return ()=>{host.removeEventListener('click',click);host.removeEventListener('submit',submit);};
}
