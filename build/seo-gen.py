# Génère les fiches SEO Miidex à partir du FAB-DIS 2026 (fab.json)
import json, re, unicodedata, collections, hashlib, sys

D = json.load(open('/home/claude/seo/fab.json'))

ABR = {
 'BLC':'blanc','BLANC':'blanc','BLANCHE':'blanche','NR':'noir','NOIR':'noir','NOIRE':'noire','GS':'gris','ANT':'anthracite','GS ANT':'gris anthracite',
 'RD':'rond','ROND':'rond','RONDE':'ronde','RECT':'rectangulaire','CARRE':'carré','APPL':'applique','PLAF':'plafonnier','PR':'pour','POUR':'pour',
 'DIAM':'Ø','ALU':'aluminium','DIM':'dimmable','DIMMABLE':'dimmable','DETECT':'détecteur','DETECTEUR':'détecteur','ORIENT':'orientable','ORIENTABLE':'orientable',
 'CONNECT':'connecteur','ALIM':'alimentation','PROJECT':'projecteur','INT':'intérieur','INTER':'interrupteur','DEPOLI':'dépoli','CLR':'clair','CLAIR':'clair',
 'ASYM':'asymétrique','SDB':'salle de bain','ETANCHE':'étanche','ENCAST':'encastrable','ENCASTRE':'encastré','ENCASTRABLE':'encastrable','TRIPHASE':'triphasé',
 'LUM':'lumière','REGL':'réglable','AJUS':'ajustable','TRA':'transparent','OPAL':'opale','DORE':'doré','DECORATIF':'décoratif','DECORATIVE':'décorative',
 'CERAMIQUE':'céramique','PRISMATIQUE':'prismatique','INCURVEE':'incurvée','EXTERIEUR':'extérieur','INTERIEUR':'intérieur','ECLAIRAGE':'éclairage',
 'REFLECTEUR':'réflecteur','MURALE':'murale','CYLINDRIQUE':'cylindrique','CYLINDRE':'cylindre','DIFFUSEUR':'diffuseur','BOITE':'boîte','TETE':'tête',
 'ANODISE':'anodisé','ANODISE*':'anodisé','BRUT*':'brut','ROTATIF':'rotatif','AILETTES':'ailettes','JONCTION':'jonction','LIAISON':'liaison','TERMINAISON':'terminaison',
 'FEMELLE':'femelle','DROIT':'droit','GAUCHE':'gauche','AUTOMATIQUE':'automatique','TELECOMMANDE':'télécommande','DOUILLE':'douille','STARTER':'starter',
 'SUSPENSION':'suspension','ACCESSOIRE':'accessoire','ADAPTATEUR':'adaptateur','CULOT':'culot','VERS':'vers','RAPIDE':'rapide','FIXATION':'fixation','MONTAGE':'montage',
 'SILICONE':'silicone','SILICON':'silicone','INOX':'inox','BOBINE':'bobine','KIT':'kit','SANS':'sans','AVEC':'avec','SUR':'sur','DE':'de','ET':'et','EN':'en','X':'x',
 'BLEU':'bleu','ROUGE':'rouge','VERT':'vert','JAUNE':'jaune','NEUTRE':'neutre','FLAMME':'flamme','MIROIR':'miroir','GLOBE':'globe','PLAT':'plat','FIN':'fin','DOUBLE':'double',
 'SALLE':'salle','BAIN':'bain','PLAFOND':'plafond','LUMINAIRE':'luminaire','LUMINEUX':'lumineux','CABLE':'câble','CABLES':'câbles','FIL':'fil','FILS':'fils','FORME':'forme',
 'SPOT':'spot','HUBLOT':'hublot','BANDEAU':'bandeau','RAIL':'rail','TUBE':'tube','PROFILE':'profilé','COLLERETTE':'collerette','SUPPORT':'support','PACK':'pack',
 'PLAFONNIER':'plafonnier','APPLIQUE':'applique','PROJECTEUR':'projecteur','LINEAIRE':'linéaire','REGLETTE':'réglette','DALLE':'dalle','POTELET':'potelet','BALISE':'balise',
 'LAMPADAIRE':'lampadaire','GUIRLANDE':'guirlande','FORAINE':'foraine','SOLAIRE':'solaire','SAILLIE':'saillie','FIXE':'fixe','ANGLE':'angle','CIRCUIT':'circuit',
 'CONNECTEUR':'connecteur','PIQUET':'piquet','BASE':'base','DERIVATION':'dérivation','ENTREES':'entrées','CONTROLEUR':'contrôleur','RADIO':'radio','FREQUENCE':'fréquence',
 'ZONES':'zones','MOUVEMENT':'mouvement','COUPURE':'coupure','PHASE':'phase','BASSE':'basse','LUMINANCE':'luminance','ANTI-REFLET':'anti-reflet','MEME':'même','COTE':'côté',
 'RAINURE':'rainure','CAVALIER':'cavalier','VIS':'vis','CLIP':'clip','PRE':'pré','CABLE':'câble','TOUR':'tour','HOME':'home','STREET':'street','ECOLE':'école',
 'INDUS':'industriel','COOL':'cool','DALI':'DALI','RGB':'RGB','RGBW':'RGBW','RGB+W':'RGB+W','CCT':'CCT','COB':'COB','LED':'LED','BBC':'BBC','IR':'IR','HF':'HF','RF':'RF',
 'DC':'DC','AC':'AC','UGR':'UGR','T8':'T8','T5':'T5','LN':'','P/N':'phase/neutre','D/F':'',
 '+':'+','&':'et','–':'–','CLASSE':'classe','CL2':'classe II','DOWNLIGHT':'downlight','BULB':'standard','BACKLIT':'rétroéclairé','PC':'polycarbonate','SLIM':'slim',
 'HIGHBAY':'highbay','FLEXIBLE':'flexible','ARGENT':'argent','MURAL':'mural','SOL':'sol','CADRE':'cadre','DOUILLES':'douilles','TRANSPARENT':'transparent','PIED':'pied',
 'SCELLEMENT':'scellement','PLACO':'placo','FILAMENT':'filament','FRIGO':'frigo','GRIS':'gris','CONNEXION':'connexion','BRUT':'brut','PETITE':'petite','OUVERTURE':'ouverture',
 'COUDE':'coude','VERRE':'verre','SOUPLE':'souple','NEON':'néon','FLEX':'flex','PIETON':'piéton','MÈTRES':'mètres','ENTREE':'entrée','PATERE':'patère','UNIVERSEL':'universel',
 'ALIMENTATION':'alimentation','BOUTON':'bouton','DET':'détecteur','DETEC':'détecteur','RIGIDE':'rigide','LANTERNE':'lanterne','MAT':'mat','MODULE':'module','DEPART':'départ',
 'PLATE':'plate','SPIRALE':'spirale','AJUST':'ajustable','EMB':'embout','CAB':'câble','PUISS':'puissance','HOME':'home','PUSH':'push','DALI/PUSH':'DALI/push',
 'A':'à','PU':'PU','PK':'pack de','DRIV':'driver','ACCESS':'accessoire','NOIR/DORE':'noir/doré','BLC/DORE':'blanc/doré','CARRE/ROND':'carré/rond','CARRE/CARRE':'carré/carré','GU-10':'GU10','12V/24V':'12 V/24 V','VENT':'vent','COUP':'coupe',
}
def capw(w):
    u=w.upper()
    if re.fullmatch(r'I+|IV|V', u): return u
    if u in ABR and ABR[u] and ABR[u][0].isalpha() and ABR[u].islower(): return ABR[u][0].upper()+ABR[u][1:]
    return u[:1]+u[1:].lower()
