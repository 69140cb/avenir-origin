// Avenir Origin · copie des photos produits depuis schift.fr vers le stockage public « ao-photos »
// Appelée par l'équipe quand un produit est mis en vente. Cherche la fiche schift.fr par référence puis par code-barres,
// vérifie que la fiche correspond (référence ou EAN présents), prend la grande image (og:image) et la copie.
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
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const SITE = "https://www.schift.fr";
const UA = { "User-Agent": "Mozilla/5.0 (compatible; AvenirOrigin-photos/1.0)", "Accept-Language": "fr-FR,fr;q=0.9" };
type Item = { id: number; ref?: string; ean?: string; name?: string; src?: string; img?: string };
// Copie en masse : adresse directe d'une image schift.fr (format PrestaShop « 123-large_default/nom.jpg »)
const DIRECT = /^https:\/\/www\.schift\.fr\/\d+-(large|medium|home)_default\/[\w.-]+\.(jpe?g|png|webp)$/i;
// Logos des références repris de l'ancien site avenir-origin.com (WebAcappella)
const DIRECT_AO = /^https:\/\/www\.avenir-origin\.com\/wafx_res\/Images\/[\w.%-]+$/i;

async function get(u: string, ms = 12000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(u, { headers: UA, signal: c.signal, redirect: "follow" }); } finally { clearTimeout(t); }
}
const low = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function firstProductLinks(html: string): string[] {
  const i = html.indexOf("product-miniature"); const part = i >= 0 ? html.slice(i) : html;
  const re = /href="(https?:\/\/(?:www\.)?schift\.fr\/[^"#?]+?\.html)"/g; const seen: string[] = []; let m;
  while ((m = re.exec(part)) && seen.length < 3) { if (!/\/content\/|\/module\/|\/blog/.test(m[1]) && !seen.includes(m[1])) seen.push(m[1]); }
  return seen;
}
function imageOf(html: string): string {
  const m = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i) || html.match(/data-image-large-src="([^"]+)"/i) || html.match(/(https?:\/\/(?:www\.)?schift\.fr\/\d+-large_default\/[^"'\s]+\.(?:jpe?g|png|webp))/i);
  return m ? m[1].replace(/&amp;/g, "&") : "";
}
async function findPage(it: Item): Promise<{ url: string; html: string } | null> {
  const keys = [it.ref, it.ean].map((x) => String(x || "").trim()).filter((x) => x.length >= 3);
  if (it.src && it.src.startsWith(SITE)) { const r = await get(it.src); if (r.ok) return { url: it.src, html: await r.text() }; }
  for (const q of keys) {
    const r = await get(`${SITE}/index.php?controller=search&s=${encodeURIComponent(q)}`); if (!r.ok) continue;
    const links = firstProductLinks(await r.text());
    for (const u of links) {
      const p = await get(u); if (!p.ok) continue; const h = await p.text(); const L = low(h);
      if (keys.some((k) => L.includes(low(k)))) return { url: u, html: h }; // la fiche contient bien la référence ou l'EAN
    }
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return out({ error: "Méthode non autorisée" }, 405);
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
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: me } = await admin.auth.getUser(token);
  if (!me?.user) return out({ error: "Connexion requise" }, 401);
  if (!mfaOk(token, me.user)) return out({ error: "Code à 6 chiffres requis : reconnectez-vous" }, 401);
  const { data: mb } = await admin.from("ao_members").select("role").eq("user_id", me.user.id).eq("active", true).maybeSingle();
  if (!mb || ["Client", "Client pro"].includes(mb.role)) return out({ error: "Réservé à l'équipe" }, 403);

  let b: { ping?: boolean; items?: Item[] } = {};
  try { b = await req.json(); } catch { return out({ error: "Requête illisible" }, 400); }
  if (b.ping) return out({ ok: true });
  const items = (b.items || []).filter((x) => x && Number.isFinite(+x.id)).slice(0, 24);
  const res: unknown[] = [];
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const it = items[i++];
      try {
        const direct = it.img && (DIRECT.test(it.img) || DIRECT_AO.test(it.img));
        const pg = direct ? { url: it.src && it.src.startsWith(SITE) ? it.src : SITE, html: "" } : await findPage(it);
        if (!pg) { res.push({ id: it.id, ok: false, error: "Fiche introuvable sur schift.fr" }); continue; }
        const img = direct ? it.img! : imageOf(pg.html);
        if (!img) { res.push({ id: it.id, ok: false, src: pg.url, error: "Pas de photo sur la fiche" }); continue; }
        const r = await get(img, 15000);
        if (!r.ok) { res.push({ id: it.id, ok: false, src: pg.url, error: "Photo inaccessible" }); continue; }
        const buf = new Uint8Array(await r.arrayBuffer());
        if (buf.length > 4_000_000) { res.push({ id: it.id, ok: false, src: pg.url, error: "Photo trop lourde" }); continue; }
        const type = r.headers.get("content-type") || "image/jpeg";
        const ext = /png/.test(type) ? "png" : /webp/.test(type) ? "webp" : /svg/.test(type) ? "svg" : "jpg";
        const path = `p/${it.id}.${ext}`;
        const up = await admin.storage.from("ao-photos").upload(path, buf, { contentType: type, upsert: true, cacheControl: "604800" });
        if (up.error) { res.push({ id: it.id, ok: false, src: pg.url, error: up.error.message }); continue; }
        res.push({ id: it.id, ok: true, src: pg.url, path, img: `${url}/storage/v1/object/public/ao-photos/${path}?v=${Date.now()}` });
      } catch (e) { res.push({ id: it.id, ok: false, error: (e as Error).message || "Erreur" }); }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  return out({ ok: true, results: res });
});
