import {createClient} from "npm:@supabase/supabase-js@2.119.2";

const url=Deno.env.get("SUPABASE_URL")!;
const secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const origins=(Deno.env.get("FIT_ALLOWED_ORIGINS") || "https://cvstudio.com.ar").split(",").map(value=>value.trim());
const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});

Deno.serve(async request=>{
  const origin=request.headers.get("origin") ?? "";
  const allowed=origins.includes(origin) ||
    /^http:\/\/(?:127\.0\.0\.1|localhost):\d{2,5}$/.test(origin);
  const headers={
    "Content-Type":"application/json",
    "Cache-Control":"no-store",
    "Access-Control-Allow-Origin":allowed?origin:origins[0],
    "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    "Vary":"Origin"
  };
  const json=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
  if(request.method==="OPTIONS") return new Response(null,{status:allowed?204:403,headers});
  if(request.method!=="POST" || (origin && !allowed)) return json(405,{error:"Solicitud no admitida."});
  try{
    const raw=await request.text();
    if(raw.length>2048)return json(413,{error:"Solicitud demasiado grande."});
    const body=JSON.parse(raw);
    const token=typeof body.token==="string"?body.token:"";
    const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
    const password=typeof body.password==="string"?body.password:"";
    const valid=/^[a-f0-9]{64}$/.test(token) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length<=254 &&
      Array.from(password).length>=12 && new TextEncoder().encode(password).length<=72;
    if(!valid)return json(400,{error:"Usá el correo de la invitación y una contraseña de al menos 12 caracteres."});
    const result=await admin.rpc("fit_can_activate_invite",{p_email:email,p_token:token});
    if(result.error)return json(503,{error:"No pudimos comprobar la invitación. Volvé a intentar."});
    if(result.data!==true)return json(403,{error:"La invitación no es válida para ese correo."});
    const {error}=await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{fit_invited:true}});
    if(error && error.code!=="email_exists" && error.code!=="user_already_exists")
      return json(503,{error:"No se pudo crear la cuenta. Si ya tenés una, probá ingresar."});
    return json(200,{ok:true});
  }catch{
    return json(400,{error:"Solicitud inválida."});
  }
});