UNK = collections.Counter()
NOM_PROPRE = set()

def deacc(s): return unicodedata.normalize('NFD', s).encode('ascii','ignore').decode()
def slug(s): return re.sub(r'[^a-z0-9]+','-', deacc(s).lower()).strip('-')

def gamme_words(d):
    g = (d.get('gamme') or '').strip().upper()
    return g

def tok_fmt(t, first_gamme):
    u = t.upper()
    if u in ('II','III','IV'): return u
    if u in ABR: return ABR[u]
    if re.fullmatch(r'\d+(?:[.,]\d+)?(W|W/M|V|VDC|VAC|K|KK|MM|CM|M|LM|LM/W|H|°|A|LED|LED/M|MA)', u):
        n = re.match(r'[\d.,]+', u).group(0).replace('.', ',')
        un = u[len(re.match(r'[\d.,]+', u).group(0)):]
        un = {'KK':'000 K','K':' K','MM':' mm','CM':' cm','M':' m','LM':' lm','LM/W':' lm/W','H':' h','W/M':' W/m','LED/M':' LED/m','LED':' LED','VDC':' V DC','VAC':' V AC','MA':' mA'}.get(un, ' '+un if un not in ('°',) else un)
        return n + un
    if re.fullmatch(r'\d+ANS', u): return '(garantie ' + u[:-3] + ' ans)'
    if re.fullmatch(r'IP\d\d(/\d\d)?|IK\d\d|IRC\d\d|UGR\d\d|L\d+B\d+|GU10|GU5\.3|E27|E14|B22|E40|G9|G4|R7S|S19|AR111|PAR\d\d|MR16|G\d+|\d+CCT|\d+X\d+MM|[\d/]+K|\d+-\d+V|X\d+', u):
        if re.fullmatch(r'\d+X\d+MM', u): return u.lower().replace('x',' x ').replace('mm',' mm')
        if re.fullmatch(r'X\d+', u): return '×' + u[1:]
        if re.fullmatch(r'\d+CCT', u): return u[:-3] + ' températures (CCT)'
        return u
    if re.fullmatch(r'[\d.,/*-]+', u): return u
    if t == first_gamme: return u
    UNK[u] += 1
    return u

