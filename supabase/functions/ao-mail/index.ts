// Avenir Origin · module E-mailing : envoi par l'hébergement OVH (relais mail.php, secrets MAIL_RELAY_URL + MAIL_RELAY_SECRET) ou par Brevo (BREVO_API_KEY), suivi des ouvertures / clics,
// désinscription en un clic, SMS. « Verify JWT » désactivé : les routes publiques (pixel, clic, désinscription, envoi de la file)
// ne révèlent rien et n'envoient que ce que l'équipe a mis en file ; les actions de gestion vérifient l'équipe dans le code.
import { createClient } from "npm:@supabase/supabase-js@2";
// Compte avec double authentification active : le code à 6 chiffres doit avoir été donné (niveau aal2 du jeton, déjà vérifié par getUser).
// deno-lint-ignore no-explicit-any
const mfaOk = (tok: string, u: any) => {
  if (!(u?.factors || []).some((f: { status?: string }) => f.status === "verified")) return true;
  try { const p = tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); const c = JSON.parse(atob(p + "=".repeat((4 - p.length % 4) % 4))); return c.aal === "aal2" || (c.amr || []).some((m: { method?: string }) => m && m.method === "passkey"); } catch { return false; }
};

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
// Pièces jointes (comme Dolibarr) : la file garde { bucket, path, name } ; le relais OVH reçoit des liens (signés 15 min pour Supabase, directs pour les fiches OVH) et télécharge lui-même les fichiers
// deno-lint-ignore no-explicit-any
async function attUrls(admin: any, att: unknown) {
  if (!Array.isArray(att) || !att.length) return [];
  const outA: { name: string; url: string }[] = [];
  for (const x of att.slice(0, 12) as { bucket?: string; path?: string; name?: string }[]) {
    if (!x || !x.path || !["ao-files", "ao-docs"].includes(String(x.bucket))) continue;
    // Fiches produits « m/… » : hébergées chez OVH en lecture libre (https://avenir-origin.com/docs/m/…), plus dans Supabase
    if (String(x.bucket) === "ao-docs" && /^m\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(String(x.path))) { outA.push({ name: String(x.name || "document.pdf").slice(0, 120), url: "https://avenir-origin.com/docs/" + String(x.path) }); continue; }
    const { data } = await admin.storage.from(String(x.bucket)).createSignedUrl(String(x.path), 900);
    if (data?.signedUrl) outA.push({ name: String(x.name || "document.pdf").slice(0, 120), url: data.signedUrl });
  }
  return outA;
}
// deno-lint-ignore no-explicit-any
// ---- Statuts e-mail (v28) : stop = opposition définitive ; pause = choisie par la personne jusqu'à « until » ;
// quarantaine = inactif, hors campagnes et tunnels ; invalide = adresse qui ne reçoit pas.
// Les e-mails « trans » (devis, factures, confirmations) et « test » partent toujours.
const BADADDR = /(invalid|unknown|does not exist|n'existe pas|introuvable|user unknown|no such user|mailbox unavailable|adresse.*(invalide|incorrecte))/i;
// deno-lint-ignore no-explicit-any
async function blocked(admin: any, q: any): Promise<string> {
  if (q.kind === "test" || q.kind === "trans" || String(q.campaign || "").startsWith("doc-")) return "";
  const { data: u } = await admin.from("ao_unsub").select("mode,until").eq("email", String(q.to_email || "").toLowerCase()).maybeSingle();
  if (!u) return "";
  const m = u.mode || "stop";
  if (m === "stop") return "désinscrit";
  if (m === "invalide") return "adresse invalide";
  if (m === "pause") return u.until && new Date(u.until) > new Date() ? "en pause" : "";
  if (m === "quarantaine") return q.kind === "campagne" ? "quarantaine" : "";
  return "";
}
// deno-lint-ignore no-explicit-any
async function markInvalid(admin: any, email: string, why: string) {
  const em = String(email || "").toLowerCase(); if (!em) return;
  const { data: u } = await admin.from("ao_unsub").select("mode").eq("email", em).maybeSingle();
  if (u && u.mode === "stop") return;
  await admin.from("ao_unsub").upsert({ email: em, mode: "invalide", until: null, reason: why.slice(0, 200), source: "envoi" }, { onConflict: "email" });
}
// deno-lint-ignore no-explicit-any
async function settings(admin: any) {
  const { data } = await admin.from("ao_docs").select("data").eq("key", "msets").maybeSingle();
  return (data && data.data) || {};
}
// Une fois par jour : fin des pauses, sorties de quarantaine, e-mail de réengagement, mise en quarantaine
// deno-lint-ignore no-explicit-any
async function hygiene(admin: any) {
  const today = new Date().toISOString().slice(0, 10);
  const { data: st } = await admin.from("ao_docs").select("data").eq("key", "mhyg").maybeSingle();
  if (st && st.data && st.data.day === today) return;
  await admin.from("ao_docs").upsert({ key: "mhyg", data: { day: today, at: new Date().toISOString() } }, { onConflict: "key" });
  const now = new Date(), S = await settings(admin), log: Record<string, number> = { reprises: 0, sorties: 0, reeng: 0, quarantaine: 0 };
  // 1. Pauses arrivées à échéance : la personne reprend les campagnes (c'est elle qui a choisi la date)
  const { data: ps } = await admin.from("ao_unsub").select("email,until").eq("mode", "pause").lt("until", now.toISOString());
  for (const p of ps || []) { await admin.from("ao_unsub").delete().eq("email", p.email).eq("mode", "pause"); await admin.from("ao_mail_events").insert({ email: p.email, event: "reprise" }); log.reprises++; }
  const on = S.quarOn !== false && S.quarOn !== "non", months = Math.max(1, Math.min(36, +S.quarMonths || 6)), grace = Math.max(3, Math.min(60, +S.reengDays || 14));
  // 2. Quarantaine levée dès qu'une ouverture ou un clic arrive après la mise en quarantaine
  const { data: qs } = await admin.from("ao_unsub").select("email,at").eq("mode", "quarantaine").limit(2000);
  if (qs && qs.length) {
    const { data: le } = await admin.rpc("ao_mail_last_eng", { p_emails: qs.map((x: { email: string }) => x.email) });
    const L = new Map((le || []).map((x: { email: string; last: string }) => [x.email, new Date(x.last)]));
    for (const x of qs) { const l = L.get(x.email) as Date | undefined; if (l && l > new Date(x.at)) { await admin.from("ao_unsub").delete().eq("email", x.email).eq("mode", "quarantaine"); await admin.from("ao_mail_events").insert({ email: x.email, event: "sortie-quarantaine" }); log.sorties++; } }
  }
  if (!on) return log;
  // 3. Réengagement envoyé il y a plus de « grace » jours : clic ou ouverture depuis = reste abonné ; sinon quarantaine
  const { data: rs } = await admin.from("ao_mail_reeng").select("email,sent_at").lt("sent_at", new Date(+now - grace * 864e5).toISOString()).limit(1000);
  if (rs && rs.length) {
    const { data: le } = await admin.rpc("ao_mail_last_eng", { p_emails: rs.map((x: { email: string }) => x.email) });
    const L = new Map((le || []).map((x: { email: string; last: string }) => [x.email, new Date(x.last)]));
    for (const x of rs) {
      const l = L.get(x.email) as Date | undefined;
      if (!(l && l > new Date(x.sent_at))) {
        const { data: u } = await admin.from("ao_unsub").select("mode").eq("email", x.email).maybeSingle();
        if (!u) { await admin.from("ao_unsub").insert({ email: x.email, mode: "quarantaine", reason: `aucune ouverture depuis ${months} mois`, source: "hygiene" }); await admin.from("ao_mail_events").insert({ email: x.email, event: "quarantaine" }); log.quarantaine++; }
      }
      await admin.from("ao_mail_reeng").delete().eq("email", x.email);
    }
  }
  // 4. Nouveaux inactifs : e-mail « Voulez-vous continuer à nous lire ? »
  const { data: ins } = await admin.rpc("ao_mail_inactive", { p_months: months });
  if (ins && ins.length) {
    const subj = String(S.reengSubject || "Voulez-vous continuer à recevoir nos nouveautés ?").slice(0, 150);
    const txt = String(S.reengText || "Bonjour,\n\nNous ne savons pas si nos e-mails vous intéressent encore. Un clic sur le bouton ci-dessous et vous continuez à recevoir nos nouveautés et nos offres pros.\n\nSans nouvelles de votre part, nous arrêterons de vous écrire d'ici quelques semaines.\n\nBien cordialement,\n{signature}");
    const sig = String(S.signature || S.fromName || "Avenir Origin"), color = /^#[0-9a-f]{6}$/i.test(S.color || "") ? S.color : "#1e3a5f";
    const site = String(S.site || "https://www.avenir-origin.com/");
    const rows = (ins as { email: string }[]).map((x) => ({
      kind: "auto", campaign: "reengagement", to_email: x.email, from_name: S.fromName || "Avenir Origin", from_email: S.fromEmail || "newsletter@avenir-origin.com", reply_to: S.replyTo || null,
      subject: subj, send_after: now.toISOString(), by_who: "Automatique",
      html: `<!doctype html><html lang="fr"><head><meta charset="utf-8"></head><body style="margin:0;padding:24px 12px;background:#f6f1e7;font-family:Arial,Helvetica,sans-serif;color:#2b2a27"><div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;padding:24px"><div style="font-size:15px;line-height:1.6">${esc(txt.replace(/\{signature\}/g, sig)).replace(/\n/g, "<br>")}</div><p style="text-align:center;margin:24px 0"><a href="${esc(site)}" style="background:${color};color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold;display:inline-block">Oui, je reste inscrit</a></p><p style="font-size:12px;color:#7a6f63;text-align:center">Vous ne souhaitez plus rien recevoir ? <a href="{{DESINSCRIPTION}}" style="color:#7a6f63">Se désinscrire</a></p></div></body></html>`,
    }));
    for (let i = 0; i < rows.length; i += 100) await admin.from("ao_mail_queue").insert(rows.slice(i, i + 100));
    await admin.from("ao_mail_reeng").upsert((ins as { email: string }[]).map((x) => ({ email: x.email, sent_at: now.toISOString() })), { onConflict: "email" });
    log.reeng = rows.length;
  }
  await admin.from("ao_docs").upsert({ key: "mhyg", data: { day: today, at: new Date().toISOString(), ...log } }, { onConflict: "key" });
  return log;
}

async function runQueue(admin: any, max = 40) {
  try { await hygiene(admin); } catch (e) { console.error("hygiene", e); }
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
  const { data: r1 } = await admin.from("ao_mail_queue").select("*").eq("status", "attente").in("kind", ["test", "auto", "trans"]).lte("send_after", now).order("id").limit(lim);
  const { data: r2 } = lim - (r1 || []).length > 0 ? await admin.from("ao_mail_queue").select("*").eq("status", "attente").eq("kind", "campagne").lte("send_after", now).order("id").limit(lim - (r1 || []).length) : { data: [] };
  const rows = [...(r1 || []), ...(r2 || [])];
  let sent = 0, errors = 0;
  for (const q of rows || []) {
    const why = await blocked(admin, q);
    if (why) { await admin.from("ao_mail_queue").update({ status: "ignore", error: why }).eq("id", q.id); continue; }
    const unsub = `${BASE()}?a=u&t=${q.token}`;
    if (useRelay) {
      const rr = await relay({ to: q.to_email, to_name: q.to_name || "", from: q.from_email, from_name: q.from_name || "Avenir Origin", reply_to: q.reply_to || "", cc: q.cc || "", bcc: q.bcc || "", subject: q.subject, html: q.att ? q.html : track(q.html, q.token), unsub: q.kind === "campagne" ? unsub : "", att: await attUrls(admin, q.att) });
      if (rr.ok) { sent++; await admin.from("ao_mail_queue").update({ status: "envoye", sent_at: new Date().toISOString(), message_id: "ovh", error: null }).eq("id", q.id); }
      else {
        errors++; const msg = String(rr.j.error || rr.status).slice(0, 300);
        if (BADADDR.test(msg)) await markInvalid(admin, q.to_email, msg);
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
      if (BADADDR.test(msg)) await markInvalid(admin, q.to_email, msg);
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
    const S = await settings(admin);
    const opts = (Array.isArray(S.pauseOpts) ? S.pauseOpts : String(S.pauseOpts || "3, 6, 12").split(/[\s,;]+/)).map((x: unknown) => Math.round(+(x as number))).filter((x: number) => x >= 1 && x <= 24).slice(0, 4);
    const { data: cur } = await admin.from("ao_unsub").select("mode,until").eq("email", em).maybeSingle();
    if (req.method === "POST") {
      // deno-lint-ignore no-explicit-any
      let b: any = {};
      const ct = req.headers.get("content-type") || "";
      if (ct.includes("json")) { try { b = await req.json(); } catch { b = {}; } } // un clic depuis la messagerie (formulaire) = arrêt définitif
      const months = Math.round(+b.months || 0), pause = b.mode === "pause" && opts.includes(months);
      const reason = String(b.reason || "").slice(0, 120), topics = Array.isArray(b.topics) ? b.topics.map((x: unknown) => String(x).slice(0, 40)).slice(0, 10) : null;
      if (cur && cur.mode === "stop" && pause) return json({ ok: true, email: masked, mode: "stop" }); // une opposition ne redevient jamais une pause
      if (pause) {
        const until = new Date(); until.setMonth(until.getMonth() + months);
        await admin.from("ao_unsub").upsert({ email: em, mode: "pause", until: until.toISOString(), reason: reason || null, topics, source: q.campaign || "e-mail", at: new Date().toISOString() }, { onConflict: "email" });
        await admin.from("ao_mail_events").insert({ qid: q.id, campaign: q.campaign, email: q.to_email, event: "pause", url: months + " mois" });
        await admin.from("ao_mail_queue").update({ status: "ignore", error: "en pause" }).eq("status", "attente").eq("kind", "campagne").ilike("to_email", em.replace(/[%_\\]/g, (x) => "\\" + x));
        return json({ ok: true, email: masked, mode: "pause", until: until.toISOString() });
      }
      await admin.from("ao_unsub").upsert({ email: em, mode: "stop", until: null, reason: reason || null, topics: null, source: q.campaign || "e-mail", at: new Date().toISOString() }, { onConflict: "email" });
      await admin.from("ao_mail_events").insert({ qid: q.id, campaign: q.campaign, email: q.to_email, event: "desinscription", url: reason || null });
      await admin.from("ao_mail_queue").update({ status: "ignore", error: "désinscrit" }).eq("status", "attente").in("kind", ["campagne", "auto"]).not("campaign", "like", "doc-%").ilike("to_email", em.replace(/[%_\\]/g, (x) => "\\" + x));
      return json({ ok: true, email: masked, mode: "stop" });
    }
    return json({ ok: true, email: masked, opts, mode: cur ? cur.mode : null, until: cur ? cur.until : null });
  }
  if (a === "s" && req.method === "POST") { // demande d'inscription ou de réinscription depuis la boutique : e-mail de confirmation (double accord)
    // deno-lint-ignore no-explicit-any
    let b: any = {}; try { b = await req.json(); } catch { return json({ error: "Requête illisible" }, 400); }
    const em = String(b.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em) || em.length > 120) return json({ error: "Adresse e-mail invalide" }, 400);
    if (b.consent !== true) return json({ error: "Cochez la case d'accord" }, 400);
    const day = new Date(Date.now() - 864e5).toISOString();
    const { count: n1 } = await admin.from("ao_optin").select("token", { count: "exact", head: true }).eq("email", em).gte("at", day);
    const { count: n2 } = await admin.from("ao_optin").select("token", { count: "exact", head: true }).gte("at", day);
    if ((n1 || 0) >= 2 || (n2 || 0) >= 60) return json({ ok: true }); // limite silencieuse contre les abus
    const { data: o } = await admin.from("ao_optin").insert({ email: em, source: String(b.source || "boutique").slice(0, 40), ip: (req.headers.get("x-forwarded-for") || "").split(",")[0].slice(0, 60) }).select("token").single();
    const S = await settings(admin), color = /^#[0-9a-f]{6}$/i.test(S.color || "") ? S.color : "#1e3a5f", link = `${SITE()}?inscription=${o.token}`;
    await admin.from("ao_mail_queue").insert({ kind: "trans", campaign: "confirmation-inscription", to_email: em, from_name: S.fromName || "Avenir Origin", from_email: S.fromEmail || "newsletter@avenir-origin.com", reply_to: S.replyTo || null,
      subject: "Confirmez votre inscription", by_who: "Boutique",
      html: `<!doctype html><html lang="fr"><head><meta charset="utf-8"></head><body style="margin:0;padding:24px 12px;background:#f6f1e7;font-family:Arial,Helvetica,sans-serif;color:#2b2a27"><div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;padding:24px;font-size:15px;line-height:1.6"><p>Bonjour,</p><p>Vous avez demandé à recevoir les nouveautés et offres d'${esc(S.fromName || "Avenir Origin")}. Pour confirmer, cliquez sur le bouton :</p><p style="text-align:center;margin:24px 0"><a href="${link}" style="background:${color};color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold;display:inline-block">Je confirme mon inscription</a></p><p style="font-size:13px;color:#7a6f63">Vous n'êtes pas à l'origine de cette demande ? Ignorez cet e-mail : rien ne sera enregistré.</p></div></body></html>` });
    runQueue(admin, 5).catch(() => {});
    return json({ ok: true });
  }
  if (a === "sc") { // confirmation d'inscription (lien de l'e-mail)
    if (!UUID.test(t)) return json({ error: "Lien invalide" }, 400);
    const { data: o } = await admin.from("ao_optin").select("email,at,confirmed_at").eq("token", t).maybeSingle();
    if (!o || Date.now() - +new Date(o.at) > 7 * 864e5) return json({ error: "Lien invalide ou expiré" }, 404);
    if (!o.confirmed_at) {
      await admin.from("ao_optin").update({ confirmed_at: new Date().toISOString() }).eq("token", t);
      await admin.from("ao_unsub").delete().eq("email", o.email).neq("mode", "invalide");
      await admin.from("ao_unsub").delete().eq("email", o.email).eq("mode", "invalide");
      await admin.from("ao_mail_events").insert({ email: o.email, event: "inscription" });
    }
    return json({ ok: true, email: String(o.email).replace(/^(.)(.*)(.@.*)$/, (_m, x, y, z) => x + "•".repeat(Math.min(6, y.length)) + z) });
  }
  if (a === "run") return json(await runQueue(admin)); // appelé toutes les 10 min ; n'envoie que la file existante, dans la limite du jour

  // ---- Actions de l'équipe ----
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: me } = await admin.auth.getUser(token);
  if (!me?.user) return json({ error: "Connexion requise" }, 401);
  if (!mfaOk(token, me.user)) return json({ error: "Code à 6 chiffres requis : reconnectez-vous" }, 401);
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
