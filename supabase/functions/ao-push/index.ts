// Avenir Origin · notifications sur le téléphone et l'ordinateur (Web Push, sans service extérieur).
// Les clés VAPID sont créées ici au premier usage et gardées dans la table ao_kv (inaccessible à l'appli).
// « Verify JWT » désactivé : ?a=send (appelé par la base à chaque nouvelle alerte) n'envoie que des alertes existantes pas encore envoyées ;
// les actions d'abonnement vérifient le compte de l'équipe dans le code.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
// Compte avec double authentification active : le code à 6 chiffres doit avoir été donné (niveau aal2 du jeton, déjà vérifié par getUser).
// deno-lint-ignore no-explicit-any
const mfaOk = (tok: string, u: any) => {
  if (!(u?.factors || []).some((f: { status?: string }) => f.status === "verified")) return true;
  try { const p = tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); const c = JSON.parse(atob(p + "=".repeat((4 - p.length % 4) % 4))); return c.aal === "aal2" || (c.amr || []).some((m: { method?: string }) => m && m.method === "passkey"); } catch { return false; }
};

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const KINDS = ["devis_ouvert", "devis_signe", "devis_refuse", "commande", "paiement", "client", "facture_recue"];
const SITE = () => (Deno.env.get("APP_URL") || "https://69140cb.github.io/avenir-origin/").replace(/\/?$/, "/");

async function getAdmin() {
  const url = Deno.env.get("SUPABASE_URL")!;
  const keys: string[] = [];
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); if (k.default) keys.push(k.default); keys.push(...(Object.values(k) as string[])); } catch { /* rien */ }
  const sr = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); if (sr) keys.push(sr);
  for (const k of [...new Set(keys)]) {
    const c = createClient(url, k, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await c.from("ao_members").select("id").limit(1);
    if (!error && data && data.length) return c;
  }
  return null;
}
// deno-lint-ignore no-explicit-any
async function vapid(admin: any) {
  const { data } = await admin.from("ao_kv").select("k,v").in("k", ["vapid_public", "vapid_private"]);
  let pub = data?.find((x: { k: string }) => x.k === "vapid_public")?.v, prv = data?.find((x: { k: string }) => x.k === "vapid_private")?.v;
  if (!pub || !prv) {
    const k = webpush.generateVAPIDKeys(); pub = k.publicKey; prv = k.privateKey;
    await admin.from("ao_kv").upsert([{ k: "vapid_public", v: pub }, { k: "vapid_private", v: prv }]);
  }
  webpush.setVapidDetails("mailto:" + (Deno.env.get("MAIL_FROM") || "contact@avenir-origin.com"), pub, prv);
  return pub as string;
}
// deno-lint-ignore no-explicit-any
async function push(admin: any, s: any, msg: Record<string, unknown>) {
  try {
    await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 86400, urgency: "high" });
    await admin.from("ao_push_subs").update({ last_ok: new Date().toISOString(), fails: 0 }).eq("endpoint", s.endpoint);
    return true;
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode || 0;
    if (code === 404 || code === 410) await admin.from("ao_push_subs").delete().eq("endpoint", s.endpoint); // abonnement retiré du téléphone
    else await admin.from("ao_push_subs").update({ fails: (s.fails || 0) + 1 }).eq("endpoint", s.endpoint);
    return false;
  }
}