def clean_name(d):
    lib = re.sub(r'^[&\s]+', '', d['lib']).strip()
    lib = re.sub(r'\s+', ' ', lib)
    g = gamme_words(d)
    toks = re.findall(r"[^\s]+", lib)
    gtoks = set()
    out = []
    i = 0
    gl = g.split() if g else []
    if gl and [t.upper() for t in toks[:len(gl)]] == gl and g not in ('AMPOULE','BANDEAU','PROFILE','ALIMENTATION','TUBE T8','RAIL 3A','DETECTEUR','ACCESSOIRE'):
        out.append(' '.join(capw(w) for w in gl)); i = len(gl)
    while i < len(toks):
        t = toks[i]; u = t.upper()
        if u == 'GS' and i+1 < len(toks) and toks[i+1].upper() == 'ANT':
            out.append('gris anthracite'); i += 2; continue
        if u == 'DIAM' and i+1 < len(toks):
            nx = toks[i+1]
            m = re.fullmatch(r'(\d+)(MM)?', nx.upper())
            if m: out.append('Ø ' + m.group(1) + ' mm'); i += 2; continue
        if u.startswith('Ø'):
            out.append('Ø ' + u[1:].lower().replace('*', ' x ')); i += 1; continue
        m = re.fullmatch(r'\(X(\d+)\)', u)
        if m: out.append('(lot de ' + m.group(1) + ')'); i += 1; continue
        out.append(tok_fmt(t, None)); i += 1
    s = ' '.join(x for x in out if x)
    s = re.sub(r'\(garantie (\d+) ans\)', r'– garantie \1 ans', s)
    s = re.sub(r'\s+', ' ', s).strip(' -')
    # première lettre en majuscule
    s = s[0].upper() + s[1:] if s else s
    return s

def nice_name(d, cat):
    s = clean_name(d)
    if cat == 'Bandeaux LED' and re.match(r'Bandeau (?!LED)', s): s = 'Bandeau LED ' + s[8:]
    if re.match(r'LED ', s) and cat in ('GU10','GU5.3','E27','E14','B22','E40','G9','R7S','AR111','Ampoules LED'): s = 'Ampoule ' + s
    if re.match(r'Bulb ', s): s = 'Ampoule ' + s[5:]
    return s

CULOTS = ['GU10','GU5.3','E27','E14','B22','E40','G9','G4','R7S','S19','AR111','T8','T5','MR16']
def culot(lib):
    u = lib.upper()
    for c in CULOTS:
        if re.search(r'(?<![A-Z0-9])' + re.escape(c) + r'(?![0-9])', u): return c
    return ''

