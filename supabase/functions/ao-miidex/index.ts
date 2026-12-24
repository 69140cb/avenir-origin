// Avenir Origin · copie des photos produits Miidex (FAB-DIS 2026) vers le stockage public « ao-photos »
// Appelée par la tâche planifiée « ao-miidex-photos » (en-tête x-ao-key = ao_kv « miidex_key »).
// Pour chaque produit Miidex sans photo : photo 1 en image principale, photo 2 en vue supplémentaire, puis mise en vente.
// Pour un produit qui a déjà sa photo mais aucune vue supplémentaire : ajoute la photo 2.
// L'adresse du dossier photos du FAB-DIS est gardée dans ao_kv « miidex_media » (jamais dans le code).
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
  if (!K.miidex_media) return out({ error: "Dossier photos Miidex non réglé" }, 500);
  const base = K.miidex_media.endsWith("/") ? K.miidex_media : K.miidex_media + "/";
  const n = Math.min(+(new URL(req.url).searchParams.get("n") || 30), 60);

  // produits Miidex retrouvés dans le FAB-DIS, sans photo ou sans vue supplémentaire, pas encore tentés
  const { data: rows, error } = await admin.rpc("ao_miidex_todo", { lim: n });
  if (error) return out({ error: error.message }, 500);
  const items = (rows || []) as { id: number; data: Record<string, unknown> }[];
  const res: unknown[] = [];
  let i = 0, changed = 0;

  async function copy(ref: string, num: string, path: string) {
    const r = await get(base + encodeURIComponent(`${ref}-${num}.jpg`));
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
        if (!had) {
          const a = await copy(ref, "01", `p/${it.id}.jpg`);
          if (a) { patch.img = a; patch.imgPath = "miidex"; patch.web = true; }
        }
        const imgs = Array.isArray(d.imgs) ? d.imgs as string[] : [];
        if (!imgs.length && (had || patch.img)) {
          const b = await copy(ref, "02", `p/${it.id}-2.jpg`);
          if (b) patch.imgs = [b];
        }
        const nd = { ...d, ...patch };
        const { error: e2 } = await admin!.from("ao_products").update({ data: nd, updated_at: new Date().toISOString(), who: "Claude · photos Miidex" }).eq("id", it.id);
        if (e2) throw new Error(e2.message);
        if (patch.img || patch.imgs) changed++;
        res.push({ id: it.id, ref, img: !!patch.img, vue2: !!patch.imgs });
      } catch (e) { res.push({ id: it.id, ref, error: (e as Error).message || "Erreur" }); }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (changed) await admin.rpc("ao_refresh_public_catalog");
  const { data: left } = await admin.rpc("ao_miidex_todo_count");
  return out({ ok: true, traites: items.length, avec_photo: changed, reste: left, results: res });
});
