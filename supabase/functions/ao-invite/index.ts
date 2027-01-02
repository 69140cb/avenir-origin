// Avenir Origin · invitation d'un client sur la boutique avec un code provisoire.
// Seul un compte « Gérant » actif peut l'appeler. Le code n'est jamais stocké en clair :
// il est renvoyé une seule fois à l'appelant, et le client doit le changer à sa première connexion.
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
const out = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

// Code provisoire fort : 12 caractères, au moins une majuscule, une minuscule, un chiffre et un caractère spécial.
// Caractères qui se confondent exclus (0/O, 1/l/I) pour une saisie sans erreur depuis un SMS.
const U = "ABCDEFGHJKLMNPQRSTUVWXYZ", L = "abcdefghijkmnopqrstuvwxyz", D = "23456789", P = "!#$%&*+=?@";
function rnd(n: number) { const r = new Uint32Array(1); crypto.getRandomValues(r); return r[0] % n; }
function code() {
  const all = U + L + D + P;
  const c = [U[rnd(U.length)], L[rnd(L.length)], D[rnd(D.length)], P[rnd(P.length)]];
  while (c.length < 12) c.push(all[rnd(all.length)]);
  for (let i = c.length - 1; i > 0; i--) { const k = rnd(i + 1); [c[i], c[k]] = [c[k], c[i]]; }
  return c.join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return out({ error: "Méthode non autorisée" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  // Clé serveur : nouvelles clés secrètes (sb_secret_…) en priorité, ancienne clé service_role sinon.
  const keys: string[] = [];
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); if (k.default) keys.push(k.default); keys.push(...(Object.values(k) as string[])); } catch { /* rien */ }
  const sr = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); if (sr) keys.push(sr);
  let admin = null as null | ReturnType<typeof createClient>;
  for (const k of [...new Set(keys)]) {
    const c = createClient(url, k, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: dd, error } = await c.from("ao_members").select("id").limit(1);
    if (!error && dd && dd.length) { admin = c; break; }
  }
  if (!admin) return out({ error: "Clé serveur Supabase indisponible : configuration à vérifier", env: Object.keys(Deno.env.toObject()).filter((n) => n.startsWith("SUPABASE")), tried: keys.length }, 500);

  // 1. L'appelant doit être le gérant connecté
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: me, error: eMe } = await admin.auth.getUser(token);
  if (eMe || !me?.user) return out({ error: "Connexion requise" }, 401);
  if (!mfaOk(token, me.user)) return out({ error: "Code à 6 chiffres requis : reconnectez-vous" }, 401);
  const { data: mg } = await admin.from("ao_members").select("id").eq("user_id", me.user.id).in("role", ["Gérant", "Directeur général"]).eq("active", true).maybeSingle();
  if (!mg) return out({ error: "Réservé au dirigeant (Président ou Directeur général) connecté" }, 403);

  // 2. Données de l'invitation
  let b: Record<string, string> = {};
  try { b = await req.json(); } catch { return out({ error: "Requête illisible" }, 400); }
  const email = String(b.email || "").trim().toLowerCase();
  const name = String(b.name || "").trim().slice(0, 120);
  const role = b.role === "Client pro" ? "Client pro" : "Client";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return out({ error: "E-mail invalide" }, 400);

  // 3. Création ou remise à zéro du compte avec un code provisoire
  const pw = code();
  let uid = "";
  const { data: cr, error: eCr } = await admin.auth.admin.createUser({
    email, password: pw, email_confirm: true, user_metadata: { name, must_change: true, invited_at: new Date().toISOString() },
  });
  if (cr?.user) uid = cr.user.id;
  else {
    // compte déjà existant : on le retrouve
    let found = null as null | { id: string; user_metadata: Record<string, unknown>; last_sign_in_at?: string | null };
    for (let page = 1; page <= 20 && !found; page++) {
      const { data: l } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (!l?.users?.length) break;
      found = (l.users.find((u) => (u.email || "").toLowerCase() === email) as typeof found) || null;
      if (l.users.length < 200) break;
    }
    if (!found) return out({ error: eCr?.message || "Création impossible" }, 400);
    const { data: mem } = await admin.from("ao_members").select("role").eq("user_id", found.id).maybeSingle();
    if (mem && !["Client", "Client pro"].includes(mem.role)) return out({ error: "Ce compte appartient à l'équipe : utilisez « Mot de passe oublié »" }, 409);
    if (found.last_sign_in_at && !found.user_metadata?.must_change && !b.force)
      return out({ error: "Ce client a déjà choisi son mot de passe. Il peut utiliser « Mot de passe oublié ». Pour lui renvoyer quand même un code, confirmez.", active: true }, 409);
    const { error: eUp } = await admin.auth.admin.updateUserById(found.id, {
      password: pw, email_confirm: true, user_metadata: { ...found.user_metadata, name: name || found.user_metadata?.name, must_change: true, invited_at: new Date().toISOString() },
    });
    if (eUp) return out({ error: eUp.message }, 400);
    uid = found.id;
  }

  // 4. Fiche de compte (rôle boutique, jamais un rôle d'équipe)
  // Coordonnées reprises de la fiche entreprise / contact (ne remplacent jamais une valeur déjà saisie)
  const prof: Record<string, string> = {};
  for (const k of ["company", "phone", "address", "cp", "city"]) { const v = String(b[k] || "").trim().slice(0, 200); if (v) prof[k] = v; }
  const { data: m } = await admin.from("ao_members").select("id,role,company,phone,address,cp,city").ilike("email", email.replace(/[%_\\]/g, (x) => "\\" + x)).maybeSingle();
  if (m) {
    const patch: Record<string, unknown> = { user_id: uid, active: true };
    if (["Client", "Client pro"].includes(m.role)) patch.role = role;
    if (name) patch.name = name;
    for (const [k, v] of Object.entries(prof)) if (!(m as Record<string, string>)[k]) patch[k] = v;
    await admin.from("ao_members").update(patch).eq("id", m.id);
  } else {
    await admin.from("ao_members").insert({ email, name: name || email, role, active: true, user_id: uid, ...prof });
  }
  return out({ ok: true, code: pw, email, role, invited_at: new Date().toISOString() });
});
