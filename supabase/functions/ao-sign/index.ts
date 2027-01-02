// Avenir Origin · signature électronique des devis (signature « simple » avec code envoyé par e-mail).
// « Verify JWT » désactivé : le client signe sans compte, avec le lien secret reçu ; les actions d'équipe vérifient le compte dans le code.
// Actions : create (équipe) · get · code · sign · refuse (client, par le jeton) · cancel (équipe)
import { createClient } from "npm:@supabase/supabase-js@2";
import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";
// Compte avec double authentification active : le code à 6 chiffres doit avoir été donné (niveau aal2 du jeton, déjà vérifié par getUser).
// deno-lint-ignore no-explicit-any
const mfaOk = (tok: string, u: any) => {
  if (!(u?.factors || []).some((f: { status?: string }) => f.status === "verified")) return true;
  try { const p = tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); const c = JSON.parse(atob(p + "=".repeat((4 - p.length % 4) % 4))); return c.aal === "aal2" || (c.amr || []).some((m: { method?: string }) => m && m.method === "passkey"); } catch { return false; }
};

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const SITE = () => (Deno.env.get("APP_URL") || "https://69140cb.github.io/avenir-origin/").replace(/\/?$/, "/");
const ALERT = () => Deno.env.get("ALERT_EMAIL") || "cyril.badagee@avenir-origin.com";
const FROM = () => Deno.env.get("MAIL_FROM") || "contact@avenir-origin.com";
const eur = (n: number) => (Math.round((+n || 0) * 100) / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
const frDT = (d: string | Date) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const sha = async (b: Uint8Array | string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", typeof b === "string" ? new TextEncoder().encode(b) : b))].map((x) => x.toString(16).padStart(2, "0")).join("");
const mask = (e: string) => String(e || "").replace(/^(.)(.*)(.@.*)$/, (_m, a, b, c) => a + "•".repeat(Math.min(6, b.length)) + c);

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
// Logo de « Ma société » (ao_docs soc), relu à chaque appel : le même que sur les pièces et la boutique
let LOGO = "";
const mailBox = (inner: string) => `<!doctype html><html><body style="margin:0;background:#f6f1ea;font-family:Helvetica,Arial,sans-serif;color:#1d1a17"><div style="max-width:560px;margin:0 auto;padding:24px"><div style="background:#fff;border-radius:14px;padding:26px 28px;border:1px solid #ebe5dc">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 20px"><tr><td align="center" style="padding:0 0 12px"><img src="${esc(LOGO || SITE() + "img/logo-avenir-origin.png")}" alt="Avenir Origin" height="44" style="display:inline-block;height:44px;width:auto;border:0"></td></tr><tr><td align="center"><table role="presentation" width="50%" cellspacing="0" cellpadding="0"><tr><td style="border-top:3px solid #8a6d3b;font-size:0;line-height:0;height:1px">&nbsp;</td></tr></table></td></tr></table>${inner}</div>
<p style="font-size:11px;color:#8a8178;text-align:center;margin:14px 0 0">Avenir Origin · contact@avenir-origin.com</p></div></body></html>`;
const btn = (href: string, t: string) => `<p style="margin:22px 0"><a href="${esc(href)}" style="background:#B4532A;color:#fff;text-decoration:none;font-weight:700;border-radius:10px;padding:13px 22px;display:inline-block">${esc(t)}</a></p>`;
const kv = (rows: [string, string][]) => `<table style="width:100%;background:#f6f1ea;border-radius:10px;padding:10px 14px;font-size:13px;margin:12px 0">${rows.map(([a, b]) => `<tr><td style="color:#8a8178;padding:3px 10px 3px 0;width:130px">${esc(a)}</td><td>${b}</td></tr>`).join("")}</table>`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let b: Record<string, any> = {};
  try { b = await req.json(); } catch { return out({ error: "Requête illisible" }, 400); }
  const admin = await getAdmin();
  if (!admin) return out({ error: "Clé serveur Supabase indisponible" }, 500);
  try { const { data: so } = await admin.from("ao_docs").select("data").eq("key", "soc").maybeSingle(); const lg = String((so?.data as Record<string, unknown>)?.logo || ""); LOGO = /^https?:\/\//.test(lg) ? lg : ""; } catch { LOGO = ""; }
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim(), ua = (req.headers.get("user-agent") || "").slice(0, 300);
  const queue = (to: string, name: string, subject: string, html: string, campaign: string) => admin.from("ao_mail_queue").insert({ kind: "auto", campaign, to_email: to, to_name: name, from_name: "Avenir Origin", from_email: FROM(), reply_to: FROM(), subject, html, by_who: "signature" });
  const event = (kind: string, title: string, body: string, ref: string) => admin.from("ao_events").insert({ kind, title, body, ref, link: "#gestion" });
  const kick = () => { try { fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/ao-mail?a=run`, { method: "POST" }).catch(() => {}); } catch { /* rien */ } };

  // ----- actions de l'équipe -----
  if (b.action === "create" || b.action === "cancel" || b.action === "resend") {
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: me } = await admin.auth.getUser(jwt);
    if (!me?.user) return out({ error: "Connectez-vous" }, 401);
    if (!mfaOk(jwt, me.user)) return out({ error: "Code à 6 chiffres requis : reconnectez-vous" }, 401);
    const { data: mb } = await admin.from("ao_members").select("role,name,active").eq("user_id", me.user.id).maybeSingle();
    if (!mb || mb.active === false || ["Client", "Client pro"].includes(mb.role)) return out({ error: "Réservé à l'équipe" }, 403);
    if (b.action === "cancel") {
      if (!UUID.test(b.token || "")) return out({ error: "Lien inconnu" }, 400);
      await admin.from("ao_sign").update({ status: "annule" }).eq("token", b.token).in("status", ["envoye", "ouvert"]);
      return out({ ok: true });
    }
    if (b.action === "resend") {
      const { data: r } = await admin.from("ao_sign").select("*").eq("token", b.token).maybeSingle();
      if (!r) return out({ error: "Lien inconnu" }, 404);
      const link = `${SITE()}?signer=${r.token}`;
      await queue(r.client_email, r.client_name, `Rappel : votre devis ${r.num} à signer`, mailBox(`<p>Bonjour,</p><p>Votre devis <b>n° ${esc(r.num)}</b> d'un montant de <b>${eur(r.ttc)} TTC</b> vous attend. Vous pouvez le consulter et le signer en ligne, sans créer de compte.</p>${btn(link, "Consulter et signer le devis")}<p style="font-size:12px;color:#8a8178">Lien personnel, ne le transférez pas.</p>`), "signature-rappel");
      kick(); return out({ ok: true, link });
    }
    const email = String(b.email || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return out({ error: "E-mail du client manquant ou invalide" }, 400);
    let pdf: Uint8Array;
    try { pdf = Uint8Array.from(atob(String(b.pdf || "")), (c) => c.charCodeAt(0)); } catch { return out({ error: "PDF illisible" }, 400); }
    if (pdf.length < 500 || pdf.length > 12e6) return out({ error: "PDF manquant ou trop lourd" }, 400);
    // un nouvel envoi remplace l'ancien lien du même devis
    if (b.doc_id) await admin.from("ao_sign").update({ status: "annule" }).eq("doc_id", b.doc_id).in("status", ["envoye", "ouvert"]);
    const token = crypto.randomUUID(), path = `signature/${token}.pdf`, h = await sha(pdf);
    const up = await admin.storage.from("ao-files").upload(path, pdf, { contentType: "application/pdf", upsert: true });
    if (up.error) return out({ error: "Stockage du PDF : " + up.error.message }, 500);
    const p = b.payload || {};
    const row = { token, created_by: mb.name || me.user.email, doc_id: b.doc_id || null, num: String(b.num || p.num || ""), client_name: String(b.client_name || p.client || ""), client_email: email, ttc: +b.ttc || 0, valid_until: b.valid_until || null, payload: p, pdf_path: path, sha256: h };
    const { error } = await admin.from("ao_sign").insert(row);
    if (error) return out({ error: error.message }, 500);
    const link = `${SITE()}?signer=${token}`;
    if (b.send !== false) {
      await queue(email, row.client_name, `Votre devis ${row.num} · Avenir Origin`, mailBox(`<p>Bonjour${b.contact ? " " + esc(b.contact) : ""},</p><p>Voici notre devis <b>n° ${esc(row.num)}</b>${p.objet ? " pour « " + esc(p.objet) + " »" : ""}, d'un montant de <b>${eur(row.ttc)} TTC</b>${row.valid_until ? ", valable jusqu'au " + new Date(row.valid_until).toLocaleDateString("fr-FR") : ""}.</p><p>Vous pouvez le consulter et l'accepter en ligne, en le signant du doigt ou à la souris : un code vous sera envoyé pour confirmer.</p>${btn(link, "Consulter et signer le devis")}<p style="font-size:12px;color:#8a8178">Lien personnel, ne le transférez pas. Une question ? Répondez simplement à cet e-mail.</p>`), "signature-envoi");
      kick();
    }
    return out({ ok: true, token, link, sha256: h });
  }

  // ----- actions du client (par le lien secret) -----
  if (!UUID.test(String(b.token || ""))) return out({ error: "Lien invalide" }, 400);
  const { data: r } = await admin.from("ao_sign").select("*").eq("token", b.token).maybeSingle();
  if (!r || r.status === "annule") return out({ error: "Ce lien n'est plus valable. Contactez Avenir Origin pour recevoir un nouveau devis." }, 404);
  const pub = async () => {
    let signedUrl = "", pdfUrl = "";
    if (r.signed_path) { const s = await admin.storage.from("ao-files").createSignedUrl(r.signed_path, 7 * 86400, { download: `Devis ${r.num} signe.pdf` }); signedUrl = s.data?.signedUrl || ""; }
    if (r.pdf_path) { const s = await admin.storage.from("ao-files").createSignedUrl(r.pdf_path, 86400); pdfUrl = s.data?.signedUrl || ""; }
    return { ok: true, status: r.status, num: r.num, client: r.client_name, email: mask(r.client_email), ttc: r.ttc, valid_until: r.valid_until, payload: r.payload, signed_at: r.signed_at, signer: r.signer_name, refused_at: r.refused_at, pdfUrl, signedUrl, expired: !!(r.valid_until && new Date(r.valid_until + "T23:59:59") < new Date() && r.status !== "signe") };
  };

  if (b.action === "get") {
    if (r.status === "envoye") {
      const now = new Date().toISOString();
      await admin.from("ao_sign").update({ status: "ouvert", opened_at: now }).eq("token", r.token).eq("status", "envoye");
      r.status = "ouvert"; r.opened_at = now;
      await event("devis_ouvert", `👀 ${r.client_name || "Le client"} a ouvert le devis ${r.num}`, `${eur(r.ttc)} TTC`, String(r.doc_id || ""));
    }
    return out(await pub());
  }
  if (r.status === "signe") return out({ ...(await pub()), error: "Ce devis est déjà signé." }, 409);
  if (r.status === "refuse" && b.action !== "get") return out({ error: "Ce devis a été refusé. Contactez Avenir Origin pour en recevoir un nouveau." }, 409);
  if (r.valid_until && new Date(r.valid_until + "T23:59:59") < new Date()) return out({ error: "Ce devis a dépassé sa date de validité. Contactez Avenir Origin pour un devis à jour." }, 410);

  if (b.action === "code") {
    if (r.code_sent >= 6) return out({ error: "Trop de codes demandés. Contactez Avenir Origin." }, 429);
    if (r.code_exp && new Date(r.code_exp).getTime() - Date.now() > 14 * 60e3) return out({ ok: true, email: mask(r.client_email), again: true });
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    await admin.from("ao_sign").update({ code_hash: await sha(r.token + ":" + code), code_exp: new Date(Date.now() + 15 * 60e3).toISOString(), code_tries: 0, code_sent: (r.code_sent || 0) + 1 }).eq("token", r.token);
    await queue(r.client_email, r.client_name, `Votre code de signature : ${code}`, mailBox(`<p>Bonjour,</p><p>Voici votre code pour signer le devis <b>n° ${esc(r.num)}</b> (${eur(r.ttc)} TTC) :</p><p style="font-size:32px;letter-spacing:8px;font-weight:700;color:#B4532A;margin:18px 0">${code}</p><p style="font-size:12px;color:#8a8178">Il est valable 15 minutes. Si vous n'avez rien demandé, ignorez cet e-mail.</p>`), "signature-code");
    kick();
    return out({ ok: true, email: mask(r.client_email) });
  }

  if (b.action === "refuse") {
    const reason = String(b.reason || "").slice(0, 1000), now = new Date().toISOString();
    await admin.from("ao_sign").update({ status: "refuse", refused_at: now, refuse_reason: reason, ip, ua }).eq("token", r.token);
    await event("devis_refuse", `❌ Devis ${r.num} refusé par ${r.client_name || "le client"}`, reason || "Sans motif", String(r.doc_id || ""));
    await queue(ALERT(), "Avenir Origin", `❌ Devis ${r.num} refusé · ${r.client_name}`, mailBox(`<p>Le devis <b>${esc(r.num)}</b> a été refusé.</p>${kv([["Client", esc(r.client_name)], ["Montant", eur(r.ttc) + " TTC"], ["Le", frDT(now)], ["Motif", esc(reason || "Sans motif")]])}${btn(SITE() + "#gestion", "Ouvrir la gestion")}`), "signature-alerte");
    kick();
    return out({ ok: true, status: "refuse" });
  }

  if (b.action === "sign") {
    const name = String(b.name || "").trim().slice(0, 120), role = String(b.role || "").trim().slice(0, 120), sig = String(b.sig || "");
    if (!b.accept) return out({ error: "Cochez la case d'accord." }, 400);
    if (name.length < 3) return out({ error: "Indiquez votre nom et prénom." }, 400);
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(sig) || sig.length < 800 || sig.length > 600000) return out({ error: "Signez dans le cadre." }, 400);
    if (!r.code_hash || !r.code_exp || new Date(r.code_exp) < new Date()) return out({ error: "Code expiré : demandez-en un nouveau." }, 400);
    if (r.code_tries >= 5) return out({ error: "Trop d'essais : demandez un nouveau code." }, 429);
    if ((await sha(r.token + ":" + String(b.code || "").replace(/\D/g, ""))) !== r.code_hash) {
      await admin.from("ao_sign").update({ code_tries: (r.code_tries || 0) + 1 }).eq("token", r.token);
      return out({ error: "Code incorrect." }, 400);
    }
    // PDF signé : PDF d'origine + page « Certificat de signature »
    const dl = await admin.storage.from("ao-files").download(r.pdf_path);
    if (dl.error || !dl.data) return out({ error: "PDF du devis introuvable" }, 500);
    const orig = new Uint8Array(await dl.data.arrayBuffer());
    if ((await sha(orig)) !== r.sha256) return out({ error: "Le PDF a été modifié depuis l'envoi : signature impossible." }, 409);
    const now = new Date();
    const doc = await PDFDocument.load(orig, { updateMetadata: false });
    const f = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold), ft = await doc.embedFont(StandardFonts.TimesRoman);
    const png = await doc.embedPng(Uint8Array.from(atob(sig.split(",")[1]), (c) => c.charCodeAt(0)));
    const T = rgb(180 / 255, 83 / 255, 42 / 255), K = rgb(.11, .1, .09), G = rgb(.5, .47, .44), B = rgb(.97, .955, .93), L = rgb(.89, .87, .83);
    const clean = (s: string) => String(s || "").replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\xff€]/g, "");
    // signature reportée en bas de la dernière page, dans « Bon pour accord »
    const pages = doc.getPages();
    const bx = r.payload?.box; // cadre « Bon pour accord » (mm, depuis le haut de la page), donné par l'appli
    if (bx && +bx.page >= 1 && +bx.page <= pages.length) {
      const pp = pages[+bx.page - 1], k = 72 / 25.4, H = pp.getHeight(), bw = (+bx.w - 8) * k, bhh = (+bx.h - 12) * k;
      const sc = Math.min(bw * .6 / png.width, bhh / png.height), w = png.width * sc, hh = png.height * sc;
      pp.drawImage(png, { x: (+bx.x + 4) * k + bw - w, y: H - (+bx.y + +bx.h - 2) * k, width: w, height: hh });
      pp.drawText(clean(name + " - " + frDT(now)), { x: (+bx.x + 4) * k, y: H - (+bx.y + +bx.h - 4) * k, size: 7.5, font: f, color: K });
    }
    const pg = doc.addPage([595.28, 841.89]); let y = 790;
    pg.drawText("CERTIFICAT DE SIGNATURE ELECTRONIQUE", { x: 45, y, size: 8.5, font: fb, color: T }); y -= 30;
    pg.drawText(clean("Devis n° " + r.num), { x: 45, y, size: 22, font: ft, color: K }); y -= 34;
    const rows: [string, string][] = [["Signataire", name + (role ? ", " + role : "")], ["Société", r.client_name || ""], ["E-mail vérifié", r.client_email + " (code à 6 chiffres)"], ["Montant accepté", eur(r.ttc) + " TTC"], ["Envoyé le", frDT(r.created_at)], ["Ouvert le", r.opened_at ? frDT(r.opened_at) : "-"], ["Signé le", frDT(now) + " (heure de Paris)"], ["Adresse IP", ip || "-"], ["Appareil", ua.slice(0, 90)], ["Empreinte du devis", "SHA-256 " + r.sha256]];
    const bh = rows.length * 19 + 18;
    pg.drawRectangle({ x: 45, y: y - bh + 12, width: 505, height: bh, color: B });
    rows.forEach(([a, v]) => { pg.drawText(clean(a), { x: 58, y, size: 9.5, font: f, color: G }); const val = clean(v); const sz = val.length > 70 ? 7.6 : 9.5; pg.drawText(val, { x: 175, y, size: sz, font: a === "Signataire" ? fb : f, color: K }); y -= 19; });
    y -= 26;
    pg.drawText("Signature", { x: 45, y, size: 8.5, font: fb, color: T }); y -= 10;
    pg.drawRectangle({ x: 45, y: y - 90, width: 260, height: 90, borderColor: L, borderWidth: 1 });
    const sw = 230, sh = Math.min(80, sw * png.height / png.width); pg.drawImage(png, { x: 60, y: y - 85 + (80 - sh) / 2, width: sh * png.width / png.height, height: sh }); y -= 120;
    ["Le signataire a coché : « J'accepte le devis et ses conditions ». Le code reçu par e-mail confirme qu'il a accès à cette adresse.",
      "L'empreinte SHA-256 est celle du PDF du devis envoyé : elle prouve que les pages précédentes n'ont pas été modifiées.",
      "Signature électronique simple au sens du règlement européen eIDAS (n° 910/2014) et des articles 1366 et 1367 du Code civil."].forEach((t) => { pg.drawText(clean(t), { x: 45, y, size: 8.3, font: f, color: G, maxWidth: 505, lineHeight: 11 }); y -= 26; });
    pg.drawText(clean("Avenir Origin · certificat produit automatiquement le " + frDT(now)), { x: 45, y: 40, size: 7.5, font: f, color: G });
    doc.setTitle(`Devis ${r.num} signé`); doc.setSubject(`Signé par ${name} le ${frDT(now)}`);
    const signed = await doc.save();
    const sp = `signature/${r.token}-signe.pdf`;
    const up = await admin.storage.from("ao-files").upload(sp, signed, { contentType: "application/pdf", upsert: true });
    if (up.error) return out({ error: "Enregistrement du PDF signé : " + up.error.message }, 500);
    await admin.from("ao_sign").update({ status: "signe", signed_at: now.toISOString(), signer_name: name, signer_role: role, sig_png: sig, ip, ua, signed_path: sp, code_hash: null }).eq("token", r.token);
    Object.assign(r, { status: "signe", signed_at: now.toISOString(), signer_name: name, signed_path: sp });
    await event("devis_signe", `✅ Devis ${r.num} signé par ${r.client_name || name}`, `${eur(r.ttc)} TTC · ${name}${role ? ", " + role : ""}`, String(r.doc_id || ""));
    const dlUrl = (await admin.storage.from("ao-files").createSignedUrl(sp, 30 * 86400, { download: `Devis ${r.num} signe.pdf` })).data?.signedUrl || "";
    await queue(ALERT(), "Avenir Origin", `✅ Devis ${r.num} signé · ${r.client_name} · ${eur(r.ttc)} TTC`, mailBox(`<p>Bonne nouvelle, le devis vient d'être signé.</p>${kv([["Client", "<b>" + esc(r.client_name) + "</b>"], ["Signataire", esc(name + (role ? ", " + role : ""))], ["Montant", `<b style="color:#B4532A">${eur(r.ttc)} TTC</b>`], ["Signé le", frDT(now)], ["Code vérifié", esc(r.client_email) + " ✓"]])}<p>Le devis signé et son certificat : <a href="${esc(dlUrl)}">télécharger le PDF</a>. Il est aussi rangé dans la gestion, sur le devis.</p>${btn(SITE() + "#gestion", "Ouvrir le devis et créer la commande")}`), "signature-alerte");
    await queue(r.client_email, r.client_name, `Votre devis ${r.num} signé`, mailBox(`<p>Bonjour,</p><p>Merci, votre devis <b>n° ${esc(r.num)}</b> (${eur(r.ttc)} TTC) est bien signé le ${frDT(now)}.</p>${btn(dlUrl, "Télécharger le devis signé")}<p>Nous revenons vers vous rapidement pour la suite.</p>`), "signature-copie");
    kick();
    return out(await pub());
  }
  return out({ error: "Action inconnue" }, 400);
});
