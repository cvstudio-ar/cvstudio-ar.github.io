import {createClient} from "npm:@supabase/supabase-js@2.119.2";

const url=Deno.env.get("SUPABASE_URL")!;
const config={auth:{persistSession:false,autoRefreshToken:false}};
const service=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,config);
const origins=(Deno.env.get("FIT_ALLOWED_ORIGINS") || "https://cvstudio.com.ar").split(",").map(s=>s.trim());
const validAlias=(value:string)=>/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(value);
const validId=(value:string)=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const validSecret=(value:string)=>Array.from(value).length>=12 && new TextEncoder().encode(value).length<=72;
const asText=(value:unknown)=>typeof value==="string"?value:"";

Deno.serve(async request=>{
  const origin=request.headers.get("origin") || "";
  const headers={
    "Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Vary":"Origin",
    "Access-Control-Allow-Origin":origins.includes(origin)?origin:origins[0],
    "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods":"POST, OPTIONS"
  };
  const json=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
  const fail=(status:number,error:string)=>json(status,{error});
  if(origin && !origins.includes(origin))return fail(403,"Origen no autorizado.");
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST")return fail(405,"Método no permitido.");

  try{
    const raw=await request.text();
    if(raw.length>4096)return fail(413,"Solicitud demasiado grande.");
    const body=JSON.parse(raw);
    const username=asText(body.username).trim().toLowerCase();
    const password=asText(body.password);
    if(body.action==="login"){
      if(!validAlias(username) || !password || new TextEncoder().encode(password).length>72)return fail(401,"Usuario o contraseña incorrectos.");
      const resolved=await service.rpc("fit_staff_identity",{p_username:username});
      if(resolved.error)return fail(503,"No pudimos iniciar sesión. Reintentá en un momento.");
      const auth=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,config);
      const login=await auth.auth.signInWithPassword({email:resolved.data || "acceso-no-asignado@example.invalid",password});
      if(login.error?.status===429)return fail(429,"Demasiados intentos. Esperá un momento y volvé a intentar.");
      if(!resolved.data || !login.data.session || login.error)return fail(401,"Usuario o contraseña incorrectos.");
      return json(200,{access_token:login.data.session.access_token,refresh_token:login.data.session.refresh_token});
    }

    const bearer=request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if(!bearer || bearer.split(".").length!==3)return fail(401,"Iniciá sesión para continuar.");
    const account=await service.auth.getUser(bearer);
    if(account.error || !account.data.user)return fail(401,"La sesión ya no es válida.");
    const actor=account.data.user.id;
    const payload=JSON.parse(atob(bearer.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
    if(!validId(asText(payload.session_id)))return fail(401,"La sesión ya no es válida.");
    const session=await service.rpc("fit_staff_session",{p_user:actor,p_session:payload.session_id});
    if(session.error || !session.data)return fail(401,"La sesión ya no es válida.");
    const membership=await service.from("fit_staff").select("*").eq("user_id",actor).maybeSingle();
    const self=membership.data;
    if(membership.error || !self?.enabled || self.archived_at)return fail(403,"Tu acceso no está habilitado.");
    if(body.action==="change"){
      if(!self.must_change || !validSecret(password))return fail(400,"Elegí una clave nueva de 12 caracteres como mínimo y hasta 72 bytes.");
      // Verify that the replacement differs from the temporary credential.
      const temporary=asText(body.temporary);
      if(!temporary || temporary===password)return fail(400,"Elegí una clave distinta de la temporal.");
      const auth=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,config);
      const proof=await auth.auth.signInWithPassword({email:account.data.user.email!,password:temporary});
      if(proof.error || proof.data.user?.id!==actor)return fail(400,"La contraseña temporal es incorrecta.");
      const updated=await service.auth.admin.updateUserById(actor,{password});
      if(updated.error)return fail(400,"Supabase rechazó la nueva contraseña. Elegí otra.");
      const revoked=await service.rpc("fit_staff_revoke",{p_user:actor});
      if(revoked.error)return fail(503,"Contactá al administrador para completar el cambio.");
      const unlocked=await service.from("fit_staff").update({must_change:false}).eq("user_id",actor);
      if(unlocked.error)return fail(503,"Contactá al administrador para habilitar el acceso.");
      return json(200,{ok:true});
    }

    if(self.role!=="admin" || self.must_change)return fail(403,"Solo el administrador principal puede gestionar usuarios.");
    if(body.action==="list"){
      const rows=await service.rpc("fit_staff_list");
      return rows.error?fail(503,"No se pudo consultar el listado."):json(200,{users:rows.data});
    }
    const allowedRole=["coach","viewer"].includes(body.role);
    const name=asText(body.name).trim();
    if(body.action==="create"){
      const email=asText(body.email).trim().toLowerCase();
      if(!name || name.length>100 || !validAlias(username) || !allowedRole || !validSecret(password) ||
        email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return fail(400,"Revisá el nombre, usuario, correo, permiso y contraseña temporal.");
      const created=await service.auth.admin.createUser({
        email,password,email_confirm:true,app_metadata:{fit_coach_bootstrap:true}
      });
      if(created.error || !created.data.user)return fail(409,"No se pudo crear la cuenta. Verificá que el correo esté disponible.");
      const id=created.data.user.id;
      const profile=await service.from("fit_coaches").insert({user_id:id,display_name:name});
      const access=profile.error?null:await service.from("fit_staff").insert({user_id:id,username,role:body.role,enabled:true});
      if(profile.error || !access || access.error){
        await service.auth.admin.deleteUser(id);
        return fail(409,"No se pudo registrar el perfil. Verificá que el nombre de usuario esté disponible.");
      }
      return json(201,{ok:true});
    }

    const id=asText(body.id);
    if(!validId(id) || id===actor)return fail(403,"La cuenta principal está protegida.");
    const target=await service.from("fit_staff").select("*").eq("user_id",id).maybeSingle();
    if(target.error || !target.data || target.data.role==="admin" || target.data.archived_at)return fail(404,"La cuenta no está disponible.");
    if(body.action==="update"){
      if(!name || name.length>100 || !validAlias(username) || !allowedRole)return fail(400,"Revisá el nombre, usuario y permiso.");
      const updates=await service.from("fit_staff").update({username,role:body.role}).eq("user_id",id);
      if(updates.error)return fail(409,"No se pudo actualizar el acceso. El usuario podría estar ocupado.");
      const profile=await service.from("fit_coaches").update({display_name:name}).eq("user_id",id);
      if(profile.error)return fail(503,"Se actualizaron los permisos. Reintentá guardar el nombre.");
      return json(200,{ok:true});
    }
    if(body.action==="access" || body.action==="archive"){
      if(body.action==="access" && typeof body.enabled!=="boolean")return fail(400,"Elegí un estado válido.");
      const enabled=body.action==="access" && body.enabled===true;
      const update=await service.from("fit_staff").update({enabled,...(body.action==="archive"?{archived_at:new Date().toISOString()}:{})}).eq("user_id",id);
      if(update.error)return fail(503,"No se pudo registrar el estado de acceso.");
      if(!enabled){
        const revoked=await service.rpc("fit_staff_revoke",{p_user:id});
        if(revoked.error)return fail(503,"El acceso está bloqueado. Reintentá para cerrar las sesiones.");
      }
      return json(200,{ok:true});
    }
    if(body.action==="reset"){
      if(!validSecret(password))return fail(400,"La clave temporal debe tener al menos 12 caracteres y hasta 72 bytes.");
      const flag=await service.from("fit_staff").update({must_change:true}).eq("user_id",id);
      if(flag.error)return fail(503,"No se pudo iniciar el restablecimiento.");
      const revoked=await service.rpc("fit_staff_revoke",{p_user:id});
      const updated=revoked.error?null:await service.auth.admin.updateUserById(id,{password});
      if(!updated || updated.error)return fail(503,"El acceso quedó bloqueado hasta que reintentes el restablecimiento.");
      return json(200,{ok:true});
    }
    return fail(400,"Acción no reconocida.");
  }catch{
    return fail(400,"No se pudo procesar la solicitud.");
  }
});
