// Avenir Origin · récupération des documents déposés dans un dossier Google Drive (compte technique Google = « service account »).
// Secrets : GOOGLE_SA_JSON (clé JSON du compte technique), DRIVE_FOLDER_ID (dossier « Avenir Origin – À traiter », partagé avec le compte technique en Éditeur).
// Réservé à l'équipe connectée. Le compte technique ne voit que les dossiers partagés avec lui.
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
const SUBS: Record<string, string> = {
  "Factures fournisseurs": "achat",
  "Tickets": "ticket",
  "Relevés bancaires": "releve",
  "Documents clients": "client",
};
const OK_MIME = /^(application\/pdf|image\/(jpeg|png|heic|heif|webp))$/;

const b64url = (b: Uint8Array | string) => {
  const s = typeof b === "string" ? btoa(unescape(encodeURIComponent(b))) : btoa(String.fromCharCode(...b));
  return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
async function googleToken(sa: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/drive", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3500 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claim)));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: head + "." + claim + "." + b64url(sig) }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error("Connexion Google refusée : " + (j.error_description || j.error || r.status));
  return j.access_token as string;
}
async function gd(tok: string, path: string, init: RequestInit = {}) {
  const r = await fetch("https://www.googleapis.com/drive/v3/" + path, { ...init, headers: { authorization: "Bearer " + tok, ...(init.headers || {}) } });
  if (!r.ok) { const t = await r.text(); throw new Error("Google Drive " + r.status + " : " + t.slice(0, 200)); }
  return r;
}
async function children(tok: string, parent: string, folders: boolean) {
  const q = `'${parent}' in parents and trashed=false and mimeType${folders ? "=" : "!="}'application/vnd.google-apps.folder'`;
  const r = await gd(tok, "files?pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name,mimeType,size,modifiedTime,parents)&q=" + encodeURIComponent(q));
  return ((await r.json()).files || []) as { id: string; name: string; mimeType: string; size?: string; modifiedTime: string; parents: string[] }[];
}
async function ensureFolder(tok: string, parent: string, name: string) {
  const f = (await children(tok, parent, true)).find((x) => x.name === name);
  if (f) return f.id;
  const r = await gd(tok, "files?supportsAllDrives=true&fields=id", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: [parent] }) });
  return (await r.json()).id as string;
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

  let b: { a?: string; id?: string; kind?: string; month?: string } = {};
  try { b = await req.json(); } catch { return out({ error: "Requête illisible" }, 400); }
  const raw = Deno.env.get("GOOGLE_SA_JSON") || "", root = (Deno.env.get("DRIVE_FOLDER_ID") || "").trim();
  if (!raw || !root) return out({ ok: false, error: "Google Drive pas encore relié (secrets GOOGLE_SA_JSON et DRIVE_FOLDER_ID)" });
  let sa: { client_email: string; private_key: string };
  try { sa = JSON.parse(raw); } catch { return out({ ok: false, error: "Clé du compte technique Google illisible : recollez le fichier JSON entier" }); }
  try {
    const tok = await googleToken(sa);
    if (b.a === "ping") {
      const r = await gd(tok, "files/" + root + "?supportsAllDrives=true&fields=id,name");
      return out({ ok: true, folder: (await r.json()).name, account: sa.client_email });
    }
    if (b.a === "list") {
      const subs = await children(tok, root, true), files: unknown[] = [];
      for (const name of Object.keys(SUBS)) {
        const id = subs.find((s) => s.name === name)?.id || await ensureFolder(tok, root, name);
        for (const f of await children(tok, id, false)) if (OK_MIME.test(f.mimeType) && Number(f.size || 0) < 15_000_000) files.push({ id: f.id, name: f.name, mime: f.mimeType, size: Number(f.size || 0), at: f.modifiedTime, kind: SUBS[name], folder: name });
      }
      await ensureFolder(tok, root, "Traité");
      return out({ ok: true, files });
    }
    if (b.a === "get" && b.id) {
      const r = await gd(tok, "files/" + b.id + "?alt=media&supportsAllDrives=true");
      const buf = new Uint8Array(await r.arrayBuffer());
      let s = ""; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192));
      return out({ ok: true, data: btoa(s) });
    }
    if (b.a === "done" && b.id) {
      const done = await ensureFolder(tok, root, "Traité");
      const month = await ensureFolder(tok, done, String(b.month || new Date().toISOString().slice(0, 7)));
      const meta = await (await gd(tok, "files/" + b.id + "?supportsAllDrives=true&fields=parents")).json();
      await gd(tok, "files/" + b.id + "?supportsAllDrives=true&addParents=" + month + "&removeParents=" + (meta.parents || []).join(","), { method: "PATCH", headers: { "content-type": "application/json" }, body: "{}" });
      return out({ ok: true });
    }
    return out({ error: "Action inconnue" }, 400);
  } catch (e) {
    return out({ ok: false, error: String((e as Error)?.message || e).slice(0, 300) }, 502);
  }
});
