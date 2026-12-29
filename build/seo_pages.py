#!/usr/bin/env python3
"""Pages indexables de la boutique Avenir Origin.

Lit le catalogue public (ao_docs « public_catalog », lisible de tous) et écrit dans le dossier donné :
  /<categorie>/<id>-<url>.html   une page par produit en vente
  /<categorie>/index.html        une page par catégorie
  /catalogue/index.html          la liste des catégories
  /sitemap.xml, /robots.txt
Usage : python3 build/seo_pages.py <dossier> [catalogue.json]
Sans fichier, le catalogue est téléchargé depuis Supabase avec la clé publique.
"""
import json, os, re, sys, html, unicodedata, urllib.request, datetime

DOMAIN = 'https://www.avenir-origin.com'
SHOP = 'Avenir Origin'
SB_URL = 'https://zbubfzdisxzfiqvowrss.supabase.co'
SB_KEY = 'sb_publishable_QohWzFNg329pLlsg7W3txg_jRgd6wQW'
TVA = 0.2
LOGO = '/img/logo-avenir-origin.png'

# Textes d'introduction des catégories (remplacés par ceux saisis dans Gestion › SEO › Catégories s'ils existent)
CATS = {
 'Bandeaux LED': ('Rubans et bandeaux LED', "Rubans LED 12 V et 24 V, profilés aluminium, connecteurs et accessoires pour créer un éclairage d'ambiance, une corniche lumineuse ou un éclairage sous meuble. Plusieurs températures de couleur, versions étanches IP65 et multicolores RGB."),
 'Plafonnier intérieur encastré': ('Spots et downlights LED encastrables', "Spots encastrables LED, downlights et collerettes pour faux plafond : éclairage de séjour, cuisine, couloir, salle de bain ou local professionnel. Versions orientables, dimmables, basse luminance et à température de couleur réglable (CCT)."),
 'Plafonnier intérieur saillie': ('Plafonniers et spots LED en saillie', "Plafonniers et spots LED en saillie, à poser directement au plafond sans découpe : la solution quand l'encastrement est impossible. Modèles ronds, carrés ou cylindriques, en blanc ou en noir."),
 'Dalles LED': ('Dalles et panneaux LED', "Dalles LED 600 x 600, 300 x 1200 et panneaux décoratifs pour plafonds suspendus de bureaux, commerces et locaux professionnels. Versions rétroéclairées, à faible éblouissement (UGR) et cadres pour plafond placo."),
 'Hublots LED': ('Hublots LED étanches', "Hublots LED étanches IP65 pour entrée, cave, garage, local technique ou façade. Modèles ronds et carrés, avec ou sans détecteur de mouvement, en blanc, noir ou gris anthracite."),
 'Réglettes & linéaires LED': ('Réglettes, étanches et linéaires LED', "Réglettes LED, boîtiers étanches IP65, luminaires tubulaires et lignes continues pour ateliers, garages, parkings, écoles et bureaux. Versions avec détecteur et gradation DALI selon les modèles."),
 'Luminaires sur rail': ('Spots sur rail et rails 3 allumages', "Spots LED sur rail, rails triphasés, connecteurs et accessoires pour l'éclairage des vitrines, boutiques, galeries et intérieurs. Plusieurs puissances, angles et finitions."),
 'Applique intérieur saillie': ('Appliques LED intérieures', "Appliques murales LED pour l'intérieur : réglettes de salle de bain, appliques décoratives et spots muraux, pour un éclairage fonctionnel ou d'ambiance."),
 'Suspensions industrielles': ('Suspensions industrielles LED (highbay)', "Cloches et suspensions industrielles LED pour entrepôts, ateliers et grands volumes, avec accessoires de détection et de gradation."),
 'Suspensions résidentiel': ('Suspensions LED décoratives', "Suspensions LED décoratives pour un séjour, une salle à manger ou un espace d'accueil."),
 'Appliques & plafonniers extérieur': ('Appliques et plafonniers LED extérieurs', "Appliques murales et plafonniers LED pour l'extérieur : entrée, terrasse, balcon ou façade. Modèles étanches, avec ou sans détecteur de mouvement."),
 'Projecteur': ('Projecteurs LED extérieurs', "Projecteurs LED pour éclairer une façade, une cour, une allée ou un parking, avec ou sans détecteur, de quelques watts à plusieurs centaines de watts."),
 'Projecteurs piquet': ('Projecteurs LED sur piquet', "Projecteurs LED à planter pour mettre en valeur un massif, un arbre ou une allée de jardin."),
 'Encastrés de sol extérieur': ('Spots LED encastrables de sol et de mur', "Spots LED encastrables dans le sol ou le mur pour baliser une allée, une terrasse ou souligner une façade. Modèles étanches IP67."),
 'Bornes': ('Bornes et potelets LED extérieurs', "Bornes et potelets LED pour baliser une allée, une entrée ou un jardin."),
 'Solaire': ('Éclairage solaire LED', "Appliques et luminaires LED solaires, sans raccordement électrique, souvent avec détecteur de présence : idéals pour un abri, un portail ou un jardin."),
 'Tête de lampadaires': ('Lampadaires et têtes de lampadaires LED', "Têtes de lampadaires LED, mâts et pieds de scellement pour l'éclairage d'une voie, d'un parking ou d'un espace extérieur."),
 'Guirlande': ('Guirlandes guinguette', "Guirlandes guinguette pour terrasse, jardin ou événement."),
 'Alimentations 12 et 24 volt': ('Alimentations, drivers et contrôleurs LED', "Alimentations 12 V et 24 V, drivers et contrôleurs (RGB, CCT, radiofréquence) pour rubans et luminaires LED."),
 'Détecteurs de mouvements': ('Détecteurs de mouvement et de présence', "Détecteurs infrarouges et hyperfréquence, interrupteurs automatiques et accessoires de détection pour l'éclairage."),
 'Douilles & borniers': ('Douilles, supports, connecteurs et accessoires', "Douilles, collerettes, supports de spot, adaptateurs de culot, connecteurs rapides et boîtes de dérivation étanches."),
 'Détecteurs de fumée': ('Détecteurs de fumée', "Détecteurs de fumée et de monoxyde de carbone."),
 'Ampoules LED': ('Ampoules LED spéciales', "Ampoules LED aux culots spécifiques et accessoires de remplacement."),
 'T8': ('Tubes LED T8', "Tubes LED T8 de 600, 1200 et 1500 mm, supports et starters, pour remplacer les tubes fluorescents."),
 'T5': ('Réglettes et tubes LED T5', "Réglettes et tubes LED T5."),
}
for c in ['GU10','GU5.3','E27','E14','B22','E40','G9','R7S','S19','AR111']:
    CATS.setdefault(c, (f'Ampoules LED {c}', f"Ampoules LED à culot {c} : plusieurs puissances, angles et températures de couleur, versions dimmables selon les modèles, pour remplacer vos ampoules halogènes ou à incandescence."))

