// Avenir Origin · copie des photos produits Miidex (FAB-DIS 2026) vers le stockage public « ao-photos »
// Appelée par la tâche planifiée « ao-miidex-photos » (en-tête x-ao-key = ao_kv « miidex_key »).
// Pour chaque produit Miidex sans photo : photo 1 en image principale, photo 2 en vue supplémentaire, puis mise en vente.
// Pour un produit qui a déjà sa photo mais aucune vue supplémentaire : ajoute la photo 2.
// Les liens photos du FAB-DIS 2026 ne répondent plus (404) : la photo est prise sur la fiche produit du site miidex.com
// (recherche par référence, fiche vérifiée par « Réf. <référence> », grandes images PrestaShop), à petit rythme.
import { createClient } from "npm:@supabase/supabase-js@2";

const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const UA = { "User-Agent": "Mozilla/5.0 (compatible; AvenirOrigin-photos/1.0)" };

async function get(u: string, ms = 15000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(u, { headers: UA, signal: c.signal, redirect: "follow" }); } finally { clearTimeout(t); }
}

Deno.serve(async (req) => {
  const url = Deno.env.get("SUPABASE_URL")!;
  const keys: string[] = [];
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); if (k.default) keys.push(k.default); keys.push(...(Object.values(k) as string[])); } catch { /* rien */ }
  const sr = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); if (sr) keys.push(sr);
  let admin = null as null | ReturnType<typeof createClient>;
  for (const k of [...new Set(keys)]) {
    const c = createClient(url, k, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: dd, error } = await c.from("ao_members").select("id").limit(1);
    if (!error && dd && dd.length) { admin = c; break; }
  }
  if (!admin) return out({ error: "Clé serveur Supabase indisponible" }, 500);
  const { data: kv } = await admin.from("ao_kv").select("k,v").in("k", ["miidex_key", "miidex_media", "miidex_root"]);
  const K = Object.fromEntries((kv || []).map((x: { k: string; v: string }) => [x.k, x.v]));
  if (!K.miidex_key || req.headers.get("x-ao-key") !== K.miidex_key) return out({ error: "Clé refusée" }, 401);
  const SITE = "https://www.miidex.com";
  const n = Math.min(+(new URL(req.url).searchParams.get("n") || 15), 40);
  if (new URL(req.url).searchParams.get("a") === "docs") return await docsRun(admin, url, n, SITE);
  // Copie ponctuelle de fichiers « m/… » du stockage Supabase « ao-docs » vers OVH (www/docs/m/), par extension (?a=ovhcopy&ext=ldt)
  if (new URL(req.url).searchParams.get("a") === "ovhcopy") {
    const ext = (new URL(req.url).searchParams.get("ext") || "ldt").replace(/[^a-z0-9]/gi, "").toLowerCase();
    const all: string[] = [];
    for (let off = 0; off < 10000; off += 1000) { const { data: L, error } = await admin.storage.from("ao-docs").list("m", { limit: 1000, offset: off }); if (error) return out({ error: error.message }, 500); (L || []).forEach((f: { name: string }) => { if (f.name.toLowerCase().endsWith("." + ext)) all.push("m/" + f.name); }); if (!L || L.length < 1000) break; }
    const done: string[] = [], err: string[] = [];
    for (const path of all) { try { const { data: b, error } = await admin.storage.from("ao-docs").download(path); if (error || !b) throw new Error(error?.message || "téléchargement impossible"); await ovhPut(path, new Uint8Array(await b.arrayBuffer())); done.push(path); } catch (e) { err.push(path + " : " + ((e as Error).message || e)); } }
    return out({ ok: err.length === 0, ext, total: all.length, copies: done.length, erreurs: err });
  }

  // produits Miidex retrouvés dans le FAB-DIS, sans photo ou sans vue supplémentaire, pas encore tentés
  const { data: rows, error } = await admin.rpc("ao_miidex_todo", { lim: n });
  if (error) return out({ error: error.message }, 500);
  const items = (rows || []) as { id: number; data: Record<string, unknown> }[];
  const res: unknown[] = [];
  let i = 0, changed = 0;

  // fiche produit miidex.com pour une référence : liste des grandes images (null = pas de fiche)
  async function photosOf(ref: string): Promise<string[] | null> {
    const r = await get(`${SITE}/recherche?controller=search&s=${encodeURIComponent(ref)}`);
    if (!r.ok) throw new Error("Recherche miidex.com : " + r.status);
    const h = await r.text();
    const links: string[] = [];
    const re = /href="((?:https:\/\/www\.miidex\.com)?\/[a-z0-9-]+\/\d+-[a-z0-9-]+\.html)"/gi; let m;
    while ((m = re.exec(h)) && links.length < 4) { const u = m[1].startsWith("http") ? m[1] : SITE + m[1]; if (!links.includes(u)) links.push(u); }
    const esc = ref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // la fiche doit afficher « Référence : <ref> » (pas seulement la citer dans un produit associé)
    const refRe = new RegExp("R[ée]f[ée]rence\\s*:?\\s*</(?:span|th)>\\s*<(?:span|td)[^>]*>\\s*" + esc + "\\s*<", "i");
    for (const u of links) {
      const pg = await get(u); if (!pg.ok) continue;
      const t = await pg.text();
      if (!refRe.test(t)) continue;
      const slug = u.split("/").pop()!.replace(/^\d+-/, "").replace(/\.html$/, "");
      const imgs: string[] = [];
      const og = t.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i); if (og) imgs.push(og[1]);
      for (const k of t.matchAll(/https:\/\/www\.miidex\.com\/\d+-large_default\/([a-z0-9-]+)\.(?:jpe?g|png|webp)/gi)) if (k[1] === slug) imgs.push(k[0]);
      return [...new Set(imgs)];
    }
    return null;
  }

  async function copy(src: string, path: string) {
    const r = await get(src);
    if (!r.ok) return null;
    const type = r.headers.get("content-type") || "";
    if (!/image\//.test(type)) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length < 1500 || buf.length > 6_000_000) return null;
    const up = await admin!.storage.from("ao-photos").upload(path, buf, { contentType: type, upsert: true, cacheControl: "604800" });
    if (up.error) throw new Error(up.error.message);
    return `${url}/storage/v1/object/public/ao-photos/${path}?v=${Date.now()}`;
  }

  async function worker() {
    while (i < items.length) {
      const it = items[i++];
      const d = { ...(it.data || {}) } as Record<string, unknown>;
      const ref = String(d.supRef || "");
      try {
        const had = typeof d.img === "string" && d.img !== "";
        const patch: Record<string, unknown> = { photoMiidex: new Date().toISOString() };
        const L = await photosOf(ref);
        if (!L || !L.length) patch.photoMiss = L ? "fiche sans photo" : "pas de fiche sur miidex.com";
        else {
          let rest = L;
          if (!had) {
            const a = await copy(L[0], `p/${it.id}.jpg`);
            if (a) { patch.img = a; patch.imgPath = "miidex"; patch.web = true; patch.src = SITE; }
            rest = L.slice(1);
          }
          const imgs = Array.isArray(d.imgs) ? d.imgs as string[] : [];
          if (!imgs.length && (had || patch.img) && rest.length) {
            const add: string[] = [];
            for (const [j, u] of rest.slice(0, 3).entries()) { const b = await copy(u, `p/${it.id}-${j + 2}.jpg`); if (b) add.push(b); }
            if (add.length) patch.imgs = add;
          }
        }
        const nd = { ...d, ...patch };
        const { error: e2 } = await admin!.from("ao_products").update({ data: nd, updated_at: new Date().toISOString(), who: "Claude · photos Miidex" }).eq("id", it.id);
        if (e2) throw new Error(e2.message);
        if (patch.img || patch.imgs) changed++;
        res.push({ id: it.id, ref, img: !!patch.img, vues: Array.isArray(patch.imgs) ? (patch.imgs as string[]).length : 0, info: patch.photoMiss || "" });
      } catch (e) { res.push({ id: it.id, ref, error: (e as Error).message || "Erreur" }); }
    }
  }
  await Promise.all([worker(), worker()]);
  if (changed) await admin.rpc("ao_refresh_public_catalog");
  const { data: left } = await admin.rpc("ao_miidex_todo_count");
  return out({ ok: true, traites: items.length, avec_photo: changed, reste: left, results: res });
});

