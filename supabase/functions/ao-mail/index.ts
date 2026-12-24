// Avenir Origin · module E-mailing : envoi par l'hébergement OVH (relais mail.php, secrets MAIL_RELAY_URL + MAIL_RELAY_SECRET) ou par Brevo (BREVO_API_KEY), suivi des ouvertures / clics,
// désinscription en un clic, SMS. « Verify JWT » désactivé : les routes publiques (pixel, clic, désinscription, envoi de la file)
// ne révèlent rien et n'envoient que ce que l'équipe a mis en file ; les actions de gestion vérifient l'équipe dans le code.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const _page = (title: string, body: string, s = 200) => new Response(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#f6f1e7;color:#2b2a27;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;padding:32px;border-radius:14px;max-width:440px;box-shadow:0 8px 30px #0001}h1{font-size:22px;margin:0 0 12px}button{background:#2b2a27;color:#fff;border:0;border-radius:10px;padding:12px 18px;font-size:16px;cursor:pointer}p{line-height:1.5}</style></head><body><main>${body}</main></body></html>`, { status: s, headers: { "Content-Type": "text/html; charset=utf-8" } });
const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));
const esc = (s: string) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

const BASE = () => `${Deno.env.get("SUPABASE_URL")}/functions/v1/ao-mail`;
// Page de désinscription affichée par l'appli (Supabase n'affiche pas de pages HTML sur son domaine)
const SITE = () => Deno.env.get("APP_URL") || "https://69140cb.github.io/avenir-origin/";
const DAILY = () => Math.max(1, Math.min(10000, Number(Deno.env.get("BREVO_DAILY_LIMIT")) || (Deno.env.get("MAIL_RELAY_URL") ? 4000 : 290)));

// Remplace les liens par des liens suivis, ajoute le pixel et le lien de désinscription
function track(html: string, token: string) {
  const b = BASE();
  let h = String(html || "").replace(/href="(https?:\/\/[^"]+)"/g, (_m, u) => `href="${b}?a=c&t=${token}&u=${encodeURIComponent(u.replace(/&amp;/g, "&"))}"`);
  h = h.split("{{DESINSCRIPTION}}").join(`${SITE()}?desinscription=${token}`);
  const px = `<img src="${b}?a=o&t=${token}" width="1" height="1" alt="" style="display:block;border:0">`;
  return h.includes("</body>") ? h.replace("</body>", px + "</body>") : h + px;
}

