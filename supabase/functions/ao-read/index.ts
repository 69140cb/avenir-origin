// Avenir Origin · lecture de tickets / factures / textes par l'API Claude (clé dans le secret ANTHROPIC_API_KEY).
// Réservé à l'équipe connectée (jamais aux clients ni aux visiteurs). La clé ne quitte jamais le serveur.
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
const MODELS: Record<string, string> = { haiku: "claude-haiku-5-5", sonnet: "claude-sonnet-5-5" };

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

  // Équipe connectée seulement
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: me } = await admin.auth.getUser(token);
  if (!me?.user) return out({ error: "Connexion requise" }, 401);
  if (!mfaOk(token, me.user)) return out({ error: "Code à 6 chiffres requis : reconnectez-vous" }, 401);
  const { data: mb } = await admin.from("ao_members").select("role").eq("user_id", me.user.id).eq("active", true).maybeSingle();
  if (!mb || ["Client", "Client pro"].includes(mb.role)) return out({ error: "Réservé à l'équipe" }, 403);

  const raw = Deno.env.get("ANTHROPIC_API_KEY") || "";
  // espaces, retours à la ligne et caractères invisibles attrapés au copier-coller : retirés
  const api = raw.replace(/[\s\u200B-\u200D\u2060\uFEFF\u00A0]/g, "");
  const keyOk = /^sk-ant-[\x21-\x7E]{20,}$/.test(api);
  let b: { ping?: boolean; prompt?: string; model?: string; images?: { data: string; mime: string }[]; max?: number } = {};
  try { b = await req.json(); } catch { return out({ error: "Requête illisible" }, 400); }
  if (b.ping) return out({ ok: keyOk, error: api && !keyOk ? "Clé API Claude mal enregistrée (caractère invalide) : recollez-la dans le secret ANTHROPIC_API_KEY" : undefined });
  if (!api) return out({ error: "Lecture automatique non configurée : ajoutez la clé API Claude (secret ANTHROPIC_API_KEY)" }, 503);
  if (!keyOk) return out({ error: "Clé API Claude mal enregistrée (caractère invalide) : recollez-la dans Supabase, secret ANTHROPIC_API_KEY" }, 503);

  const prompt = String(b.prompt || "").slice(0, 20000);
  if (!prompt) return out({ error: "Consigne vide" }, 400);
  const imgs = (b.images || []).slice(0, 4);
  let size = 0;
  const content: unknown[] = [];
  for (const im of imgs) {
    const data = String(im.data || ""); size += data.length;
    if (size > 14_000_000) return out({ error: "Fichier trop lourd" }, 413);
    if (im.mime === "application/pdf") content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data } });
    else content.push({ type: "image", source: { type: "base64", media_type: /^image\/(jpeg|png|gif|webp)$/.test(im.mime) ? im.mime : "image/jpeg", data } });
  }
  content.push({ type: "text", text: prompt });
  const model = MODELS[b.model || "haiku"] || MODELS.haiku;
  let r: Response;
  try { r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": api, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: Math.min(4000, Math.max(200, Number(b.max) || 2000)), messages: [{ role: "user", content }] }),
  }); } catch (e) { return out({ error: "Service de lecture injoignable : " + String((e as Error)?.message || e).slice(0, 120) }, 502); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = j?.error?.message || ("Erreur " + r.status);
    return out({ error: r.status === 401 ? "Clé API Claude refusée : vérifiez-la" : r.status === 429 ? "Trop de demandes, réessayez dans une minute" : /credit|billing/i.test(msg) ? "Crédit API épuisé ou plafond atteint (Console Claude → Billing)" : msg, code: r.status === 429 ? "rate_limited" : "api" }, r.status === 429 ? 429 : 502);
  }
  const text = (j.content || []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
  return out({ text, model, usage: j.usage || null });
});