// Page ouverte quand on touche la notification
// deno-lint-ignore no-explicit-any
const linkFor = (e: any) => {
  const k = String(e.kind || ""), ref = String(e.ref || "").replace(/[^0-9]/g, "");
  if (k.startsWith("devis_") && ref) return "#gestion/devis/" + ref;
  if (k === "commande" || k === "paiement") return "#gestion/commandes";
  if (k === "client") return /^📝/.test(String(e.title || "")) ? "#gestion/prospection" : "#gestion/entreprises";
  return "#gestion";
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const admin = await getAdmin();
  if (!admin) return out({ error: "Clé serveur Supabase indisponible" }, 500);
  const a = new URL(req.url).searchParams.get("a") || "";
  // deno-lint-ignore no-explicit-any
  let b: any = {};
  try { b = await req.json(); } catch { /* corps vide */ }

  if (a === "send") { // alertes pas encore envoyées (la plus récente demandée, plus les éventuels oublis des 2 dernières heures)
    await vapid(admin);
    const since = new Date(Date.now() - 2 * 3600e3).toISOString();
    // la base appelle pendant l'enregistrement de l'alerte : on attend qu'elle soit visible (jusqu'à 6 s)
    // deno-lint-ignore no-explicit-any
    let ev: any[] | null = null;
    for (let i = 0; i < 6; i++) {
      const r = await admin.from("ao_events").select("*").eq("pushed", false).gte("at", since).order("id").limit(20);
      ev = r.data;
      if (ev && ev.length && (!b.id || ev.some((x: { id: number }) => x.id === +b.id))) break;
      await new Promise((z) => setTimeout(z, 1000));
    }
    if (!ev || !ev.length) return out({ ok: true, sent: 0 });
    await admin.from("ao_events").update({ pushed: true }).in("id", ev.map((x: { id: number }) => x.id));
    const { data: subs } = await admin.from("ao_push_subs").select("*");
    let sent = 0;
    for (const e of ev) for (const s of subs || []) if ((s.kinds || []).includes(e.kind)) { if (await push(admin, s, { title: e.title, body: e.body || "", tag: e.kind + "-" + e.id, url: SITE() + linkFor(e) })) sent++; }
    return out({ ok: true, sent });
  }
  if (b.action === "key") return out({ ok: true, key: await vapid(admin) });

  // ----- actions de l'équipe -----
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: me } = await admin.auth.getUser(jwt);
  if (!me?.user) return out({ error: "Connectez-vous" }, 401);
  if (!mfaOk(jwt, me.user)) return out({ error: "Code à 6 chiffres requis : reconnectez-vous" }, 401);
  const { data: mb } = await admin.from("ao_members").select("role,name,active").eq("user_id", me.user.id).maybeSingle();
  if (!mb || mb.active === false || ["Client", "Client pro"].includes(mb.role)) return out({ error: "Réservé à l'équipe" }, 403);
  const sub = b.sub || {}, ep = String(sub.endpoint || b.endpoint || "");
  if (b.action === "subscribe") {
    if (!/^https:\/\//.test(ep) || !sub.keys?.p256dh || !sub.keys?.auth) return out({ error: "Abonnement invalide" }, 400);
    const kinds = (Array.isArray(b.kinds) ? b.kinds : KINDS).filter((k: string) => KINDS.includes(k));
    const { error } = await admin.from("ao_push_subs").upsert({ endpoint: ep, user_id: me.user.id, who: mb.name || me.user.email, device: String(b.device || "").slice(0, 120), p256dh: sub.keys.p256dh, auth: sub.keys.auth, kinds, fails: 0 });
    if (error) return out({ error: error.message }, 500);
    await vapid(admin);
    const ok = await push(admin, { endpoint: ep, p256dh: sub.keys.p256dh, auth: sub.keys.auth }, { title: "Avenir Origin", body: "✅ Notifications activées sur cet appareil", tag: "test", url: SITE() + "#gestion" });
    return out({ ok: true, test: ok });
  }
  if (b.action === "prefs") {
    const kinds = (Array.isArray(b.kinds) ? b.kinds : []).filter((k: string) => KINDS.includes(k));
    await admin.from("ao_push_subs").update({ kinds }).eq("endpoint", ep).eq("user_id", me.user.id);
    return out({ ok: true });
  }
  if (b.action === "status") {
    const { data: s } = await admin.from("ao_push_subs").select("kinds,last_ok,device").eq("endpoint", ep).maybeSingle();
    const { count } = await admin.from("ao_push_subs").select("endpoint", { count: "exact", head: true }).eq("user_id", me.user.id);
    return out({ ok: true, here: !!s, kinds: s?.kinds || [], devices: count || 0 });
  }
  if (b.action === "test") {
    await vapid(admin);
    const { data: s } = await admin.from("ao_push_subs").select("*").eq("endpoint", ep).maybeSingle();
    if (!s) return out({ error: "Cet appareil n'est pas abonné" }, 404);
    return out({ ok: await push(admin, s, { title: "Avenir Origin", body: "🔔 Notification d'essai : tout fonctionne", tag: "test", url: SITE() + "#gestion" }) });
  }
  if (b.action === "unsubscribe") { await admin.from("ao_push_subs").delete().eq("endpoint", ep); return out({ ok: true }); }
  if (b.action === "event") { // alerte créée par l'appli (ex. facture arrivée dans la Boîte à factures)
    const kind = KINDS.includes(b.kind) ? b.kind : "facture_recue";
    await admin.from("ao_events").insert({ kind, title: String(b.title || "").slice(0, 200) || "Alerte", body: String(b.body || "").slice(0, 400), ref: String(b.ref || "").slice(0, 60) });
    return out({ ok: true });
  }
  return out({ error: "Action inconnue" }, 400);
});
