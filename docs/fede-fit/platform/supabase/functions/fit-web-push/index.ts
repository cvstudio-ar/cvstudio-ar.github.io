
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import webpush from "npm:web-push@3.6.7";

const root = Deno.env.get("SUPABASE_URL") || "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const site = "https://cvstudio.com.ar";
const admin = createClient(root, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const categories = ["plans", "progress", "questions", "billing", "messages", "activity"];
const cors = {
  "Access-Control-Allow-Origin": site,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Cache-Control": "no-store" } });
}
async function store(action: string, owner: string | null = null, data: unknown = {}) {
  const { data: result, error } = await admin.rpc("fit_push_service", { p_action: action, p_user: owner, p_data: data });
  if (error) throw error;
  return result;
}
function validEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1024) return false;
  try {
    const endpoint = new URL(value);
    const hostname = endpoint.hostname;
    const allowed = hostname === "fcm.googleapis.com" || hostname === "updates.push.services.mozilla.com" ||
      hostname === "web.push.apple.com" || hostname.endsWith(".push.apple.com") || hostname.endsWith(".notify.windows.com");
    return allowed && endpoint.protocol === "https:" && !endpoint.username && !endpoint.password && !endpoint.port && !endpoint.hash;
  } catch { return false; }
}
function validSubscription(value: any) {
  return value && validEndpoint(value.endpoint) && /^[A-Za-z0-9_-]{86,88}$/.test(value.keys?.p256dh ?? "") &&
    /^[A-Za-z0-9_-]{21,24}$/.test(value.keys?.auth ?? "");
}
async function configuration() {
  const existing = await store("config");
  if (existing) return existing;
  const keys = webpush.generateVAPIDKeys();
  const job = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0")).join("");
  return store("install", null, { ...keys, job, url: root.replace(/\/$/, "") + "/functions/v1/fit-web-push" });
}
async function deliver(device: any, config: any, event: {key: string; destination: string; test?: boolean}) {
  if (!validSubscription(device)) return "expired";
  try {
    await webpush.sendNotification(device, JSON.stringify({
      key: event.key,
      url: event.destination,
      title: "FEDE AGUIRRE FIT",
      body: event.test ? "Las notificaciones están activas en este dispositivo." : "Tenés un aviso nuevo en tu espacio privado.",
    }), {
      TTL: 3600,
      urgency: "normal",
      timeout: 3500,
      vapidDetails: { subject: "mailto:cvstudioargentina@gmail.com", publicKey: config.publicKey, privateKey: config.privateKey },
    });
    return "sent";
  } catch (error: any) {
    if (error.statusCode === 404 || error.statusCode === 410) {
      await store("expired", null, { endpoint: device.endpoint });
      return "expired";
    }
    return "retry";
  }
}
async function dispatch(config: any) {
  const tasks = await store("dispatch");
  for (let i = 0; i < tasks.length; i += 5) {
    await Promise.all(tasks.slice(i, i + 5).map(async (task: any) => {
      const results = await Promise.all(task.devices.map((device: any) => deliver(device, config, {
        key: task.event_key, destination: task.destination,
      })));
      if (!results.includes("retry") || results.includes("sent")) {
        await store("complete", task.recipient, { key: task.event_key });
      }
    }));
  }
  return tasks.length;
}

Deno.serve(async req => {
  const origin = req.headers.get("origin");
  if (origin && origin !== site) return reply({ error: "Origen no autorizado." }, 403);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "Método no permitido." }, 405);
  try {
    const raw = await req.text();
    if (raw.length > 5000) return reply({ error: "Solicitud demasiado grande." }, 413);
    const input = JSON.parse(raw);
    if (input.action === "dispatch") {
      const config = await store("config");
      const secret = req.headers.get("x-fit-job");
      if (!config || !secret || secret !== config.job) return reply({ error: "Acceso no autorizado." }, 401);
      return reply({ tasks: await dispatch(config) });
    }
    const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply({ error: "Iniciá sesión para gestionar los avisos." }, 401);
    const { data: { user }, error } = await admin.auth.getUser(token);
    if (error || !user) return reply({ error: "La sesión no está disponible." }, 401);
    const owner = user.id;
    if (input.action === "config") {
      await store("preferences", owner, { endpoint: "" });
      return reply({ publicKey: (await configuration()).publicKey });
    }
    if (!validEndpoint(input.endpoint)) return reply({ error: "No se reconoció este dispositivo." }, 400);
    if (input.action === "subscribe") {
      if (!validSubscription(input.subscription) || input.subscription.endpoint !== input.endpoint ||
        !Array.isArray(input.categories) || input.categories.length > categories.length ||
        input.categories.some((key: string) => !categories.includes(key))) {
        return reply({ error: "Revisá las preferencias de avisos." }, 400);
      }
      await store("subscribe", owner, { endpoint: input.endpoint, subscription: input.subscription, categories: input.categories });
      return reply({ ok: true });
    }
    if (input.action === "unsubscribe") {
      await store("unsubscribe", owner, { endpoint: input.endpoint });
      return reply({ ok: true });
    }
    if (input.action === "preferences") return reply(await store("preferences", owner, { endpoint: input.endpoint }));
    if (input.action === "test") {
      const result = await store("test", owner, { endpoint: input.endpoint });
      const state = await deliver(result.device, await configuration(), { key: "test", destination: result.destination, test: true });
      return state === "sent" ? reply({ sent: true }) : reply({ error: "El servicio de avisos del dispositivo no respondió." }, 503);
    }
    return reply({ error: "Acción inválida." }, 400);
  } catch (error: any) {
    const message = error?.code === "22023" ? error.message : "No pudimos completar la acción. Intentá nuevamente.";
    return reply({ error: message }, error?.code === "22023" ? 400 : 500);
  }
});
