// Avenir Origin · paiement par carte avec Stripe Checkout (clé dans le secret STRIPE_SECRET_KEY, jamais dans la page).
// Les prix, la remise pro et les frais de livraison sont recalculés ici à partir du catalogue publié : la page n'envoie que produits et quantités.
// Après paiement, le client revient sur la boutique ; « confirm » vérifie auprès de Stripe que la session est payée puis dépose la commande (une seule fois).
// « sync » (équipe) rattrape les paiements dont le client n'est pas revenu sur la boutique.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const SK = () => Deno.env.get("STRIPE_SECRET_KEY") || "";
const BACK_OK = /^https:\/\/((www\.)?avenir-origin\.com|69140cb\.github\.io)\//;
type Line = { pid: number; qty: number };

async function stripe(path: string, params?: URLSearchParams, method = "POST") {
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    method,
    headers: { Authorization: "Bearer " + SK(), "Content-Type": "application/x-www-form-urlencoded" },
    body: method === "POST" ? params : undefined,
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j?.error?.message || "Stripe indisponible");
  return j;
}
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
// Le catalogue publié peut être enregistré tel quel ou chiffré par l'appli (dates en {__d}) : on ne lit que id, name, price, web, aud et _vit
function rows(d: unknown): Record<string, unknown>[] { return Array.isArray(d) ? d as Record<string, unknown>[] : []; }

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return out({ error: "Méthode non autorisée" }, 405);
  let b: { action?: string; lines?: Line[]; back?: string; sid?: string; code?: string; __min?: number } = {};
  try { b = await req.json(); } catch { return out({ error: "Requête illisible" }, 400); }
  if (b.action === "ping") return out({ ok: !!SK(), mode: SK().startsWith("sk_live") ? "réel" : SK() ? "test" : "" });
  if (!SK()) return out({ error: "Paiement par carte pas encore branché" }, 503);
  const admin = await getAdmin();
  if (!admin) return out({ error: "Clé serveur Supabase indisponible" }, 500);
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: me } = await admin.auth.getUser(token);
  if (!me?.user) return out({ error: "Connectez-vous pour payer" }, 401);
  const { data: mb } = await admin.from("ao_members").select("role,name,company,city,email,active").eq("user_id", me.user.id).maybeSingle();
  if (!mb || mb.active === false) return out({ error: "Compte inactif" }, 403);
  const team = !["Client", "Client pro"].includes(mb.role);
  const email = String(me.user.email || mb.email || "").toLowerCase();

  async function deposit(s: Record<string, any>) {
    const sid = s.id as string;
    const { data: ex } = await admin!.from("ao_inbox").select("id").eq("payload->>sid", sid).limit(1);
    if (ex && ex.length) return false;
    let lines: Line[] = [];
    try { lines = JSON.parse(s.metadata?.lines || "[]").map((x: number[]) => ({ pid: +x[0], qty: +x[1] })); } catch { /* rien */ }
    const payload = { email: String(s.metadata?.email || s.customer_email || "").toLowerCase(), name: s.metadata?.name || "", city: s.metadata?.city || "", type: s.metadata?.type || "Particulier",
      lines, paid: true, sid, amount: (s.amount_total || 0) / 100, pay: "Carte (Stripe)", code: s.metadata?.code || undefined, pct: s.metadata?.pct ? +s.metadata.pct : undefined, promo: s.metadata?.promo || undefined };
    const { error } = await admin!.from("ao_inbox").insert({ payload });
    if (error) throw new Error(error.message);
    if (payload.code) await admin!.from("ao_tun_codes").update({ used_at: new Date().toISOString(), used_ref: sid }).eq("code", payload.code).is("used_at", null);
    return true;
  }

  try {
    if (b.action === "checkout") {
      if (!b.back || !BACK_OK.test(b.back)) return out({ error: "Adresse de retour refusée" }, 400);
      const { data: pc } = await admin.from("ao_docs").select("data").eq("key", "public_catalog").maybeSingle();
      const all = rows(pc?.data);
      const vit = (all.find((p) => p._vit)?._vit || {}) as Record<string, any>;
      const venteLe = String(vit.venteLe || "2027-04-01");
      if (!team && new Date().toISOString().slice(0, 10) < venteLe) return out({ error: "Commandes en ligne à partir du " + venteLe.split("-").reverse().join("/") }, 403);
      const cat = new Map<number, Record<string, any>>();
      all.filter((p) => !p._vit).forEach((p) => cat.set(+(p.id as number), p));
      const pro = mb.role === "Client pro";
      if (pro || team) { const { data: pp } = await admin.from("ao_docs").select("data").eq("key", "pro_catalog").maybeSingle(); rows(pp?.data).forEach((p) => { if (!cat.has(+(p.id as number))) cat.set(+(p.id as number), p); }); }
      let remise = 0;
      if (pro) { const { data: so } = await admin.from("ao_docs").select("data").eq("key", "soc").maybeSingle(); remise = Math.max(0, Math.min(50, +((so?.data as any)?.remisePro || 0))); }
      const k = 1 - remise / 100;
      // Code de réduction personnel (tunnels de vente) : vérifié ici, jamais cru sur parole
      let cp = 0, code = "";
      // Code promo de la boutique (gestion → E-mailing → Codes promo) : vérifié ici aussi
      let promo: Record<string, any> | null = null;
      if (b.code) {
        code = String(b.code).trim().toUpperCase().slice(0, 20);
        const { data: cr } = await admin.from("ao_tun_codes").select("pct,min_ht,expires_at,used_at,email").eq("code", code).maybeSingle();
        if (cr) {
          if (cr.used_at || new Date(cr.expires_at) < new Date() || String(cr.email).toLowerCase() !== email) return out({ error: "Code de réduction invalide, expiré ou déjà utilisé" }, 400);
          cp = Math.max(0, Math.min(50, +cr.pct || 0)); b.__min = +cr.min_ht || 0;
        } else {
          const { data: pd } = await admin.from("ao_docs").select("data").eq("key", "mpromo").maybeSingle();
          const P = rows(pd?.data).find((x) => String(x.code || "").trim().toUpperCase() === code && x.on !== false) as Record<string, any> | undefined;
          const today = new Date(Date.now() + 3600e3).toISOString().slice(0, 10);
          if (!P || (P.debut && today < String(P.debut)) || (P.fin && today > String(P.fin))) return out({ error: "Code de réduction invalide ou expiré" }, 400);
          if (P.cible === "pro" && !pro) return out({ error: "Ce code est réservé aux comptes professionnels" }, 400);
          if (P.cible === "part" && pro) return out({ error: "Ce code est réservé aux particuliers" }, 400);
          if (+P.max > 0 || +P.perClient > 0) {
            const { data: us } = await admin.from("ao_inbox").select("payload").eq("payload->>code", code).limit(5000);
            if (+P.max > 0 && (us || []).length >= +P.max) return out({ error: "Ce code a atteint son nombre maximum d'utilisations" }, 400);
            if (+P.perClient > 0 && (us || []).filter((u: any) => String(u.payload?.email || "").toLowerCase() === email).length >= +P.perClient) return out({ error: "Vous avez déjà utilisé ce code" }, 400);
          }
          promo = P; if (P.type === "pct") cp = Math.max(0, Math.min(90, +P.val || 0));
        }
      }
      const L = (b.lines || []).slice(0, 50).map((l) => ({ pid: Math.floor(+l.pid), qty: Math.floor(+l.qty) })).filter((l) => cat.has(l.pid) && l.qty >= 1 && l.qty <= 999);
      if (!L.length) return out({ error: "Panier vide ou produits indisponibles" }, 400);
      const p = new URLSearchParams();
      p.set("mode", "payment"); p.set("locale", "fr"); p.set("customer_email", email); p.set("client_reference_id", me.user.id);
      p.set("success_url", b.back.split(/[?#]/)[0] + "?pay=ok&sid={CHECKOUT_SESSION_ID}");
      p.set("cancel_url", b.back.split(/[?#]/)[0] + "?pay=annule");
      const htBase = Math.round(L.reduce((s, l) => s + Math.round(+cat.get(l.pid)!.price * k * 100) / 100 * l.qty, 0) * 100) / 100;
      if (promo) {
        if (+promo.min > 0 && htBase < +promo.min) return out({ error: "Ce code demande une commande d'au moins " + promo.min + " € HT" }, 400);
        if (promo.type === "eur" && htBase > 0) cp = Math.max(0, Math.min(90, (+promo.val || 0) / htBase * 100));
      }
      let ht = 0, i = 0;
      for (const l of L) {
        const q = cat.get(l.pid)!; const pu = Math.round(+q.price * k * (1 - cp / 100) * 100) / 100; ht += pu * l.qty;
        p.set(`line_items[${i}][quantity]`, String(l.qty));
        p.set(`line_items[${i}][price_data][currency]`, "eur");
        p.set(`line_items[${i}][price_data][unit_amount]`, String(Math.round(pu * 1.2 * 100)));
        p.set(`line_items[${i}][price_data][product_data][name]`, String(q.name || "Article").slice(0, 200));
        i++;
      }
      if (cp && b.__min && ht < b.__min) return out({ error: "Ce code demande une commande d'au moins " + b.__min + " € HT" }, 400);
      // Éco-participation DEEE : somme des produits, ligne à part (jamais remisée ni incluse dans le prix)
      const eco = Math.round(L.reduce((s, l) => s + (+(cat.get(l.pid)!.eco as number) || 0) * l.qty, 0) * 100) / 100;
      if (eco > 0) {
        p.set(`line_items[${i}][quantity]`, "1");
        p.set(`line_items[${i}][price_data][currency]`, "eur");
        p.set(`line_items[${i}][price_data][unit_amount]`, String(Math.round(eco * 1.2 * 100)));
        p.set(`line_items[${i}][price_data][product_data][name]`, "Éco-participation DEEE (recyclage)");
        i++;
      }
      const port = vit.port || {}; const pht = ht <= 0 || ht >= +(port.franco ?? 300) || promo?.type === "port" ? 0 : Math.max(0, +(port.ht ?? 12));
      if (pht > 0) {
        p.set(`line_items[${i}][quantity]`, "1");
        p.set(`line_items[${i}][price_data][currency]`, "eur");
        p.set(`line_items[${i}][price_data][unit_amount]`, String(Math.round(pht * 1.2 * 100)));
        p.set(`line_items[${i}][price_data][product_data][name]`, "Frais de livraison");
      }
      p.set("metadata[lines]", JSON.stringify(L.map((l) => [l.pid, l.qty])).slice(0, 500));
      p.set("metadata[email]", email);
      p.set("metadata[name]", String(mb.company || mb.name || "").slice(0, 120));
      p.set("metadata[city]", String(mb.city || "").slice(0, 80));
      p.set("metadata[type]", pro ? "Pro" : "Particulier");
      if (cp || promo) { p.set("metadata[code]", code); p.set("metadata[pct]", String(Math.round(cp * 1000) / 1000)); }
      if (promo) p.set("metadata[promo]", String(promo.type || "pct") + ":" + String(+promo.val || 0));
      const s = await stripe("checkout/sessions", p);
      return out({ ok: true, url: s.url });
    }
    if (b.action === "confirm") {
      if (!b.sid || !/^cs_[A-Za-z0-9_]+$/.test(b.sid)) return out({ error: "Paiement inconnu" }, 400);
      const s = await stripe("checkout/sessions/" + b.sid, undefined, "GET");
      if (s.client_reference_id !== me.user.id && !team) return out({ error: "Ce paiement ne vous appartient pas" }, 403);
      if (s.payment_status !== "paid") return out({ ok: false, status: s.payment_status });
      const added = await deposit(s);
      return out({ ok: true, added, amount: (s.amount_total || 0) / 100 });
    }
    if (b.action === "sync") {
      if (!team) return out({ error: "Réservé à l'équipe" }, 403);
      const r = await stripe("checkout/sessions?limit=50&status=complete", undefined, "GET");
      let n = 0;
      for (const s of r.data || []) if (s.payment_status === "paid" && s.metadata?.lines && await deposit(s)) n++;
      return out({ ok: true, added: n });
    }
    return out({ error: "Action inconnue" }, 400);
  } catch (e) { return out({ error: (e as Error).message || "Erreur" }, 500); }
});