def category(d):
    m2 = d['mkt2'].upper().strip(); lib = d['lib'].upper(); c = culot(lib)
    if 'RUBANS' in m2: return 'Bandeaux LED'
    if m2.startswith('AMPOULE LED TUBE T8'): return 'T8'
    if m2.startswith('AMPOULE LED GU'): return 'GU10'
    if m2.startswith('AMPOULE LED'):
        if 'STARTER' in lib or c == 'T8': return 'T8'
        if c == 'MR16': return 'GU5.3'
        if c in ('GU10','GU5.3','E27','E14','B22','E40','G9','R7S','S19','AR111','T5'): return c
        return 'Ampoules LED'
    if 'SUR RAIL' in m2: return 'Luminaires sur rail'
    if m2 in ('DOWNLIGHTS TERTIAIRE','PETIT ENCASTRE LED INTEGREE','PETIT ENCASTRE AVEC AMPOULE','SPOTS ET DOWNLIGHTS RETAIL'):
        return 'Plafonnier intérieur saillie' if 'SAILLIE' in lib else 'Plafonnier intérieur encastré'
    if m2 == 'PANNEAU LED': return 'Dalles LED'
    if m2 == 'HUBLOT ETANCHE LED': return 'Hublots LED'
    if m2 in ('BOITIER ETANCHE','TUBULAIRE','LINEAIRE (DECORATIF ET FONCTIONNEL)','LIGNE CONTINUE','LINKLIGHTS',"LUMINAIRES D'ECOLE"): return 'Réglettes & linéaires LED'
    if m2 == 'PLAFONNIER ET SAILLIE TECHNIQUE': return 'Plafonnier intérieur saillie'
    if m2 == 'APPLIQUE ARCHI ET DECORATIVES':
        return 'Plafonnier intérieur saillie' if 'SAILLIE' in lib else 'Applique intérieur saillie'
    if m2 == 'APPLIQUE SALLE DE BAIN': return 'Applique intérieur saillie'
    if 'HIGHBAY' in m2: return 'Suspensions industrielles'
    if m2 == 'SUSPENSION DECORATIVE LED': return 'Suspensions résidentiel'
    if m2 in ('DOUILLES, COLLERETTES, SUPPORTS','CONNECTEURS ET BOITES DE CONNEXION','RAILS ET CONNECTEURS (FONCTIONNEL)'): return 'Douilles & borniers'
    if m2.startswith('DRIVERS'): return 'Alimentations 12 et 24 volt'
    if m2.startswith('CORDONS'): return 'Détecteurs de mouvements' if ('IR' in lib.split() or 'DETECT' in lib) else 'Alimentations 12 et 24 volt'
    if m2.startswith('DETECTION'): return 'Détecteurs de mouvements'
    if m2.startswith('PROJECTEUR EXT'): return 'Projecteurs piquet' if 'PIQUET' in lib else 'Projecteur'
    if m2 == 'APPLIQUE MURALE EXTERIEURE LED': return 'Appliques & plafonniers extérieur'
    if m2 == 'ENCASTRE DE SOL OU MUR': return 'Encastrés de sol extérieur'
    if m2.startswith('SOLAIRE'): return 'Solaire'
    if m2 == 'LAMPADAIRES': return 'Tête de lampadaires'
    if m2 == 'BORNE EXTERIEUR LED': return 'Bornes'
    if m2 == 'LUMINAIRE DE JARDIN': return 'Guirlande' if 'GUIRLANDE' in lib else 'Appliques & plafonniers extérieur'
    return 'Alimentations 12 et 24 volt' if 'ALIM' in lib else 'Douilles & borniers'

KW = {'Bandeaux LED':'ruban LED','T8':'tube LED T8','GU10':'ampoule LED GU10','GU5.3':'ampoule LED GU5.3','E27':'ampoule LED E27','E14':'ampoule LED E14',
 'B22':'ampoule LED B22','E40':'ampoule LED E40','G9':'ampoule LED G9','R7S':'ampoule LED R7S','S19':'tube LED S19','AR111':'ampoule LED AR111','T5':'réglette LED T5',
 'Ampoules LED':'ampoule LED','Luminaires sur rail':'spot sur rail LED','Plafonnier intérieur encastré':'spot encastrable LED','Plafonnier intérieur saillie':'plafonnier LED saillie',
 'Dalles LED':'dalle LED','Hublots LED':'hublot LED','Réglettes & linéaires LED':'réglette LED','Applique intérieur saillie':'applique LED intérieure',
 'Suspensions industrielles':'suspension industrielle LED','Suspensions résidentiel':'suspension LED','Douilles & borniers':'accessoire éclairage LED',
 'Alimentations 12 et 24 volt':'alimentation LED 12V 24V','Détecteurs de mouvements':'détecteur de mouvement','Projecteur':'projecteur LED extérieur',
 'Projecteurs piquet':'projecteur LED sur piquet','Appliques & plafonniers extérieur':'applique LED extérieure','Encastrés de sol extérieur':'spot encastrable de sol LED',
 'Solaire':'applique solaire LED','Tête de lampadaires':'lampadaire LED','Bornes':'borne LED extérieure','Guirlande':'guirlande guinguette'}