def slugify(s):
    s = unicodedata.normalize('NFD', str(s or '')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

E = lambda s: html.escape(str(s or ''), quote=True)
def eur(x):
    s = f"{x:,.2f}".replace(',', ' ').replace('.', ',')
    return s + ' €'

def load(src):
    if src:
        return json.load(open(src))
    req = urllib.request.Request(f"{SB_URL}/rest/v1/ao_docs?key=eq.public_catalog&select=data",
                                 headers={'apikey': SB_KEY, 'Authorization': f'Bearer {SB_KEY}'})
    with urllib.request.urlopen(req, timeout=60) as r:
        rows = json.load(r)
    return rows[0]['data'] if rows else []

def rem_of(p):
    """Remise boutique valable aujourd'hui : (%, ancien prix HT, nouveau prix HT) ou None"""
    from datetime import datetime
    from zoneinfo import ZoneInfo
    d = datetime.now(ZoneInfo('Europe/Paris')).strftime('%Y-%m-%d'); o = None
    for pct, a, z, b in p.get('rem') or []:
        if (a and d < a) or (z and d > z): continue
        n = int(float(b) * (1 - float(pct) / 100) * 100 + .5) / 100
        if n < float(p.get('price') or 0) and (o is None or n < o[2]): o = (pct, float(b), n)
    return o

def net(p):
    r = rem_of(p)
    return r[2] if r else float(p.get('price') or 0)

def old_txt(p):
    r = rem_of(p)
    return f'<s style="font-size:.7em;font-weight:400;color:#6B5D4F">{eur(r[1] * (1 + TVA))}</s> <span style="background:#C62828;color:#fff;border-radius:6px;padding:2px 7px;font-size:.6em">−{str(r[0]).replace(".", ",")} %</span> ' if r else ''

def prod_path(p):
    return f"{slugify(p['cat']) or 'produits'}/{p['id']}-{p.get('url') or slugify(p['name'])}.html"

CSS = """*{box-sizing:border-box}body{margin:0;font:16px/1.55 Inter,system-ui,sans-serif;color:#2B2118;background:#FAF6EF;-webkit-text-size-adjust:100%}
a{color:inherit}header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px clamp(16px,5vw,64px);border-bottom:1px solid #DCCFBA;background:#fff}
header img{height:44px;width:auto;display:block}header nav a{margin-left:14px;text-decoration:none;font-weight:600}
main{max-width:1120px;margin:0 auto;padding:18px clamp(16px,5vw,64px) 48px}
.ari{font-size:14px;color:#6B5D4F;margin:0 0 14px}.ari a{color:#6B5D4F}
h1{font-family:Fraunces,Georgia,serif;font-weight:500;font-size:clamp(26px,4vw,38px);line-height:1.15;margin:0 0 12px}
h2{font-family:Fraunces,Georgia,serif;font-weight:500;font-size:24px;margin:28px 0 10px}
.pg{display:grid;gap:28px;grid-template-columns:1fr}@media(min-width:820px){.pg{grid-template-columns:1fr 1fr}}
.ph{background:#fff;border:1px solid #DCCFBA;border-radius:14px;padding:16px;display:flex;align-items:center;justify-content:center;aspect-ratio:1}
.pg>div{min-width:0}.ph img{width:100%;height:100%;object-fit:contain}h1,.cd span{overflow-wrap:anywhere}
.th{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}.th img{width:64px;height:64px;object-fit:contain;background:#fff;border:1px solid #DCCFBA;border-radius:8px}
.px{font-size:30px;font-weight:700;margin:6px 0 2px}.px small{font-size:15px;font-weight:500;color:#6B5D4F}
.bt{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 22px;border-radius:999px;background:#2B2118;color:#fff;text-decoration:none;font-weight:600;margin:14px 0}
ul.ft{padding-left:20px;margin:8px 0}ul.ft li{margin:2px 0}.ref{color:#6B5D4F;font-size:14px}
.gr{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(160px,1fr))}
.cd{background:#fff;border:1px solid #DCCFBA;border-radius:12px;padding:10px;text-decoration:none;display:flex;flex-direction:column;gap:6px}
.cd img{width:100%;aspect-ratio:1;object-fit:contain}.cd b{font-weight:700}.cd span{font-size:14px;line-height:1.35}
.cl{columns:2 220px;padding-left:18px}.cl li{margin:4px 0}
footer{border-top:1px solid #DCCFBA;padding:22px clamp(16px,5vw,64px);font-size:14px;color:#6B5D4F;text-align:center}"""

def page(title, desc, canon, body, extra_head='', ld=None):
    lds = ''.join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>' for x in (ld or []))
    return f"""<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{E(title)}</title><meta name="description" content="{E(desc)}"><link rel="canonical" href="{E(canon)}">
<meta property="og:site_name" content="{SHOP}"><meta property="og:title" content="{E(title)}"><meta property="og:description" content="{E(desc)}"><meta property="og:url" content="{E(canon)}">{extra_head}
<link rel="icon" href="/favicon-32.png"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Fraunces:opsz,wght@9..144,500&display=swap">
<style>{CSS}</style>{lds}</head><body>
<header><a href="/" aria-label="{SHOP} – accueil de la boutique"><img src="{LOGO}" alt="{SHOP}" width="132" height="44"></a><nav><a href="/catalogue/">Catalogue</a><a href="/">Boutique</a></nav></header>
<main>{body}</main>
<footer>{SHOP} · éclairage LED · livraison à Lyon, dans la Métropole de Lyon et partout en France · pas de retrait sur place<br><a href="/catalogue/">Toutes les catégories</a> · <a href="/">Boutique en ligne</a></footer>
</body></html>"""

def desc_html(t):
    out, ul = [], []
    for ln in str(t or '').split('\n'):
        ln = ln.strip()
        if not ln: continue
        if ln.startswith('•') or ln.startswith('- '):
            ul.append(f"<li>{E(ln.lstrip('•- ').strip())}</li>")
        else:
            if ul: out.append('<ul class="ft">' + ''.join(ul) + '</ul>'); ul = []
            out.append(f"<p>{E(ln)}</p>")
    if ul: out.append('<ul class="ft">' + ''.join(ul) + '</ul>')
    return ''.join(out)

def build(out, data):
    now = datetime.date.today().isoformat()
    vit = next((x for x in data if x.get('id') == -1), {}) or {}
    seo = (vit.get('_vit') or {}).get('_seo') or {}
    cats_over = seo.get('cats') or {}
    P = [x for x in data if x.get('id', -1) != -1 and x.get('web') and x.get('name') and x.get('aud') != 'pro']
    bycat = {}
    for p in P:
        bycat.setdefault(p.get('cat') or 'Produits', []).append(p)
    urls = [(DOMAIN + '/', now, '1.0'), (DOMAIN + '/catalogue/', now, '0.8')]
    def wr(rel, txt):
        f = os.path.join(out, rel); os.makedirs(os.path.dirname(f), exist_ok=True)
        open(f, 'w', encoding='utf-8').write(txt)
    def cat_info(c):
        o = cats_over.get(c) or {}
        t, d = CATS.get(c, (c, ''))
        return (o.get('t') or t), (o.get('d') or d)
    groups = {}
    for p in P:
        if p.get('vg') and p.get('va'):
            groups.setdefault(p['vg'], []).append(p)
    groups = {k: v for k, v in groups.items() if len(v) > 1}
    def one_per_group(L):
        out, seen = [], set()
        for q in L:
            g = q.get('vg') if q.get('vg') in groups else None
            if g:
                if g in seen:
                    continue
                seen.add(g)
                M = [x for x in L if x.get('vg') == g]
                q = next((x for x in M if x.get('vm')), M[0])
            out.append(q)
        return out
    for c, L in bycat.items():
        cs = slugify(c) or 'produits'
        ct, cd = cat_info(c)
        L.sort(key=lambda p: (-(1 if p.get('star') else 0), p.get('sord') or 0, p['name']))
        for p in L:
            pr = net(p) * (1 + TVA)
            path = prod_path(p); canon = f"{DOMAIN}/{path}"
            title = p.get('mt') or f"{p['name']} | {SHOP}"
            md = p.get('md') or f"{p['name']} à {eur(pr)} TTC. Livraison à Lyon et partout en France."
            imgs = [x for x in [p.get('img')] + list(p.get('imgs') or []) if x]
            alt = p.get('alt') or p['name']
            ph = f'<div class="ph"><img src="{E(imgs[0])}" alt="{E(alt)}" width="600" height="600"></div>' if imgs else '<div class="ph">Photo à venir</div>'
            if len(imgs) > 1:
                ph += '<div class="th">' + ''.join(f'<img src="{E(u)}" alt="{E(alt)} – vue {i+2}" loading="lazy" width="64" height="64">' for i, u in enumerate(imgs[1:5])) + '</div>'
            bc = f'<p class="ari"><a href="/">Accueil</a> › <a href="/{cs}/">{E(ct)}</a> › {E(p["name"])}</p>'
            body = f"""{bc}<div class="pg"><div>{ph}</div><div><h1>{E(p['name'])}</h1>
<p class="ref">Réf. {E(p.get('ref'))}{(' · EAN ' + E(p.get('ean'))) if p.get('ean') else ''}</p>
<p class="px">{old_txt(p)}{eur(pr)} <small>TTC</small></p><p class="ref">soit {eur(net(p))} HT{eco_txt(p)}</p>
<a class="bt" href="/#produit-{E(p.get('url'))}">Voir dans la boutique</a>{variants_html(p, groups)}
{desc_html(p.get('desc'))}</div></div>
<h2>Dans la même catégorie</h2><div class="gr">{''.join(card(q) for q in one_per_group([q for q in L if q is not p and not (p.get('vg') in groups and q.get('vg') == p.get('vg'))])[:8])}</div>"""
            ld = [{'@context': 'https://schema.org', '@type': 'Product', 'name': p['name'], 'sku': p.get('ref') or str(p['id']),
                   'image': imgs[:3] or None, 'description': (p.get('md') or '')[:300], 'category': c,
                   'brand': {'@type': 'Brand', 'name': 'Miidex Lighting'} if str(p.get('ref', '')).startswith('MI-') else None,
                   'gtin13': p.get('ean') if re.fullmatch(r'\d{13}', str(p.get('ean') or '')) else None,
                   'offers': {'@type': 'Offer', 'url': canon, 'priceCurrency': 'EUR', 'price': f"{pr:.2f}",
                              'availability': 'https://schema.org/InStock' if (p.get('stock') or 0) > 0 else 'https://schema.org/BackOrder',
                              'itemCondition': 'https://schema.org/NewCondition', 'seller': {'@type': 'Organization', 'name': SHOP}},
                   'inProductGroupWithID': p.get('vg') if p.get('vg') in groups else None},
                  {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
                      {'@type': 'ListItem', 'position': 1, 'name': 'Accueil', 'item': DOMAIN + '/'},
                      {'@type': 'ListItem', 'position': 2, 'name': ct, 'item': f"{DOMAIN}/{cs}/"},
                      {'@type': 'ListItem', 'position': 3, 'name': p['name'], 'item': canon}]}]
            ld[0] = {k: v for k, v in ld[0].items() if v is not None}
            og = (f'<meta property="og:type" content="product"><meta property="og:image" content="{E(imgs[0])}">' if imgs else '')
            wr(path, page(title, md, canon, body, og, ld))
            urls.append((canon, now, '0.6'))
        canon = f"{DOMAIN}/{cs}/"
        body = f"""<p class="ari"><a href="/">Accueil</a> › <a href="/catalogue/">Catalogue</a> › {E(ct)}</p><h1>{E(ct)}</h1><p>{E(cd)}</p>
<p>{len(L)} produit{'s' if len(L) > 1 else ''} · prix publics TTC · livraison à Lyon, Villeurbanne et dans tout le Grand Lyon, et expédition partout en France.</p>
<div class="gr">{''.join(card(q) for q in one_per_group(L))}</div>"""
        wr(f"{cs}/index.html", page(f"{ct} | {SHOP} Lyon"[:65], (cd[:150] or ct), canon, body,
                                   ld=[{'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': ct, 'url': canon}]))
        urls.append((canon, now, '0.7'))
    lis = ''.join(f'<li><a href="/{slugify(c)}/">{E(cat_info(c)[0])}</a> ({len(L)})</li>' for c, L in sorted(bycat.items(), key=lambda x: cat_info(x[0])[0]))
    wr('catalogue/index.html', page(f"Catalogue éclairage LED | {SHOP} Lyon", "Tout le catalogue Avenir Origin : spots, hublots, dalles, rubans et ampoules LED, livrés à Lyon, dans le Grand Lyon et partout en France.",
       DOMAIN + '/catalogue/', f'<h1>Catalogue éclairage LED</h1><p>{len(P)} produits en ligne, livrés à Lyon, dans la Métropole de Lyon et partout en France.</p><ul class="cl">{lis}</ul>'))
    wr('google-shopping.xml', gshop(P))
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    sm += [f"<url><loc>{E(u)}</loc><lastmod>{d}</lastmod><priority>{pr}</priority></url>" for u, d, pr in urls]
    sm.append('</urlset>')
    wr('sitemap.xml', '\n'.join(sm))
    wr('robots.txt', f"User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /data/\n\nSitemap: {DOMAIN}/sitemap.xml\n")
    # .htaccess de chaque catégorie : redirections 301 créées quand l'adresse d'un produit change
    red = seo.get('redirs') or []
    byid = {p.get('url'): p for p in P}
    rules = {}
    for r in red:
        q = byid.get(r.get('to'))
        if q and r.get('from'):
            cs = slugify(q['cat']) or 'produits'
            rules.setdefault(cs, []).append(f"Redirect 301 /{cs}/{q['id']}-{r['from']}.html {DOMAIN}/{prod_path(q)}")
    for cs, R in rules.items():
        wr(f"{cs}/.htaccess", '\n'.join(R) + '\n')
    return len(P), len(bycat)