// Envoi par l'hébergement OVH (relais PHP mail.php sur www.avenir-origin.com, signé par HMAC) : MAIL_RELAY_URL + MAIL_RELAY_SECRET
const RELAY = () => Deno.env.get("MAIL_RELAY_URL") || "";
const RSEC = () => Deno.env.get("MAIL_RELAY_SECRET") || "";
async function hmac(body: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(RSEC()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(body)))].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function relay(payload: Record<string, unknown>) {
  const body = JSON.stringify({ ...payload, ts: Math.floor(Date.now() / 1000) });
  const r = await fetch(RELAY(), { method: "POST", headers: { "content-type": "application/json", "x-ao-sign": await hmac(body) }, body });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok && j.ok === true, status: r.status, j };
}
// Pièces jointes (comme Dolibarr) : la file garde { bucket, path, name } ; le relais OVH reçoit des liens signés 15 min et télécharge lui-même les fichiers
// deno-lint-ignore no-explicit-any
async function attUrls(admin: any, att: unknown) {
  if (!Array.isArray(att) || !att.length) return [];
  const outA: { name: string; url: string }[] = [];
  for (const x of att.slice(0, 12) as { bucket?: string; path?: string; name?: string }[]) {
    if (!x || !x.path || !["ao-files", "ao-docs"].includes(String(x.bucket))) continue;
    const { data } = await admin.storage.from(String(x.bucket)).createSignedUrl(String(x.path), 900);
    if (data?.signedUrl) outA.push({ name: String(x.name || "document.pdf").slice(0, 120), url: data.signedUrl });
  }
  return outA;
}
// deno-lint-ignore no-explicit-any
async function runQueue(admin: any, max = 40) {
  const api = Deno.env.get("BREVO_API_KEY") || "", useRelay = !!(RELAY() && RSEC());
  if (!api && !useRelay) return { sent: 0, error: "Aucun envoi configuré (relais OVH ou BREVO_API_KEY)" };
  if (useRelay) { // OVH : environ 200 e-mails par heure et par adresse
    const h1 = new Date(Date.now() - 3600e3).toISOString();
    const { count: hc } = await admin.from("ao_mail_queue").select("id", { count: "exact", head: true }).eq("status", "envoye").neq("kind", "sms").gte("sent_at", h1);
    max = Math.max(0, Math.min(max, 30, 190 - (hc || 0)));
  }
  const since = new Date(); since.setUTCHours(0, 0, 0, 0);
  const { count } = await admin.from("ao_mail_queue").select("id", { count: "exact", head: true }).eq("status", "envoye").neq("kind", "sms").gte("sent_at", since.toISOString());
  const left = DAILY() - (count || 0);
  const lim = Math.max(0, Math.min(max, left)), now = new Date().toISOString();
  // priorité : tests et e-mails automatiques, puis campagnes
  const { data: r1 } = await admin.from("ao_mail_queue").select("*").eq("status", "attente").in("kind", ["test", "auto"]).lte("send_after", now).order("id").limit(lim);
  const { data: r2 } = lim - (r1 || []).length > 0 ? await admin.from("ao_mail_queue").select("*").eq("status", "attente").eq("kind", "campagne").lte("send_after", now).order("id").limit(lim - (r1 || []).length) : { data: [] };
  const rows = [...(r1 || []), ...(r2 || [])];
  let sent = 0, errors = 0;
  for (const q of rows || []) {
    const { data: un } = await admin.from("ao_unsub").select("email").eq("email", String(q.to_email || "").toLowerCase()).maybeSingle();
    if (un && q.kind !== "test") { await admin.from("ao_mail_queue").update({ status: "ignore", error: "désinscrit" }).eq("id", q.id); continue; }
    const unsub = `${BASE()}?a=u&t=${q.token}`;
    if (useRelay) {
      const rr = await relay({ to: q.to_email, to_name: q.to_name || "", from: q.from_email, from_name: q.from_name || "Avenir Origin", reply_to: q.reply_to || "", cc: q.cc || "", bcc: q.bcc || "", subject: q.subject, html: q.att ? q.html : track(q.html, q.token), unsub: q.kind === "campagne" ? unsub : "", att: await attUrls(admin, q.att) });
      if (rr.ok) { sent++; await admin.from("ao_mail_queue").update({ status: "envoye", sent_at: new Date().toISOString(), message_id: "ovh", error: null }).eq("id", q.id); }
      else {
        errors++; const msg = String(rr.j.error || rr.status).slice(0, 300);
        await admin.from("ao_mail_queue").update({ status: "erreur", error: msg }).eq("id", q.id);
        await admin.from("ao_mail_events").insert({ qid: q.id, campaign: q.campaign, email: q.to_email, event: "erreur", url: msg });
        if (rr.status === 401 || rr.status === 403 || rr.status === 429 || rr.status >= 500) break;
      }
      continue;
    }
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": api, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: q.from_name || "Avenir Origin", email: q.from_email },
        to: [{ email: q.to_email, ...(q.to_name ? { name: q.to_name } : {}) }],
        ...(q.reply_to ? { replyTo: { email: q.reply_to } } : {}),
        subject: q.subject, htmlContent: track(q.html, q.token),
        headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        tags: [String(q.campaign || q.kind).slice(0, 50)],
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { sent++; await admin.from("ao_mail_queue").update({ status: "envoye", sent_at: new Date().toISOString(), message_id: j.messageId || null, error: null }).eq("id", q.id); }
    else {
      errors++;
      const msg = String(j.message || j.code || r.status).slice(0, 300);
      await admin.from("ao_mail_queue").update({ status: "erreur", error: msg }).eq("id", q.id);
      await admin.from("ao_mail_events").insert({ qid: q.id, campaign: q.campaign, email: q.to_email, event: "erreur", url: msg });
      if (r.status === 401 || r.status === 402 || r.status === 429) break; // clé refusée, quota ou crédits épuisés : on s'arrête
    }
  }
  return { sent, errors, left: Math.max(0, left - sent), waiting: (rows || []).length - sent - errors };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const u = new URL(req.url);
  const a = u.searchParams.get("a") || "";
  const t = u.searchParams.get("t") || "";
  const admin = await getAdmin();
  if (!admin) return json({ error: "Clé serveur Supabase indisponible" }, 500);

  // ---- Routes publiques ----
  if (a === "o") { // pixel d'ouverture
    if (UUID.test(t)) {
      const { data: q } = await admin.from("ao_mail_queue").select("id,campaign,to_email").eq("token", t).maybeSingle();
      if (q) await admin.from("ao_mail_events").insert({ qid: q.id, campaign: q.campaign, email: q.to_email, event: "ouverture" });
    }
    return new Response(GIF, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store" } });
  }
  if (a === "c") { // clic suivi : on ne redirige que vers un lien présent dans l'e-mail (pas de redirection ouverte)
    const dest = u.searchParams.get("u") || "";
    if (!UUID.test(t) || !/^https?:\/\//.test(dest)) return json({ error: "Lien invalide" }, 400);
    const { data: q } = await admin.from("ao_mail_queue").select("id,campaign,to_email,html").eq("token", t).maybeSingle();
    const inMail = q && (String(q.html).includes(`href="${dest}"`) || String(q.html).includes(`href="${esc(dest)}"`) || String(q.html).includes(`href="${dest.replace(/&/g, "&amp;")}"`));
    if (!inMail) return json({ error: "Lien invalide" }, 400);
    await admin.from("ao_mail_events").insert({ qid: q.id, campaign: q.campaign, email: q.to_email, event: "clic", url: dest.slice(0, 500) });
    return new Response(null, { status: 302, headers: { Location: dest } });
  }
  if (a === "u") { // désinscription : POST depuis la page de l'appli (JSON) ou en un clic depuis la messagerie (List-Unsubscribe-Post)
    if (!UUID.test(t)) return json({ error: "Lien invalide" }, 400);
    const { data: q } = await admin.from("ao_mail_queue").select("id,campaign,to_email").eq("token", t).maybeSingle();
    if (!q || !q.to_email) return json({ error: "Lien invalide ou expiré" }, 404);
    const em = String(q.to_email).toLowerCase(), masked = em.replace(/^(.)(.*)(.@.*)$/, (_m, x, y, z) => x + "•".repeat(Math.min(6, y.length)) + z);
    if (req.method === "POST") {
      await admin.from("ao_unsub").upsert({ email: em, source: q.campaign || "e-mail" }, { onConflict: "email" });
      await admin.from("ao_mail_events").insert({ qid: q.id, campaign: q.campaign, email: q.to_email, event: "desinscription" });
      await admin.from("ao_mail_queue").update({ status: "ignore", error: "désinscrit" }).eq("status", "attente").ilike("to_email", em.replace(/[%_\\]/g, (x) => "\\" + x));
      return json({ ok: true, email: masked });
    }
    return json({ ok: true, email: masked });
  }
  if (a === "run") return json(await runQueue(admin)); // appelé toutes les 10 min ; n'envoie que la file existante, dans la limite du jour

  // ---- Actions de l'équipe ----
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: me } = await admin.auth.getUser(token);
  if (!me?.user) return json({ error: "Connexion requise" }, 401);
  const { data: mb } = await admin.from("ao_members").select("role,name").eq("user_id", me.user.id).eq("active", true).maybeSingle();
  if (!mb || ["Client", "Client pro"].includes(mb.role)) return json({ error: "Réservé à l'équipe" }, 403);
  // deno-lint-ignore no-explicit-any
  let b: any = {};
  try { b = await req.json(); } catch { return json({ error: "Requête illisible" }, 400); }
  const api = Deno.env.get("BREVO_API_KEY") || "";

  if (b.action === "ping") {
    if (RELAY() && RSEC()) {
      const rr = await relay({ ping: true });
      const since = new Date(); since.setUTCHours(0, 0, 0, 0);
      const { count } = await admin.from("ao_mail_queue").select("id", { count: "exact", head: true }).eq("status", "envoye").neq("kind", "sms").gte("sent_at", since.toISOString());
      return rr.ok ? json({ ok: true, company: "OVH (" + (rr.j.from || "contact@avenir-origin.com") + ")", email: rr.j.from || "", plans: [], daily: 4000, sentToday: count || 0, relay: true })
        : json({ ok: false, error: "Relais OVH injoignable ou refusé : " + (rr.j.error || rr.status) });
    }
    if (!api) return json({ ok: false, error: "Envoi pas encore branché (relais OVH)" });
    const r = await fetch("https://api.brevo.com/v3/account", { headers: { "api-key": api, accept: "application/json" } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return json({ ok: false, error: "Clé Brevo refusée : " + (j.message || r.status) });
    const since = new Date(); since.setUTCHours(0, 0, 0, 0);
    const { count } = await admin.from("ao_mail_queue").select("id", { count: "exact", head: true }).eq("status", "envoye").neq("kind", "sms").gte("sent_at", since.toISOString());
    // deno-lint-ignore no-explicit-any
    const plans = (j.plan || []).map((p: any) => ({ type: p.type, credits: p.credits, creditsType: p.creditsType }));
    return json({ ok: true, company: j.companyName || "", email: j.email || "", plans, daily: DAILY(), sentToday: count || 0 });
  }
  if (b.action === "run") return json(await runQueue(admin, 60));
  if (b.action === "sms") {
    if (!api) return json({ error: "Clé Brevo absente" }, 503);
    const list = (Array.isArray(b.items) ? b.items : []).slice(0, 200);
    const sender = String(b.sender || "AvenirOrig").replace(/[^A-Za-z0-9]/g, "").slice(0, 11) || "AvenirOrig";
    let sent = 0; const errs: string[] = [];
    for (const it of list) {
      const to = String(it.phone || "").replace(/[^0-9]/g, "");
      const num = to.length === 10 && to[0] === "0" ? "33" + to.slice(1) : to;
      if (num.length < 10) { errs.push((it.name || it.phone) + " : numéro invalide"); continue; }
      const content = String(it.text || "").slice(0, 600) + (b.marketing ? " STOP 36173" : "");
      const { data: q } = await admin.from("ao_mail_queue").insert({ kind: "sms", campaign: b.campaign || "sms", to_phone: num, to_name: it.name || null, client_id: it.client_id || null, sms: content, status: "attente", by_who: mb.name }).select("id").single();
      const r = await fetch("https://api.brevo.com/v3/transactionalSMS/send", {
        method: "POST", headers: { "api-key": api, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ sender, recipient: num, content, type: b.marketing ? "marketing" : "transactional", tag: String(b.campaign || "sms").slice(0, 50), unicodeEnabled: true }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { sent++; await admin.from("ao_mail_queue").update({ status: "envoye", sent_at: new Date().toISOString(), message_id: String(j.messageId || "") }).eq("id", q.id); }
      else { const m = String(j.message || r.status); errs.push((it.name || num) + " : " + m); await admin.from("ao_mail_queue").update({ status: "erreur", error: m.slice(0, 300) }).eq("id", q.id); if (r.status === 401 || r.status === 402) break; }
    }
    return json({ sent, errors: errs });
  }
  return json({ error: "Action inconnue" }, 400);
});