def specs(d):
    u = d['lib'].upper(); s = {}
    w = re.findall(r'(\d+(?:[.,]\d+)?)\s?W(?![A-Z/])', u)
    if w: s['w'] = w[0].replace('.', ',')
    wm = re.findall(r'(\d+(?:[.,]\d+)?)W/M', u)
    if wm: s['wm'] = wm[0].replace('.', ',')
    k = re.findall(r'(\d{4})K(?![A-Z])', u) + [x + '000' for x in re.findall(r'(\d)KK', u)]
    multi = re.findall(r'(\d{4}(?:/\d{4})+)K', u)
    if multi: s['k'] = ' / '.join(multi[0].split('/')) + ' K (au choix)'
    elif 'CCT' in u.split() or re.search(r'\dCCT|CCT\d', u): s['k'] = 'température de couleur réglable (CCT)'
    elif k: s['k'] = k[0] + ' K'
    ip = re.findall(r'IP(\d\d)', u)
    if ip: s['ip'] = 'IP' + ip[0]
    ik = re.findall(r'IK(\d\d)', u)
    if ik: s['ik'] = 'IK' + ik[0]
    lm = re.findall(r'(\d+)\s?LM(?!/)', u)
    if lm: s['lm'] = lm[0]
    irc = re.findall(r'IRC\s?(\d\d)', u)
    if irc: s['irc'] = irc[0]
    ang = re.findall(r'(\d+)°', u)
    if ang and 'SPOT' in u or (ang and ('AMPOULE' in d['mkt2'].upper() or 'PROJ' in u)): s['ang'] = ang[0]
    v = re.findall(r'(?<![\d-])(12|24|230|220-240|85-265)\s?V', u)
    if v: s['v'] = v[0]
    di = re.findall(r'DIAM\.?\s?(\d+)', u) + re.findall(r'Ø\s?(\d+)', u)
    if di: s['diam'] = di[0]
    dim = re.findall(r'(\d+)\s?X\s?(\d+)\s?MM', u)
    if dim: s['dim'] = dim[0][0] + ' x ' + dim[0][1] + ' mm'
    lg = re.findall(r'(\d+(?:[.,]\d+)?)\s?M(?![A-Z/])', u)
    if lg and ('BANDEAU' in u or 'PROFILE' in u or 'RAIL' in u or 'GUIRLANDE' in u or 'CABLE' in u): s['long'] = lg[0].replace('.', ',') + ' m'
    if re.search(r'(?<![A-Z])DIM(MABLE)?(?![A-Z])', u) and 'DIAM' not in u.split(): s['dim_'] = True
    if re.search(r'DETECT|DETECTEUR', u): s['det'] = 'IR' if ' IR' in u else ('HF' if ' HF' in u else '')
    g = re.findall(r'(\d+)\s?ANS', u)
    if g: s['gar'] = g[0]
    c = culot(u)
    if c: s['culot'] = c
    col = [x for x in ['BLC','BLANC','NOIR','NR','GS ANT','DORE','INOX','ALU','BLEU','ROUGE','VERT','RGB'] if re.search(r'(?<![A-Z])' + x + r'(?![A-Z])', u)]
    if col: s['col'] = {'BLC':'blanc','BLANC':'blanc','NR':'noir','NOIR':'noir','GS ANT':'gris anthracite','DORE':'doré','INOX':'inox','ALU':'aluminium','BLEU':'bleu','ROUGE':'rouge','VERT':'vert','RGB':'multicolore RGB'}[col[0]]
    return s

VILLES = [['Lyon','Villeurbanne','Vénissieux','Caluire-et-Cuire'],['Bron','Vaulx-en-Velin','Saint-Priest','Oullins-Pierre-Bénite'],['Écully','Tassin-la-Demi-Lune','Sainte-Foy-lès-Lyon','Francheville'],
 ['Rillieux-la-Pape','Neuville-sur-Saône','Fontaines-sur-Saône','Sathonay-Camp'],['Décines-Charpieu','Meyzieu','Chassieu','Genas'],['Saint-Genis-Laval','Irigny','Givors','Feyzin'],
 ['Dardilly','Limonest','Champagne-au-Mont-d’Or','Saint-Didier-au-Mont-d’Or'],['Villeurbanne','Lyon 3e','Lyon 7e','Lyon 8e']]
