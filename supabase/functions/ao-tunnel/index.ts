// Avenir Origin · moteur des tunnels de vente (appelé toutes les 15 minutes par pg_cron, « Verify JWT » désactivé).
// Il ne fait qu'appliquer ce que l'équipe a réglé dans la gestion (ao_docs « mtun ») : entrées, sorties, e-mails mis en file, tâches d'appel.
// Les textes arrivent déjà mis en page par l'appli ; ici on ne remplace que les champs ({{prenom}}, {{lien}}, %%BLOC%%…).
import { createClient } from "npm:@supabase/supabase-js@2";
// Compte avec double authentification active : le code à 6 chiffres doit avoir été donné (niveau aal2 du jeton, déjà vérifié par getUser).
// deno-lint-ignore no-explicit-any
const mfaOk = (tok: string, u: any) => {
  if (!(u?.factors || []).some((f: { status?: string }) => f.status === "verified")) return true;
  try { const p = tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); const c = JSON.parse(atob(p + "=".repeat((4 - p.length % 4) % 4))); return c.aal === "aal2" || (c.amr || []).some((m: { method?: string }) => m && m.method === "passkey"); } catch { return false; }
};

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const SITE = () => (Deno.env.get("APP_URL") || "https://www.avenir-origin.com/").replace(/\/?$/, "/");
const eur = (n: number) => (Math.round((+n || 0) * 100) / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
const frD = (d: Date) => d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// deno-lint-ignore no-explicit-any
type A = any;
const D = (x: A): Date | null => { if (x == null) return null; if (typeof x === "object" && typeof x.__d === "number") return new Date(x.__d); const d = new Date(x); return isNaN(+d) ? null : d; };
const arr = (v: A): A[] => Array.isArray(v) ? v : [];
const LABEL: Record<string, string> = { devis: "Relance de devis", panier: "Panier abandonné", bienvenue: "Bienvenue", apres: "Après achat", stock: "De nouveau en stock", inactif: "Client inactif", prospect: "Prospection pro", cadeau: "Cadeau contre contact", pub: "Campagne publicitaire", demande: "Demande de devis", operation: "Opération spéciale", impaye: "Facture impayée" };
const dayEnd = (s: string) => { const d = new Date(String(s || "") + "T23:59:00+01:00"); return isNaN(+d) ? null : d; };
const dayStart = (s: string) => { const d = new Date(String(s || "") + "T08:00:00+01:00"); return isNaN(+d) ? null : d; };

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

const code6 = () => { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; const b = crypto.getRandomValues(new Uint8Array(6)); return "AO-" + [...b].map((x) => a[x % a.length]).join(""); };
const abs = (u: string) => !u ? "" : /^https?:\/\//.test(u) ? u : SITE() + String(u).replace(/^\.?\//, "");

// deno-lint-ignore no-explicit-any
async function run(admin: any) {
  const now = new Date(), log: string[] = [];
  const docs: Record<string, A> = {};
  const { data: dd } = await admin.from("ao_docs").select("key,data").in("key", ["mtun", "vdocs", "clients", "orders", "public_catalog", "pro_catalog", "soc", "mlists"]);
  (dd || []).forEach((x: A) => docs[x.key] = x.data);
  const M = docs.mtun || {}, T: Record<string, A> = M.T || {};
  const active = Object.keys(T).filter((k) => T[k] && T[k].on && LABEL[k]);
  // Rien d'activé : on ne touche à rien (les personnes déjà dans un tunnel en pause attendent)
  if (!active.length) return { ok: true, actifs: 0 };

  const soc = docs.soc || {}, remPro = Math.max(0, Math.min(50, +soc.remisePro || 0));
  const clients = arr(docs.clients), byId = new Map<number, A>(clients.map((c) => [+c.id, c]));
  const vdocs = arr(docs.vdocs), orders = arr(docs.orders);
  const cat = new Map<number, A>(); [...arr(docs.public_catalog), ...arr(docs.pro_catalog)].forEach((p) => { if (p && !p._vit && !cat.has(+p.id)) cat.set(+p.id, p); });
  const { data: un } = await admin.from("ao_unsub").select("email,mode,until"); const unsub = new Set((un || []).filter((x: A) => !(x.mode === "pause" && x.until && new Date(x.until) <= now)).map((x: A) => String(x.email).toLowerCase())); // v28 : stop, invalide, quarantaine et pause en cours = pas de tunnel
  const isPro = (c: A) => !!c && (c.type === "Pro" || !!c.siren || !!c.forme);
  const person = (c: A, contactName?: string) => {
    if (!c) return null;
    const cts = arr(c.contacts);
    const ct = (contactName && cts.find((p) => [p.prenom, p.nom].filter(Boolean).join(" ") === contactName)) || cts.find((p) => p.email && (p.role === "Principal" || !p.role)) || null;
    const email = String((ct && ct.email) || c.email || "").trim().toLowerCase();
    if (!EMAIL.test(email)) return null;
    const optin = (ct && ct.optin) || c.optin || "";
    if (optin === "non" || unsub.has(email)) return null;
    const pro = isPro(c);
    const prenom = ct ? (ct.prenom || "") : pro ? "" : String(c.name || "").split(" ")[0];
    return { email, name: ct ? [ct.prenom, ct.nom].filter(Boolean).join(" ") : c.name || "", prenom, nom: ct ? ct.nom || "" : "", societe: pro ? c.name || "" : "", client_id: +c.id, pro };
  };
  // Facture impayée : e-mail de gestion (contrat), envoyé même si la personne refuse les e-mails commerciaux
  const personAny = (c: A, contactName?: string) => {
    if (!c) return null;
    const cts = arr(c.contacts);
    const ct = (contactName && cts.find((p) => [p.prenom, p.nom].filter(Boolean).join(" ") === contactName)) || cts.find((p) => p.email && /compta|factur/i.test(String(p.role || ""))) || cts.find((p) => p.email && (p.role === "Principal" || !p.role)) || null;
    const email = String((ct && ct.email) || c.email || "").trim().toLowerCase();
    if (!EMAIL.test(email)) return null;
    const pro = isPro(c);
    return { email, name: ct ? [ct.prenom, ct.nom].filter(Boolean).join(" ") : c.name || "", prenom: ct ? (ct.prenom || "") : pro ? "" : String(c.name || "").split(" ")[0], nom: ct ? ct.nom || "" : "", societe: pro ? c.name || "" : "", client_id: +c.id, pro };
  };
  const echeanceOf = (d: A) => d.ech ? D(d.ech) : (D(d.date) ? new Date(+D(d.date)! + (+soc.echeance || 30) * 864e5) : null);
  // Montant TTC figé à la validation (ttcF) ; reste dû = TTC − paiements − avoirs validés
  const dueOf = (d: A) => { if (d.ttcF == null) return null; const paid = arr(d.pays).reduce((s, x) => s + (+x.m || 0), 0); const av = vdocs.filter((x) => x.t === "F" && x.sub === "avoir" && x.num && +x.orig === +d.id).reduce((s, x) => s + (+x.ttcF || 0), 0); return Math.round((+d.ttcF - paid - av) * 100) / 100; };
  const lastBuy = new Map<number, Date>();
  const bump = (id: number, d: Date | null) => { if (!d) return; const x = lastBuy.get(id); if (!x || d > x) lastBuy.set(id, d); };
  orders.forEach((o) => { if (!["Annulée", "À vérifier"].includes(o.status)) bump(+o.client, D(o.date)); });
  vdocs.forEach((d) => { if ((d.t === "F" && d.num && d.sub !== "avoir") || (d.t === "C" && d.st !== "Annulée")) bump(+d.client, D(d.date)); });
  const { data: inbox } = await admin.from("ao_inbox").select("created_at,payload").gte("created_at", new Date(+now - 400 * 864e5).toISOString()).limit(5000);
  const boughtAfter = (email: string, after: Date, pid?: number) => (inbox || []).find((x: A) => String(x.payload?.email || "").toLowerCase() === email && new Date(x.created_at) > after && (!pid || arr(x.payload?.lines).some((l: A) => +l.pid === pid)));
  const htOf = (d: A) => { const r = 1 - (+d.rem || 0) / 100; return Math.round(arr(d.lines).filter((l) => !l.kind).reduce((s, l) => s + (+l.qty || 0) * (+l.pu || 0) * (1 - (+l.rem || 0) / 100), 0) * r * 100) / 100; };
  const dayP = now.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  // Prix de l'e-mail : remise pro ou remise boutique du jour (p.rem), la meilleure des deux
  const priceFor = (p: A, pro: boolean) => { let u = Math.round(+p.price * (pro && remPro ? 1 - remPro / 100 : 1) * 100) / 100; arr(p.rem).forEach((x: A) => { if ((x[1] && dayP < x[1]) || (x[2] && dayP > x[2]) || !(+x[0] > 0 && +x[0] <= 90)) return; u = Math.min(u, Math.round(+x[3] * (1 - +x[0] / 100) * 100) / 100); }); return u; };

  // ---------- 1. Entrées ----------
  const since = (k: string) => D(T[k].since) || now;
  const entries: A[] = [];
  const add = (tunnel: string, key: string, p: A, at: Date, data: A) => { if (p) entries.push({ tunnel, key, email: p.email, name: p.name || null, prenom: p.prenom || null, client_id: p.client_id || null, pro: !!p.pro, entered_at: at.toISOString(), data: { ...data, nom: p.nom || "", societe: p.societe || "" } }); };

  if (T.devis?.on) vdocs.forEach((d) => {
    if (d.t !== "D" || d.st !== "Envoyé") return;
    const sent = D(d.sent) || D(d.date); if (!sent || sent < since("devis")) return;
    const fin = new Date(+(D(d.date) || sent) + (+d.valid || 30) * 864e5); if (fin < now) return;
    add("devis", "D:" + d.id, person(byId.get(+d.client), d.contact), sent, { numero: d.num || "", doc: +d.id, fin: fin.toISOString(), ht: htOf(d) });
  });
  if (T.impaye?.on) {
    const retro = Math.max(0, Math.min(365, +(T.impaye.p?.retro) || 0)), from0 = new Date(+since("impaye") - retro * 864e5);
    vdocs.forEach((d) => {
      if (d.t !== "F" || !d.num || d.sub === "avoir" || d.relance === false) return;
      const ech = echeanceOf(d), due = dueOf(d); if (!ech || due == null || due <= 0.005 || ech > now || ech < from0) return;
      add("impaye", "I:" + d.id, personAny(byId.get(+d.client), d.contact), ech, { numero: d.num || "", doc: +d.id, ech: ech.toISOString(), due, ttc: +d.ttcF || 0 });
    });
  }
  if (T.panier?.on) {
    const { data: carts } = await admin.from("ao_carts").select("*").lte("updated_at", new Date(+now - 45 * 60e3).toISOString()).gte("updated_at", since("panier").toISOString());
    for (const c of carts || []) {
      const items = arr(c.items).filter((l) => cat.has(+l.pid) && +l.qty > 0); if (!items.length) continue;
      const at = new Date(c.updated_at); if (boughtAfter(c.email, at)) continue;
      const cl = clients.find((x) => String(x.email || "").toLowerCase() === c.email);
      const p = cl ? person(cl) : (unsub.has(c.email) ? null : { email: c.email, name: "", prenom: "", client_id: null, pro: false });
      add("panier", "P:" + c.user_id + ":" + +at, p, at, { user: c.user_id, items: items.map((l) => [+l.pid, +l.qty]), ht: +c.ht || 0, cartAt: c.updated_at });
    }
  }
  if (T.bienvenue?.on) {
    const { data: mem } = await admin.from("ao_members").select("email,name,role,created_at").in("role", ["Client", "Client pro"]).gte("created_at", since("bienvenue").toISOString());
    (mem || []).forEach((m: A) => {
      const e = String(m.email || "").toLowerCase(); if (!EMAIL.test(e) || unsub.has(e)) return;
      const cl = clients.find((x) => String(x.email || "").toLowerCase() === e);
      add("bienvenue", "B:" + e, cl ? person(cl) || null : { email: e, name: m.name || "", prenom: String(m.name || "").split(" ")[0], client_id: null, pro: m.role === "Client pro" }, new Date(m.created_at), {});
    });
  }
  if (T.apres?.on) {
    orders.forEach((o) => { const d = D(o.date); if (!d || d < since("apres") || !["Payée", "En préparation", "Expédiée", "Livrée"].includes(o.status)) return; add("apres", "O:" + o.id, person(byId.get(+o.client)), d, { numero: String(o.id), pids: arr(o.lines).map((l) => +l.pid) }); });
    vdocs.forEach((x) => { const d = D(x.date); if (x.t !== "C" || x.st === "Annulée" || !d || d < since("apres")) return; add("apres", "C:" + x.id, person(byId.get(+x.client), x.contact), d, { numero: x.num || "", pids: arr(x.lines).map((l) => +l.pid).filter(Boolean) }); });
  }
  if (T.stock?.on) {
    const { data: w } = await admin.from("ao_stock_watch").select("*").is("done_at", null).limit(2000);
    for (const x of w || []) {
      const p = cat.get(+x.pid); if (!p || !(+p.stock > 0)) continue;
      const cl = clients.find((c) => String(c.email || "").toLowerCase() === x.email);
      const pp = cl ? person(cl) : (unsub.has(x.email) ? null : { email: x.email, name: "", prenom: "", client_id: null, pro: false });
      add("stock", "S:" + x.id, pp, now, { pid: +x.pid });
      await admin.from("ao_stock_watch").update({ done_at: now.toISOString() }).eq("id", x.id);
    }
  }
  if (T.inactif?.on) {
    const mois = Math.max(1, Math.min(60, +(T.inactif.p?.mois) || 6)), anciens = !!T.inactif.p?.anciens;
    lastBuy.forEach((d, id) => {
      const due = new Date(+d + mois * 30.44 * 864e5); if (due > now) return;
      if (!anciens && due < since("inactif")) return;
      add("inactif", "I:" + id + ":" + d.toISOString().slice(0, 10), person(byId.get(id)), due > since("inactif") ? due : now, { last: d.toISOString(), mois });
    });
  }
  // ---------- Prospection ----------
  const needLeads = ["cadeau", "pub", "demande", "prospect"].some((k) => T[k]?.on);
  const { data: leads } = needLeads ? await admin.from("ao_leads").select("*").gte("at", new Date(+now - 120 * 864e5).toISOString()).order("at").limit(5000) : { data: [] as A[] };
  const leadP = (l: A) => { const e = String(l.email || "").toLowerCase(); if (!EMAIL.test(e) || unsub.has(e)) return null; const nm = String(l.name || "").trim(); return { email: e, name: nm, prenom: l.company ? "" : nm.split(" ")[0], nom: "", societe: l.company || "", client_id: null, pro: !!l.pro }; };
  if (T.cadeau?.on) (leads || []).forEach((l: A) => { const d = new Date(l.at); if (d < since("cadeau") || !l.consent || !["fenetre", "instagram", "facebook", "commentaire"].includes(l.source)) return; add("cadeau", "G:" + String(l.email).toLowerCase(), leadP(l), d, { source: l.source, campagne: l.campaign || "" }); });
  if (T.pub?.on) (leads || []).forEach((l: A) => { const d = new Date(l.at); if (d < since("pub") || !["page", "pub", "instagram_ads", "facebook_ads"].includes(l.source)) return; add("pub", "A:" + l.id, leadP(l), d, { source: l.source, campagne: l.campaign || "", projet: String(l.project || "").slice(0, 300) }); });
  if (T.demande?.on) (leads || []).forEach((l: A) => { const d = new Date(l.at); if (d < since("demande") || l.source !== "devis") return; add("demande", "Q:" + l.id, leadP(l), d, { projet: String(l.project || "").slice(0, 300) }); });
  if (T.prospect?.on) {
    const pp = T.prospect.p || {}, lists = arr(docs.mlists), want = String(pp.liste || "toutes");
    const per = Math.max(1, Math.min(300, +pp.parJour || 30));
    const { count: today } = await admin.from("ao_tun_runs").select("id", { count: "exact", head: true }).eq("tunnel", "prospect").gte("entered_at", new Date(+now - 864e5).toISOString());
    let room = per - (today || 0);
    const { data: had } = await admin.from("ao_tun_runs").select("key").eq("tunnel", "prospect").limit(20000);
    const done = new Set((had || []).map((x: A) => x.key));
    const known = new Set(clients.flatMap((c) => [c.email, ...arr(c.contacts).map((x) => x.email)]).filter(Boolean).map((e) => String(e).toLowerCase()));
    for (const L of lists) {
      if (room <= 0) break;
      if (want !== "toutes" && L.id !== want) continue;
      for (const m of arr(L.members)) {
        if (room <= 0) break;
        const e = String(m.email || "").trim().toLowerCase();
        if (!EMAIL.test(e) || !m.societe || m.optin === "non" || unsub.has(e) || known.has(e) || done.has("PR:" + e)) continue;
        done.add("PR:" + e);
        const before = entries.length;
        add("prospect", "PR:" + e, { email: e, name: [m.prenom, m.nom].filter(Boolean).join(" ") || m.societe, prenom: m.prenom || "", nom: m.nom || "", societe: m.societe, client_id: null, pro: true }, now, { liste: L.name || "", origine: String(m.origine || "").slice(0, 200) });
        if (entries.length > before) room--;
      }
    }
  }
  if (T.operation?.on) {
    const op = T.operation.p || {}, deb = dayStart(op.debut), fin = dayEnd(op.fin);
    const first = Math.max(0, ...arr(T.operation.steps).filter((x) => x.on !== false && x.at?.u === "avd").map((x) => +x.at.n || 0));
    if (deb && fin && fin > now && +now >= +deb - first * 864e5) {
      const seg = String(op.segment || "Tous"), seen = new Set<string>();
      const okSeg = (pro: boolean) => seg === "Tous" || (seg === "Pro" ? pro : !pro);
      clients.forEach((c) => { const p = person(c); if (!p || seen.has(p.email) || !okSeg(p.pro)) return; const opt = arr(c.contacts).find((x) => String(x.email || "").toLowerCase() === p.email)?.optin || c.optin; if (!p.pro && opt !== "oui" && !lastBuy.has(+c.id)) return; seen.add(p.email); add("operation", "OP:" + op.debut + ":" + p.email, p, now, { op: op.nom || "", debut: op.debut, finop: op.fin }); });
      arr(docs.mlists).forEach((L) => arr(L.members).forEach((m) => { const e = String(m.email || "").trim().toLowerCase(), pro = !!m.societe; if (!EMAIL.test(e) || seen.has(e) || unsub.has(e) || m.optin === "non" || (!pro && m.optin !== "oui") || !okSeg(pro)) return; seen.add(e); add("operation", "OP:" + op.debut + ":" + e, { email: e, name: [m.prenom, m.nom].filter(Boolean).join(" "), prenom: m.prenom || "", nom: m.nom || "", societe: m.societe || "", client_id: null, pro }, now, { op: op.nom || "", debut: op.debut, finop: op.fin }); }));
    }
  }
  let entered = 0;
  for (let i = 0; i < entries.length; i += 200) {
    const part = entries.slice(i, i + 200);
    const { data, error } = await admin.from("ao_tun_runs").upsert(part, { onConflict: "tunnel,key", ignoreDuplicates: true }).select("id");
    if (error) log.push("entrées : " + error.message); else entered += (data || []).length;
  }

  // ---------- 2. Sorties ----------
  const { data: runs } = await admin.from("ao_tun_runs").select("*").eq("status", "en cours").limit(3000);
  const signs = new Map<number, A>();
  const devisIds = (runs || []).filter((r: A) => r.tunnel === "devis").map((r: A) => +r.data?.doc).filter(Boolean);
  if (devisIds.length) { const { data: sg } = await admin.from("ao_sign").select("token,doc_id,status,created_at").in("doc_id", devisIds).order("created_at", { ascending: false }); (sg || []).forEach((s: A) => { if (!signs.has(+s.doc_id)) signs.set(+s.doc_id, s); }); }
  const { data: carts2 } = await admin.from("ao_carts").select("user_id,items,updated_at");
  const cartBy = new Map<string, A>((carts2 || []).map((c: A) => [c.user_id, c]));
  const exitR = async (r: A, status: string, reason: string, value?: number) => { r.status = status; await admin.from("ao_tun_runs").update({ status, exit_reason: reason, exited_at: now.toISOString(), value: value ?? null }).eq("id", r.id); };
  let exits = 0;
  for (const r of runs || []) {
    const at = new Date(r.entered_at);
    if (r.tunnel === "impaye") {
      const d = vdocs.find((x) => +x.id === +r.data?.doc && x.t === "F");
      if (!d) { await exitR(r, "sorti", "Facture introuvable"); exits++; continue; }
      if (d.relance === false) { await exitR(r, "sorti", "Relances arrêtées sur cette facture"); exits++; continue; }
      const due = dueOf(d);
      if (due != null && due <= 0.005) { await exitR(r, "converti", "Facture réglée", +r.data?.due || 0); exits++; continue; }
      if (due != null) r.data.due = due;
      if (!T[r.tunnel]?.on) r._pause = true;
      continue;
    }
    if (unsub.has(r.email)) { await exitR(r, "sorti", "Désinscrit"); exits++; continue; }
    if (r.tunnel === "devis") {
      const d = vdocs.find((x) => +x.id === +r.data?.doc), s = signs.get(+r.data?.doc);
      if (s && s.status === "signe") { await exitR(r, "converti", "Devis signé en ligne", +r.data?.ht || 0); exits++; continue; }
      if (!d) { await exitR(r, "sorti", "Devis supprimé"); exits++; continue; }
      if (d.st === "Accepté") { await exitR(r, "converti", "Devis accepté", htOf(d)); exits++; continue; }
      if (d.st === "Refusé" || (s && s.status === "refuse")) { await exitR(r, "sorti", "Devis refusé"); exits++; continue; }
      if (d.st !== "Envoyé") { await exitR(r, "sorti", "Devis passé en « " + (d.st || "Brouillon") + " »"); exits++; continue; }
      if (new Date(r.data?.fin) < now) { await exitR(r, "sorti", "Devis expiré"); exits++; continue; }
      if (s) r.data.sign = s.token;
    } else if (r.tunnel === "panier") {
      const b = boughtAfter(r.email, at); if (b) { await exitR(r, "converti", "Commande passée", Math.round((+b.payload?.amount || 0) / 1.2 * 100) / 100); exits++; continue; }
      const c = cartBy.get(r.data?.user);
      if (!c || !arr(c.items).length) { await exitR(r, "sorti", "Panier vidé"); exits++; continue; }
      if (+new Date(c.updated_at) !== +new Date(r.data?.cartAt)) { await exitR(r, "sorti", "Panier modifié (nouveau départ)"); exits++; continue; }
    } else if (r.tunnel === "bienvenue" || r.tunnel === "inactif") {
      const b = boughtAfter(r.email, at), o = r.client_id && lastBuy.get(+r.client_id);
      if (b || (o && o > at)) { await exitR(r, "converti", r.tunnel === "inactif" ? "Est revenu acheter" : "Première commande", b ? Math.round((+b.payload?.amount || 0) / 1.2 * 100) / 100 : undefined); exits++; continue; }
    } else if (r.tunnel === "prospect" || r.tunnel === "cadeau" || r.tunnel === "pub" || r.tunnel === "demande" || r.tunnel === "operation") {
      const b = boughtAfter(r.email, at);
      if (b) { await exitR(r, "converti", "A commandé", Math.round((+b.payload?.amount || 0) / 1.2 * 100) / 100); exits++; continue; }
      const cl = clients.find((c) => [c.email, ...arr(c.contacts).map((x) => x.email)].some((e) => String(e || "").toLowerCase() === r.email));
      if (cl) {
        const o = lastBuy.get(+cl.id); if (o && o > at) { await exitR(r, "converti", "Est devenu client"); exits++; continue; }
        const dv = vdocs.find((d) => d.t === "D" && +d.client === +cl.id && (D(d.sent) || D(d.date) || new Date(0)) > at && ["Envoyé", "Accepté"].includes(d.st));
        if (dv && r.tunnel !== "operation") { await exitR(r, "converti", "Devis " + (dv.num || "") + " envoyé (relance de devis ensuite)", htOf(dv)); exits++; continue; }
      }
      if (r.tunnel === "prospect") {
        const { data: mb } = await admin.from("ao_members").select("id").ilike("email", r.email).limit(1);
        if (mb && mb.length) { await exitR(r, "converti", "A créé son compte"); exits++; continue; }
        if ((leads || []).some((l: A) => String(l.email).toLowerCase() === r.email && new Date(l.at) > at)) { await exitR(r, "converti", "A demandé un devis"); exits++; continue; }
      }
      if (r.tunnel === "operation" && r.data?.finop && (dayEnd(r.data.finop) || now) < now) { await exitR(r, "fini", "Opération terminée"); exits++; continue; }
    } else if (r.tunnel === "stock") {
      const b = boughtAfter(r.email, at, +r.data?.pid); if (b) { await exitR(r, "converti", "Produit acheté", Math.round((+b.payload?.amount || 0) / 1.2 * 100) / 100); exits++; continue; }
    }
    if (!T[r.tunnel]?.on) r._pause = true; // tunnel en pause : la personne attend
  }

  // ---------- 3. Étapes ----------
  const { data: q0 } = await admin.from("ao_tun_runs").select("*").eq("status", "en cours").or(`next_at.is.null,next_at.lte.${now.toISOString()}`).limit(400);
  const due = (q0 || []).filter((r: A) => T[r.tunnel]?.on);
  const from = M.from || {};
  let mails = 0, calls = 0;
  const { data: author } = await admin.from("ao_members").select("user_id,name").not("user_id", "is", null).not("role", "in", "(Client,\"Client pro\")").order("id").limit(1).maybeSingle();
  const anchor = (r: A, st: A) => {
    const n = +st.at?.n || 0, u = st.at?.u || "j", e = +new Date(r.entered_at);
    if (u === "h") return new Date(e + n * 3600e3);
    if (u === "fin" && r.data?.fin) return new Date(+new Date(r.data.fin) - n * 864e5);
    if (u === "avd" || u === "deb" || u === "avf") { const op = T.operation?.p || {}; const d0 = dayStart(r.data?.debut || op.debut), d1 = dayEnd(r.data?.finop || op.fin); if (u === "avd" && d0) return new Date(+d0 - n * 864e5); if (u === "deb" && d0) return new Date(+d0 + n * 864e5); if (u === "avf" && d1) return new Date(+d1 - n * 864e5 - 15 * 3600e3); }
    return new Date(e + n * 864e5);
  };
  for (const r of due) {
    const cfg = T[r.tunnel], steps = arr(cfg.steps), p = cfg.p || {};
    let i = r.step, data = { ...(r.data || {}) }; const q: number[] = arr(data.q);
    if (r.next_at == null) { // première fois : on se cale sur la première étape active
      while (i < steps.length && steps[i].on === false) i++;
      if (i >= steps.length) { await admin.from("ao_tun_runs").update({ status: "fini", exited_at: now.toISOString(), exit_reason: "Aucune étape active" }).eq("id", r.id); continue; }
      const t = anchor(r, steps[i]);
      if (t > now) { await admin.from("ao_tun_runs").update({ step: i, next_at: t.toISOString() }).eq("id", r.id); continue; }
    }
    // Une étape trop ancienne (tunnel activé après coup) n'est pas rattrapée au-delà de 2 jours
    for (let guard = 0; guard < 6 && i < steps.length; guard++) {
      const st = steps[i]; const t = anchor(r, st);
      if (t > now) break;
      i++;
      if (st.on === false || +now - +t > 2 * 864e5) continue;
      let clicked: boolean | null = null;
      if (st.only === "clic" || st.only === "noclic") {
        if (q.length) { const { data: ev } = await admin.from("ao_mail_events").select("id").in("qid", q).eq("event", "clic").limit(1); clicked = !!(ev && ev.length); } else clicked = false;
        if (st.only === "clic" && !clicked) continue;
        if (st.only === "noclic" && clicked) continue;
      }
      if (st.link === "avis" && !p.avis) continue;
      if (st.kind === "appel") {
        if (!author) continue;
        const who = [r.name || r.email, r.name ? "(" + r.email + ")" : ""].join(" ").trim();
        const body = `📞 À appeler : ${who}\n${LABEL[r.tunnel]}${data.numero ? " · " + data.numero : ""} — ${st.note || "a cliqué dans un e-mail du tunnel"}.`;
        await admin.from("ao_notes").insert({ scope: "team", body, author_id: author.user_id, author_name: "Tunnel de vente", link: data.doc ? { k: "vdoc", id: data.doc, label: (r.tunnel === "impaye" ? "Facture " : "Devis ") + (data.numero || "") } : (r.client_id ? { k: "tab", tab: "ent", label: "Client" } : null) });
        calls++; continue;
      }
      // Offre (code personnel)
      let code = "", pct = 0, fin = "";
      if (st.offer) {
        pct = Math.max(0, Math.min(50, +p.remise || 0));
        const seuil = +p.seuil || 0;
        if (!pct || (r.tunnel === "panier" && (+data.ht || 0) < seuil)) { if (st.offerOnly !== false) continue; }
        else {
          code = code6(); const days = Math.max(1, Math.min(60, +p.validite || 3)); const exp = r.tunnel === "operation" && dayEnd(p.fin) ? dayEnd(p.fin)! : new Date(+now + days * 864e5); fin = frD(exp);
          await admin.from("ao_tun_codes").insert({ code, email: r.email, pct, min_ht: r.tunnel === "panier" ? 0 : +p.minHt || 0, expires_at: exp.toISOString(), tunnel: r.tunnel, run_id: r.id });
          data.code = code;
        }
      }
      // Lien et bloc
      let lien = SITE(), bloc = "";
      const card = (pp: A, qty?: number) => { const pr = priceFor(pp, r.pro); return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e8e1d3;border-radius:10px;margin:0 0 8px"><tr>${pp.img ? `<td width="96" style="padding:10px"><img src="${esc(abs(pp.img))}" alt="" width="76" style="display:block;width:76px;height:auto;border:0;border-radius:6px"></td>` : ""}<td style="padding:10px;font:15px/1.4 Arial,sans-serif;color:#2b2a27"><b>${esc(pp.name)}</b>${qty ? `<br><span style="color:#8a8579">Quantité : ${qty}</span>` : ""}<br>${eur(pr)} HT${r.pro && remPro ? " (prix pro)" : ""}</td></tr></table>`; };
      if (r.tunnel === "devis") { lien = data.sign ? SITE() + "?signer=" + data.sign : SITE() + "#compte"; bloc = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e8e1d3;border-radius:10px"><tr><td style="padding:12px 14px;font:15px/1.5 Arial,sans-serif;color:#2b2a27">Devis <b>${esc(data.numero)}</b> · ${eur(+data.ht || 0)} HT<br><span style="color:#8a8579">Valable jusqu'au ${frD(new Date(data.fin))}</span></td></tr></table>`; }
      else if (r.tunnel === "impaye") { lien = SITE() + "#compte"; bloc = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e8e1d3;border-radius:10px"><tr><td style="padding:12px 14px;font:15px/1.5 Arial,sans-serif;color:#2b2a27">Facture <b>${esc(data.numero)}</b> · échéance ${frD(new Date(data.ech))}<br>Reste à régler : <b>${eur(+data.due || 0)}</b>${soc.iban ? `<br><span style="color:#8a8579">Virement : IBAN ${esc(soc.iban)}${soc.bic ? " · BIC " + esc(soc.bic) : ""} · référence ${esc(data.numero)}</span>` : ""}</td></tr></table>`; }
      else if (r.tunnel === "panier") { lien = SITE() + "?panier=1"; bloc = arr(data.items).map((x: number[]) => cat.get(+x[0]) ? card(cat.get(+x[0]), +x[1]) : "").join(""); }
      else if (r.tunnel === "stock") { const pp = cat.get(+data.pid); lien = SITE() + "#produit-" + (pp?.url || data.pid); bloc = pp ? card(pp) : ""; }
      else if (r.tunnel === "apres") { lien = st.link === "avis" && p.avis ? p.avis : SITE(); if (st.link === "lies") { const cats = new Set(arr(data.pids).map((id) => cat.get(id)?.cat).filter(Boolean)); const sug = [...cat.values()].filter((x) => cats.has(x.cat) && !arr(data.pids).includes(+x.id) && x.img).slice(0, 3); bloc = sug.map((x) => card(x)).join(""); } }
      else if (st.link === "guide") { lien = SITE() + "guide-eclairage-avenir-origin.pdf"; }
      else if (st.link === "devis") { lien = SITE() + "#demande-devis"; }
      else { lien = SITE(); const sug = [...cat.values()].filter((x) => x.img && x.web !== false).sort((a, b) => +b.id - +a.id).slice(0, 3); if (st.link === "nouveautes") bloc = sug.map((x) => card(x)).join(""); }
      const fill = (s: string, html: boolean) => {
        const v: Record<string, string> = { prenom: r.prenom || "", nom: data.nom || "", societe: data.societe || "", numero: data.numero || "", lien, code, remise: pct ? pct + " %" : "", fin: data.fin && r.tunnel === "devis" ? frD(new Date(data.fin)) : fin, nbmois: String(p.mois || ""), guide: SITE() + "guide-eclairage-avenir-origin.pdf", operation: String(p.nom || data.op || ""), origine: String(data.origine || ""), debut: p.debut ? frD(dayStart(p.debut)!) : "", finop: p.fin ? frD(dayEnd(p.fin)!) : "", montant: data.due != null ? eur(+data.due) : "", echeance: data.ech ? frD(new Date(data.ech)) : "", iban: String(soc.iban || "") };
        let o = String(s || "").replace(/\{\{(prenom|nom|societe|numero|lien|code|remise|fin|nbmois|guide|operation|debut|finop|origine|montant|echeance|iban)\}\}/g, (_m, k) => html ? esc(v[k]) : v[k]);
        if (html) o = o.split("%%BLOC%%").join(bloc);
        return o.replace(/Bonjour ,/g, "Bonjour,");
      };
      if (!st.html || !st.subject) continue;
      const ins = { kind: r.tunnel === "impaye" ? "trans" : "auto", campaign: `tun-${r.tunnel}-${i - 1}`, to_email: r.email, to_name: r.name || null, client_id: r.client_id || null, from_name: from.name || soc.nom || "Avenir Origin", from_email: from.email || "contact@avenir-origin.com", reply_to: from.reply || null, subject: fill(st.subject, false).slice(0, 200), html: fill(st.html, true), send_after: now.toISOString(), by_who: "Tunnel " + LABEL[r.tunnel] };
      const { data: qq, error } = await admin.from("ao_mail_queue").insert(ins).select("id").single();
      if (error) { log.push("file : " + error.message); continue; }
      q.push(qq.id); mails++;
    }
    data.q = q.slice(-20);
    if (i >= steps.length) await admin.from("ao_tun_runs").update({ step: i, next_at: null, data, status: "fini", exit_reason: "Toutes les étapes faites", exited_at: now.toISOString() }).eq("id", r.id);
    else { let j = i; while (j < steps.length && steps[j].on === false) j++; await admin.from("ao_tun_runs").update({ step: j, next_at: j < steps.length ? anchor(r, steps[j]).toISOString() : now.toISOString(), data }).eq("id", r.id); }
  }
  if (mails) { try { fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/ao-mail?a=run`, { method: "POST" }).catch(() => {}); } catch { /* rien */ } }
  return { ok: true, actifs: active.length, entres: entered, sorties: exits, emails: mails, appels: calls, log };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const admin = await getAdmin();
  if (!admin) return out({ error: "Clé serveur introuvable" }, 500);
  const u = new URL(req.url);
  if (u.searchParams.get("a") === "lead") {
    const key = req.headers.get("x-ao-key") || "";
    const { data: kv } = await admin.from("ao_kv").select("v").eq("k", "lead_key").maybeSingle();
    if (!kv?.v || key.length < 20 || key !== kv.v) return out({ error: "Clé refusée" }, 401);
    let b: A = {}; try { b = await req.json(); } catch { /* rien */ }
    const e = String(b.email || "").trim().toLowerCase(); if (!EMAIL.test(e)) return out({ error: "E-mail invalide" }, 400);
    const src = ["instagram", "facebook", "instagram_ads", "facebook_ads", "commentaire", "autre"].includes(b.source) ? b.source : "autre";
    const { error } = await admin.from("ao_leads").insert({ email: e, name: String(b.name || "").slice(0, 120), phone: String(b.phone || "").slice(0, 30), company: String(b.company || "").slice(0, 120), project: String(b.project || "").slice(0, 2000), source: src, campaign: String(b.campaign || "").slice(0, 60), consent: !!b.consent, pro: !!b.company });
    return error ? out({ error: error.message }, 500) : out({ ok: true });
  }
  if (u.searchParams.get("a") === "newkey") {
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer /, ""); const { data: me } = await admin.auth.getUser(tok);
    const { data: mb } = me?.user ? await admin.from("ao_members").select("role").eq("user_id", me.user.id).maybeSingle() : { data: null };
    if (!mb || ["Client", "Client pro"].includes(mb.role)) return out({ error: "Réservé à l'équipe" }, 403);
    if (!mfaOk(tok, me?.user)) return out({ error: "Code à 6 chiffres requis : reconnectez-vous" }, 401);
    const k = [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await admin.from("ao_kv").upsert({ k: "lead_key", v: k, at: new Date().toISOString() });
    return out({ ok: true, key: k, url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/ao-tunnel?a=lead` });
  }
  try { return out(await run(admin)); } catch (e) { return out({ error: (e as Error).message || "Erreur" }, 500); }
});
