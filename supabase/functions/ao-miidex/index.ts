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
  const { data: kv } = await admin.from("ao_kv").select("k,v").in("k", ["miidex_key", "miidex_media"]);
  const K = Object.fromEntries((kv || []).map((x: { k: string; v: string }) => [x.k, x.v]));
  if (!K.miidex_key || req.headers.get("x-ao-key") !== K.miidex_key) return out({ error: "Clé refusée" }, 401);
  const SITE = "https://www.miidex.com";
  const n = Math.min(+(new URL(req.url).searchParams.get("n") || 15), 40);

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