LIV = [
 'Livraison à domicile ou sur chantier à {v} et dans toute la Métropole de Lyon, ainsi que partout en France.',
 'Nous livrons {v} et l’ensemble du Grand Lyon, et expédions aussi dans toute la France.',
 'Commande livrée à votre adresse ou sur votre chantier, à {v} comme dans toute la Métropole de Lyon.',
 'Livraison dans le Grand Lyon ({v}…) et en France métropolitaine.',
]
USAGE = {
 'Bandeaux LED':'Idéal pour un éclairage d’ambiance, une corniche, un dessous de meuble ou un éclairage indirect.',
 'Plafonnier intérieur encastré':'Il s’intègre dans un faux plafond pour éclairer un séjour, une cuisine, un couloir ou un local professionnel.',
 'Plafonnier intérieur saillie':'Il se pose directement au plafond, sans découpe, pour un éclairage d’appoint ou principal.',
 'Dalles LED':'Une solution adaptée aux bureaux, commerces et locaux professionnels équipés de plafonds suspendus.',
 'Hublots LED':'Un luminaire robuste pour une entrée, une cave, un garage, un local technique ou une façade.',
 'Réglettes & linéaires LED':'Un éclairage linéaire pour un atelier, un garage, un parking, un local technique ou un bureau.',
 'Luminaires sur rail':'Il équipe les vitrines, boutiques, galeries et intérieurs avec rail d’éclairage.',
 'Projecteur':'Pour éclairer une façade, une cour, une allée ou un parking.','Projecteurs piquet':'Pour mettre en valeur un massif, un arbre ou une allée de jardin.',
 'Appliques & plafonniers extérieur':'Pour éclairer une entrée, une terrasse, un balcon ou une façade.','Encastrés de sol extérieur':'Pour baliser une allée, une terrasse ou mettre en valeur un mur.',
 'Bornes':'Pour baliser une allée, une entrée ou un jardin.','Solaire':'Il fonctionne sans raccordement électrique, grâce à son panneau solaire.',
 'Tête de lampadaires':'Pour l’éclairage d’une voie, d’un parking ou d’un espace extérieur.','Guirlande':'Parfaite pour une terrasse, une guinguette ou un événement.',
 'Suspensions industrielles':'Pour l’éclairage des entrepôts, ateliers et grands volumes.','Suspensions résidentiel':'Pour un éclairage décoratif au-dessus d’une table ou dans un séjour.',
 'Applique intérieur saillie':'Pour un éclairage mural décoratif ou fonctionnel.',
}

def short(s, n):
    if len(s) <= n: return s
    s = s[:n].rsplit(' ', 1)[0].rstrip(' ,–-+')
    s = re.sub(r'\s(x|et|de|pour|avec|\+|–)$', '', s)
    return s