def variants_html(p, groups):
    G = groups.get(p.get('vg'))
    if not G:
        return ''
    li = ''.join((f'<li><b>{E(" · ".join((q.get("va") or {}).values()))}</b> · réf. {E(q.get("ref"))} (cette page)</li>' if q is p else
                  f'<li><a href="/{prod_path(q)}">{E(" · ".join((q.get("va") or {}).values()))}</a> · réf. {E(q.get("ref"))}</li>') for q in G)
    return f'<h2>Existe aussi en</h2><ul>{li}</ul>'

def gshop(P):
    """Fichier produits pour Google Merchant Center (fiches gratuites Shopping) : RSS 2.0 + espace de noms g:"""
    X = lambda s: html.escape(str(s or ''), quote=False)
    abs_ = lambda u: u if str(u).startswith('http') else DOMAIN + '/' + str(u).lstrip('/')
    today = datetime.date.today()
    it = []
    for p in P:
        imgs = [x for x in [p.get('img')] + list(p.get('imgs') or []) if x]
        pr = float(p.get('price') or 0)
        if not imgs or pr <= 0:
            continue
        r = rem_of(p)
        price = (r[1] if r else pr) * (1 + TVA)
        desc = re.sub(r'\s+', ' ', p.get('desc') or p.get('md') or p['name']).strip()
        e = float(p.get('eco') or 0)
        if e > 0:
            desc += f" Éco-participation DEEE en plus : {eur(e * (1 + TVA))} TTC."
        ean = str(p.get('ean') or '')
        gtin = ean if re.fullmatch(r'\d{8}|\d{12,14}', ean) else ''
        brand = p.get('brand') or ''
        avail = 'in_stock' if p.get('dispo') == 1 else 'backorder'
        f = [f"<g:id>{X(p.get('ref') or p['id'])}</g:id>", f"<title>{X(p['name'][:150])}</title>", f"<description>{X(desc[:4900])}</description>",
             f"<link>{X(DOMAIN + '/' + prod_path(p))}</link>", f"<g:image_link>{X(abs_(imgs[0]))}</g:image_link>"]
        f += [f"<g:additional_image_link>{X(abs_(u))}</g:additional_image_link>" for u in imgs[1:6]]
        f += [f"<g:availability>{avail}</g:availability>", f"<g:price>{price:.2f} EUR</g:price>", "<g:condition>new</g:condition>"]
        if avail == 'backorder':
            f.append(f"<g:availability_date>{(today + datetime.timedelta(days=7)).isoformat()}T12:00+01:00</g:availability_date>")
        if r:
            f.append(f"<g:sale_price>{r[2] * (1 + TVA):.2f} EUR</g:sale_price>")
        if gtin: f.append(f"<g:gtin>{gtin}</g:gtin>")
        if brand: f.append(f"<g:brand>{X(brand)}</g:brand>")
        if p.get('ref'): f.append(f"<g:mpn>{X(p['ref'])}</g:mpn>")
        if not gtin and not brand: f.append("<g:identifier_exists>no</g:identifier_exists>")
        path = [c for c in (p.get('cpath') or [p.get('cat')]) if c]
        if path: f.append(f"<g:product_type>{X(' > '.join(path))}</g:product_type>")
        if p.get('vg'): f.append(f"<g:item_group_id>{X(p['vg'])}</g:item_group_id>")
        it.append('<item>' + ''.join(f) + '</item>')
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>'
            f'<title>{SHOP}</title><link>{DOMAIN}/</link><description>Catalogue {SHOP} pour Google Shopping</description>\n' + '\n'.join(it) + '\n</channel></rss>\n')

def eco_txt(p):
    e = float(p.get('eco') or 0)
    return f"<br>+ {eur(e * (1 + TVA))} TTC d'éco-participation DEEE, en plus du prix" if e > 0 else ''

def card(q):
    pr = net(q) * (1 + TVA)
    im = f'<img src="{E(q["img"])}" alt="{E(q.get("alt") or q["name"])}" loading="lazy" width="160" height="160">' if q.get('img') else ''
    return f'<a class="cd" href="/{prod_path(q)}">{im}<span>{E(q["name"])}</span><b>{old_txt(q)}{eur(pr)} TTC</b></a>'

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'dist'
    n, c = build(out, load(sys.argv[2] if len(sys.argv) > 2 else None))
    print(f"{n} pages produits, {c} catégories → {out}")