// ---------- Fiches techniques et notices (?a=docs) ----------
// Source 1 : liens du FAB-DIS 2026 (ao_kv « miidex_root » + FICHES_TECHNIQUES/<ref>-FT.pdf, NOTICE/<ref>-notice.pdf).
// Source 2 (si un fichier manque) : pièces jointes de la fiche miidex.com (« <ref> - FICHE TECHNIQUE », « NOTICE », « LDT »).
// Fichiers déposés chez OVH dans www/docs/m/ (m/<id>-ft.pdf…), lisibles par tous : https://avenir-origin.com/docs/m/<fichier>.
// Dépôt par www/api/docs.php, demande signée (HMAC SHA-256) avec le secret du relais e-mail MAIL_RELAY_SECRET.
const DOCS_API = () => (Deno.env.get("MAIL_RELAY_URL") || "https://www.avenir-origin.com/api/mail.php").replace(/mail\.php.*$/, "docs.php");
async function ovhPut(path: string, buf: Uint8Array) {
  const sec = Deno.env.get("MAIL_RELAY_SECRET") || ""; if (sec.length < 16) throw new Error("MAIL_RELAY_SECRET absent : dépôt OVH impossible");
  const name = path.replace(/^m\//, ""), ts = Math.floor(Date.now() / 1000);
  const hx = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  const sha = hx(await crypto.subtle.digest("SHA-256", buf));
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(sec), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = hx(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`put|${name}|${ts}|${sha}`)));
  const r = await fetch(`${DOCS_API()}?a=put&upsert=1&name=${encodeURIComponent(name)}`, { method: "POST", headers: { "content-type": "application/octet-stream", "x-ao-sign": sig, "x-ao-ts": String(ts) }, body: buf });
  let j: Record<string, unknown> = {}; try { j = await r.json(); } catch (_) { /* */ }
  if (!r.ok || j.ok !== true) throw new Error("OVH : " + String(j.error || r.status));
}
type Doc = { t: string; n: string; s: number; path: string; src: string; at: string };
const LAB: Record<string, string> = { ft: "Fiche technique", notice: "Notice de pose", ldt: "Photométrie (LDT)" };
// deno-lint-ignore no-explicit-any
async function docsRun(admin: any, url: string, n: number, SITE: string) {
  const { data: kv } = await admin.from("ao_kv").select("v").eq("k", "miidex_root").maybeSingle();
  const root = kv?.v ? (kv.v.endsWith("/") ? kv.v : kv.v + "/") : "";
  const { data: rows, error } = await admin.rpc("ao_miidex_docs_todo", { lim: n });
  if (error) return out({ error: error.message }, 500);
  const items = (rows || []) as { id: number; data: Record<string, unknown> }[];
  const res: unknown[] = []; let i = 0, changed = 0;
  async function grab(src: string, path: string, ext: string) {
    const r = await get(src, 25000);
    if (!r.ok) return 0;
    const type = (r.headers.get("content-type") || "").toLowerCase();
    if (ext === "pdf" && !/pdf|octet-stream/.test(type)) return 0;
    if (/text\/html/.test(type)) return 0;
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length < 800 || buf.length > 25_000_000) return 0;
    if (ext === "pdf" && !(buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46)) return 0;
    await ovhPut(path, buf);
    return buf.length;
  }
  async function pageDocs(ref: string): Promise<Record<string, string>> {
    const r = await get(`${SITE}/recherche?controller=search&s=${encodeURIComponent(ref)}`);
    if (!r.ok) return {};
    const h = await r.text(); const links: string[] = [];
    const re = /href="((?:https:\/\/www\.miidex\.com)?\/[a-z0-9-]+\/\d+-[a-z0-9-]+\.html)"/gi; let m;
    while ((m = re.exec(h)) && links.length < 4) { const u = m[1].startsWith("http") ? m[1] : SITE + m[1]; if (!links.includes(u)) links.push(u); }
    const esc = ref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const refRe = new RegExp("R[ée]f[ée]rence\\s*:?\\s*</(?:span|th)>\\s*<(?:span|td)[^>]*>\\s*" + esc + "\\s*<", "i");
    for (const u of links) {
      const pg = await get(u); if (!pg.ok) continue; const t = await pg.text();
      if (!refRe.test(t)) continue;
      const outp: Record<string, string> = {};
      const re2 = new RegExp('href="((?:https:)?//www\\.miidex\\.com/index\\.php\\?controller=attachment&(?:amp;)?id_attachment=\\d+)"[^>]*>\\s*' + esc + "\\s*-\\s*(FICHE TECHNIQUE|NOTICE|LDT)\\s*<", "gi");
      let k; while ((k = re2.exec(t))) { const typ = /FICHE/i.test(k[2]) ? "ft" : /NOTICE/i.test(k[2]) ? "notice" : "ldt"; const href = k[1].replace(/&amp;/g, "&"); outp[typ] = href.startsWith("//") ? "https:" + href : href; }
      return outp;
    }
    return {};
  }
  async function worker() {
    while (i < items.length) {
      const it = items[i++]; const d = { ...(it.data || {}) } as Record<string, unknown>; const ref = String(d.supRef || "");
      try {
        const now = new Date().toISOString(); const got: Doc[] = [];
        if (root) {
          const s1 = await grab(`${root}FICHES_TECHNIQUES/${encodeURIComponent(ref)}-FT.pdf`, `m/${it.id}-ft.pdf`, "pdf");
          if (s1) got.push({ t: "ft", n: LAB.ft, s: s1, path: `m/${it.id}-ft.pdf`, src: "miidex", at: now });
          const s2 = await grab(`${root}NOTICE/${encodeURIComponent(ref)}-notice.pdf`, `m/${it.id}-notice.pdf`, "pdf");
          if (s2) got.push({ t: "notice", n: LAB.notice, s: s2, path: `m/${it.id}-notice.pdf`, src: "miidex", at: now });
        }
        if (got.length < 2) {
          const P = await pageDocs(ref);
          for (const typ of ["ft", "notice", "ldt"]) {
            if (!P[typ] || got.some((g) => g.t === typ)) continue;
            const ext = typ === "ldt" ? "ldt" : "pdf"; const path = `m/${it.id}-${typ}.${ext}`;
            const sz = await grab(P[typ], path, ext);
            if (sz) got.push({ t: typ, n: LAB[typ], s: sz, path, src: "miidex", at: now });
          }
        }
        const keep = (Array.isArray(d.docs) ? d.docs as Doc[] : []).filter((x) => x.src !== "miidex" || !got.some((g) => g.t === x.t));
        const nd = { ...d, docs: [...keep, ...got], docsMiidex: now };
        const { error: e2 } = await admin.from("ao_products").update({ data: nd, updated_at: now, who: "Claude · fiches Miidex" }).eq("id", it.id);
        if (e2) throw new Error(e2.message);
        if (got.length) changed++;
        res.push({ id: it.id, ref, docs: got.map((g) => g.t).join(",") || "aucun" });
      } catch (e) { res.push({ id: it.id, ref, error: (e as Error).message || "Erreur" }); }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  if (changed) await admin.rpc("ao_refresh_public_catalog");
  const { data: left } = await admin.rpc("ao_miidex_docs_count");
  return out({ ok: true, traites: items.length, avec_docs: changed, reste: left, results: res });
}