def build(ref, d, idx):
    cat = category(d)
    name = nice_name(d, cat)
    base = re.sub(r'\s*–\s*garantie \d+ ans', '', name)
    sp = specs(d)
    h = int(hashlib.md5(ref.encode()).hexdigest(), 16)
    villes = ', '.join(VILLES[h % len(VILLES)][:3])
    lines = []
    g = (d.get('gamme') or '').strip()
    intro = f"{name}, de la marque Miidex Lighting"
    if g and g.upper() not in ('AMPOULE','BANDEAU','PROFILE','ALIMENTATION','TUBE T8','RAIL 3A','DETECTEUR','ACCESSOIRE'):
        intro += f" (gamme {' '.join(capw(w) for w in g.split())})"
    intro += '.'
    lines.append(intro)
    feat = []
    if sp.get('w'): feat.append((f"Charge maximale : {sp['w']} W" if cat == 'Détecteurs de mouvements' else f"Puissance : {sp['w']} W"))
    if sp.get('wm'): feat.append(f"Puissance : {sp['wm']} W par mètre")
    if sp.get('k'): feat.append(f"Couleur de lumière : {sp['k']}")
    if sp.get('lm'): feat.append(f"Flux lumineux : {sp['lm']} lm")
    if sp.get('irc'): feat.append(f"Indice de rendu des couleurs : IRC {sp['irc']}")
    if sp.get('ang'): feat.append(f"Angle d’éclairage : {sp['ang']}°")
    if sp.get('culot'): feat.append(f"Culot : {sp['culot']}")
    if sp.get('ip'): feat.append(f"Indice de protection : {sp['ip']}")
    if sp.get('ik'): feat.append(f"Résistance aux chocs : {sp['ik']}")
    if sp.get('v'): feat.append(f"Tension : {sp['v']} V")
    if sp.get('diam'): feat.append(f"Diamètre : {sp['diam']} mm")
    if sp.get('dim'): feat.append(f"Dimensions : {sp['dim']}")
    if sp.get('long'): feat.append(f"Longueur : {sp['long']}")
    if sp.get('col'): feat.append(f"Finition : {sp['col']}")
    if sp.get('dim_'): feat.append('Variation : dimmable')
    if 'det' in sp: feat.append('Détecteur intégré' + (f" ({sp['det']})" if sp['det'] else ''))
    if sp.get('gar'): feat.append(f"Garantie : {sp['gar']} ans")
    try:
        hh, ll, pp, u = d.get('h'), d.get('l'), d.get('p'), d.get('u')
        if hh and ll and pp and u == 'CMT' and not sp.get('dim') and not sp.get('diam'):
            f = lambda x: (('%g' % float(x)).replace('.', ','))
            feat.append(f"Encombrement : {f(hh)} x {f(ll)} x {f(pp)} cm")
    except Exception: pass
    try:
        if d.get('kg') and float(d['kg']) > 0: feat.append(('Poids : %g kg' % float(d['kg'])).replace('.', ','))
    except Exception: pass
    feat.append(f"Référence fabricant : {ref}")
    if d.get('gtin') and d['gtin'] not in ('', 'None'): feat.append(f"Code EAN : {d['gtin']}")
    u = USAGE.get(cat)
    if u:
        if sp.get('ip') and int(sp['ip'][2:]) >= 44 and cat in ('Plafonnier intérieur encastré','Plafonnier intérieur saillie','Réglettes & linéaires LED','Hublots LED'):
            u += f" Son indice {sp['ip']} permet aussi une pose en pièce humide (salle de bain, cuisine) ou abritée, selon la norme en vigueur."
        lines.append(u)
    lines += ['• ' + x for x in feat]
    lines.append(LIV[h % len(LIV)].format(v=villes) + ' Pas de retrait sur place. Fiche technique et notice du fabricant disponibles sur demande.')
    desc = '\n'.join(lines)
    nshort = short(base, 46)
    mt = short(f"{nshort} | Avenir Origin Lyon", 65)
    keys = [x for x in [sp.get('w') and sp['w'] + ' W', sp.get('k') if sp.get('k') and len(sp['k']) < 22 else None, sp.get('ip'), sp.get('culot')] if x and x.replace(' ','') not in base.replace(' ','')]
    tail = ". Prix public, livraison à Lyon, Villeurbanne et dans le Grand Lyon."
    ks = (f" : {', '.join(keys)}" if keys else '')
    room = 158 - len(tail) - len(ks)
    md = short(base, room) + ks + tail
    if len(md) < 120: md = md[:-1] + ', partout en France.'
    alt = short(name, 110) + ' – Miidex Lighting'
    url = slug(short(base, 70)) + '-' + slug(ref)
    photos = [m[2] for m in sorted(d.get('media', []), key=lambda m: int(m[1] or 0)) if m[0] == 'PHOTO']
    fiche = next((m[2] for m in d.get('media', []) if m[0] == 'FICHE'), '')
    return dict(name=name, cat=cat, desc=desc, mt=mt, md=md, kw=KW.get(cat, 'éclairage LED'), alt=alt, url=url, ean=d.get('gtin') or '',
                weight=float(d['kg']) if d.get('kg') not in (None, '', 'None') else None, price=d['tarif'], fab=photos[:2], ft=fiche)

OUT = {}
for i, (ref, d) in enumerate(D.items()):
    OUT[ref] = build(ref, d, i)
json.dump(OUT, open('/home/claude/seo/miidex-seo.json', 'w'), ensure_ascii=False)
print(len(OUT), collections.Counter(v['cat'] for v in OUT.values()).most_common())
print('UNK', UNK.most_common(120))
