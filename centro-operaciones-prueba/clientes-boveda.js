(() => {
  'use strict';

  const categories=['Panel administrativo','Cloudflare','GitHub','Supabase','NIC Argentina','Correo electrónico','Hosting','Otros servicios'];
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const time=new Intl.DateTimeFormat('es-AR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Argentina/Buenos_Aires'});
  let authorization=null,actor=null,watchingAuth=false;
  function watchAuth(){
    if(watchingAuth)return;
    watchingAuth=true;
    window.cvstudioSupabase.auth.onAuthStateChange((event,session)=>{
      const next=session?.user?.id??null;
      if(event==='SIGNED_OUT'||(actor&&actor!==next))authorization=null;
      actor=next;
    });
  }
  function currentAuthorization(){
    if(authorization&&performance.now()>=authorization.until)authorization=null;
    return authorization;
  }
  const action=(label,command,id='')=>'<button type="button" class="button secondary small" data-vault-command="'+command+
    '" data-id="'+esc(id)+'">'+esc(label)+'</button>';
  const platform=value=>{
    try{
      const link=new URL(value);
      if(link.protocol!=='https:'||link.username||link.password||link.search||link.hash)return '';
      return '<a class="button secondary small" target="_blank" rel="noopener noreferrer" href="'+esc(link.href)+'">Abrir plataforma</a>';
    }catch{return '';}
  };
  async function request(body){
    const {data,error}=await window.cvstudioSupabase.functions.invoke('client-vault',{body});
    if(error){
      const response=error.context;
      const detail=typeof response?.json==='function'?await response.json().catch(()=>null):null;
      throw Object.assign(new Error(detail?.error||'La bóveda no está disponible en este momento. Volvé a intentar.'),{code:detail?.code});
    }
    return data;
  }

  function bind(root,target,archived){
    watchAuth();
    const events=new AbortController();
    const options={signal:events.signal};
    let items=[],pending=false,available=false,temporary=null,expiry;
    root.innerHTML='<div class="cw-header"><h3>Bóveda privada</h3><div data-vault-add></div></div>'+
      '<p>La bóveda guarda una copia cifrada. Guardar una contraseña acá no la aplica en la plataforma. Para accesos privados de CVStudio Master, usá el flujo institucional para actualizar y verificar la credencial.</p><p role="status" data-vault-message>Verificando acceso…</p>'+
      '<div data-vault-editor></div><div data-vault-list></div>';
    const select=selector=>root.querySelector(selector);
    const editor=()=>select('[data-vault-editor]');
    const say=message=>{select('[data-vault-message]').textContent=message;};
    const api=(operation,fields={})=>request({action:operation,target,...fields});

    function clearSecret(){
      clearTimeout(expiry);
      temporary=null;
      root.querySelectorAll('[data-vault-secret]').forEach(node=>node.replaceChildren());
    }
    function clearForm(){
      editor().querySelectorAll('input[type=password]').forEach(input=>{input.value='';});
      editor().replaceChildren();
    }
    function dispose(){
      clearSecret();
      clearForm();
      events.abort();
    }
    function show(item,mode){
      clearForm();
      editor().innerHTML='<section class="cw-item"><h4>'+esc(mode==='save'?(item?'Editar acceso':'Agregar acceso'):'Confirmar identidad')+
        '</h4>'+action('Cancelar','cancel')+'<form method="post" autocomplete="off" data-vault-form="'+mode+'" data-id="'+esc(item?.id)+'"></form></section>';
      const form=editor().querySelector('form');
      const values=item?.fields||{};
      if(mode==='save'){
        const field=(key,label,type,limit,required=false)=>'<label>'+label+'<input name="'+key+'" type="'+type+'" maxlength="'+limit+
          '" value="'+esc(values[key])+'"'+(required?' required':'')+'></label>';
        const drop=(key,label,variants)=>'<label>'+label+'<select name="'+key+'" required><option value="">Seleccionar</option>'+
          variants.map(value=>'<option'+(value===values[key]?' selected':'')+'>'+esc(value)+'</option>').join('')+'</select></label>';
        form.innerHTML='<div class="cw-fields">'+field('name','Nombre del acceso','text',120,true)+drop('category','Tipo de servicio',categories)+
          field('url','URL de acceso (HTTPS)','url',700)+field('username','Usuario','text',300)+field('email','Correo asociado','email',300)+
          drop('holder','Titularidad',['CVStudio','Cliente'])+
          '<label>'+ (item?'Contraseña nueva (opcional)':'Contraseña')+
          '<input name="secret" type="password" autocomplete="new-password" maxlength="1200"'+(item?'':' required')+'></label>'+
          '<label>Observaciones internas<textarea name="notes" maxlength="2000">'+esc(values.notes)+'</textarea></label></div>'+
          '<button class="button primary" type="submit">'+(item?'Guardar cambios':'Guardar acceso')+'</button>';
      } else {
        form.innerHTML='<p>Ingresá la contraseña con la que iniciás sesión como Dirección en este Centro. La validación habilita cinco minutos de consulta en esta sesión.</p>'+
          '<div class="cw-fields"><label>Contraseña de Dirección<input name="verification" type="password" autocomplete="current-password" required maxlength="512"></label></div>'+
          '<button class="button primary" type="submit">Validar identidad</button>';
      }
      form.querySelector('input').focus();
    }
    function draw(){
      select('[data-vault-add]').innerHTML=available?'<button type="button" class="button primary" data-vault-command="new">Agregar acceso</button>':'';
      select('[data-vault-list]').innerHTML=items.length?items.map(item=>{
        const info=item.fields;
        const entry=(label,value)=>value?'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>':'';
        return '<article class="cw-item"><h4>'+esc(info.name)+'</h4><dl class="cw-values">'+entry('Categoría',info.category)+
          entry('Titularidad',info.holder)+entry('Usuario',info.username)+entry('Correo',info.email)+
          entry('Última actualización',time.format(new Date(item.updated_at)))+entry('Observaciones',info.notes)+'</dl>'+
          '<div class="cw-actions">'+platform(info.url)+(info.username?action('Copiar usuario','copy-user',item.id):'')+
          (info.email?action('Copiar correo electrónico','copy-email',item.id):'')+
          (available?action('Copiar contraseña','copy',item.id)+action('Mostrar contraseña','reveal',item.id)+
            action('Editar','edit',item.id)+action('Eliminar','delete',item.id):'')+'</div>'+
          '<div class="cw-actions" data-vault-secret="'+esc(item.id)+'"></div></article>';
      }).join(''):'<p>Sin accesos guardados.</p>';
    }
    async function load(){
      items=await api('list');
      if(archived){say('Restaurá el cliente para administrar sus accesos.');draw();return;}
      try{available=(await api('status')).ready===true;}
      catch(error){say(error.message);draw();return;}
      say('');
      draw();
    }
    function renderSecret(item,password,mode){
      clearSecret();
      const destination=root.querySelector('[data-vault-secret="'+item.id+'"]');
      if(mode==='copy'){
        temporary={id:item.id,password};
        destination.innerHTML=action('Copiar ahora','copy-now',item.id)+action('Cancelar copia','hide',item.id);
      } else {
        const content=document.createElement('code');
        content.className='cw-secret';
        content.textContent=password;
        destination.replaceChildren(content);
        destination.insertAdjacentHTML('beforeend',action('Ocultar contraseña','hide',item.id));
      }
      expiry=setTimeout(clearSecret,Math.min(25000,Math.max(0,(authorization?.until??performance.now())-performance.now())));
    }
    async function consult(item,mode,validated=false){
      const access=currentAuthorization();
      if(!access){show(item,mode);return;}
      try{
        const response=await api(mode,{item:item.id,proof:access.proof});
        if(events.signal.aborted||!root.isConnected||document.hidden||currentAuthorization()!==access)return;
        clearForm();
        renderSecret(item,response.password,mode);
        say((validated?'Identidad validada por cinco minutos. ':'')+
          (mode==='copy'?'Elegí «Copiar ahora» para guardarla en el portapapeles.':'Podés ver la contraseña durante un máximo de 25 segundos.'));
      }catch(error){
        if(error.code!=='verification_required')throw error;
        if(authorization===access)authorization=null;
        if(events.signal.aborted||!root.isConnected||document.hidden)return;
        say('La validación de identidad venció. Volvé a validarla.');
        show(item,mode);
      }
    }
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){clearSecret();editor().querySelectorAll('input[type=password]').forEach(input=>{input.value='';});}
    },options);
    root.addEventListener('submit',async event=>{
      const form=event.target.closest('[data-vault-form]');
      if(!form)return;
      event.preventDefault();
      if(pending||!available)return;
      const submit=form.querySelector('button[type=submit]');
      pending=true;
      submit.disabled=true;
      try{
        const mode=form.dataset.vaultForm;
        const item=items.find(row=>row.id===form.dataset.id);
        if(mode==='save'){
          const fields={};
          for(const name of ['name','category','url','username','email','holder','notes'])fields[name]=form.elements.namedItem(name).value;
          const input=form.elements.namedItem('secret');
          const password=input.value;
          input.value='';
          await api('save',{item:item?.id,expected:item?.revision,fields,...(password?{password}:{})});
          if(!root.isConnected)return;
          clearForm();
          items=await api('list');
          if(!root.isConnected)return;
          draw();say('Acceso guardado en la bóveda. La plataforma conserva su contraseña actual.');
        } else if(item&&(mode==='copy'||mode==='reveal')){
          const input=form.elements.namedItem('verification');
          const verification=input.value;
          input.value='';
          const result=await api('verify',{verification});
          if(events.signal.aborted||!root.isConnected||document.hidden)return;
          if(typeof result?.proof!=='string'||!Number.isFinite(result.expiresIn)||result.expiresIn<=0)
            throw new Error('No se recibió la validación de identidad. Volvé a intentar.');
          authorization={proof:result.proof,until:performance.now()+result.expiresIn*1000};
          await consult(item,mode,true);
        }
      }catch(error){if(root.isConnected)say(error.message);}
      finally{pending=false;submit.disabled=false;}
    },options);
    root.addEventListener('click',async event=>{
      const control=event.target.closest('[data-vault-command]');
      if(!control||pending)return;
      const command=control.dataset.vaultCommand;
      const item=items.find(row=>row.id===control.dataset.id);
      try{
        if(command==='hide'){clearSecret();say('');return;}
        if(command==='cancel'){clearForm();clearSecret();say('');return;}
        if((command==='copy-user'||command==='copy-email')&&item){
          const email=command==='copy-email';
          await navigator.clipboard.writeText(email?item.fields.email:item.fields.username);
          say(email?'Correo electrónico copiado.':'Usuario copiado.');
          return;
        }
        if(!available)return;
        if(command==='copy-now'&&temporary&&temporary.id===item?.id){
          if(!currentAuthorization()){clearSecret();say('La validación de identidad venció. Volvé a validarla.');show(item,'copy');return;}
          try{await navigator.clipboard.writeText(temporary.password);}
          catch{say('El navegador bloqueó el portapapeles. Permití el acceso y volvé a intentar, o elegí «Mostrar contraseña».');return;}
          clearSecret();say('Contraseña copiada.');
          return;
        }
        clearSecret();say('');
        if(command==='new')show(null,'save');
        else if(command==='edit'&&item)show(item,'save');
        else if((command==='copy'||command==='reveal')&&item){
          pending=true;
          try{await consult(item,command);}
          finally{pending=false;}
        }
        else if(command==='delete'&&item&&confirm('¿Eliminar este acceso y su contraseña de la bóveda?')){
          pending=true;
          try{
            await api('delete',{item:item.id,expected:item.revision});
            if(!root.isConnected)return;
            clearForm();
            items=await api('list');
            if(root.isConnected){draw();say('Acceso eliminado de la bóveda.');}
          }finally{pending=false;}
        }
      }catch(error){if(root.isConnected)say(error.message);}
    },options);
    const mutation=new MutationObserver(()=>{
      if(root.isConnected)return;
      mutation.disconnect();
      dispose();
    });
    mutation.observe(document.getElementById('appMain')||root.parentNode,{childList:true,subtree:true});
    load().catch(error=>{if(root.isConnected)say(error.message);});
    return ()=>{mutation.disconnect();dispose();};
  }
  window.CVStudioClientVault={bind};
})();
