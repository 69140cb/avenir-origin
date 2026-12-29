import os
# Avenir Origin · fabrique les vignettes de la « Notice en images » (captures réelles de l'appli, format téléphone)
# Usage : python3 build/vignettes.py   (après build.py ; écrit /home/claude/suite/img/notice/*.jpg et notice.json)
# Données d'exemple fictives uniquement (aucun vrai client).
import json, os, shutil, subprocess, sys
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = '/home/claude/avenir-origin'
OUT = '/home/claude/suite/img/notice'
os.makedirs(OUT, exist_ok=True)
s = open(ROOT + '/index.html').read()
k = 'function exView(k){const x=EX[k];'
open('/tmp/vg-index.html', 'w').write(s.replace(k, 'window.__E=c=>eval(c);' + k, 1))
subprocess.run(['python3', ROOT + '/build/design.py', '/tmp/vg-index.html', '/tmp/vg.html'], check=True, stdout=subprocess.DEVNULL)
if os.path.exists('/tmp/img'): shutil.rmtree('/tmp/img')
shutil.copytree(ROOT + '/img', '/tmp/img')

HL = r'''async (a)=>{document.querySelectorAll('.vg-hl').forEach(x=>x.remove());const [sel,txt,n]=a;let el=null;
 if(sel)el=document.querySelector(sel);if(!el&&txt){el=[...document.querySelectorAll('button,label,a,summary')].find(b=>b.offsetParent&&b.textContent.trim().startsWith(txt))}
 if(!el)return false;const dt=el.closest('details');if(dt)dt.open=true;el.scrollIntoView({block:'center',behavior:'instant'});await new Promise(r=>setTimeout(r,300));const r=el.getBoundingClientRect(),d=document.createElement('div');d.className='vg-hl';
 d.style.cssText=`position:fixed;left:${r.left-6}px;top:${r.top-6}px;width:${r.width+12}px;height:${r.height+12}px;border:3px solid #E0571F;border-radius:12px;box-shadow:0 0 0 4000px rgba(0,0,0,.18);z-index:99999;pointer-events:none`;
 const b=document.createElement('div');b.className='vg-hl';b.textContent=n||'1';b.style.cssText=`position:fixed;left:${Math.max(4,r.left-18)}px;top:${Math.max(4,r.top-18)}px;width:28px;height:28px;border-radius:50%;background:#E0571F;color:#fff;font:700 15px/28px Arial;text-align:center;z-index:100000;pointer-events:none`;
 document.body.append(d,b);return true}'''

SETUP = r'''try{Object.defineProperty(Notification,'permission',{get:()=>'default'})}catch(e){}
window.AO_SIGN={list:async()=>[],call:async()=>({ok:true}),events:async()=>[],seen:async()=>{},url:()=>''};
window.AO_PUSH={call:async()=>({ok:true,on:false,kinds:[]})};
window.AO_NOTES={db:[{id:1,at:new Date().toISOString(),scope:'team',body:'Rappeler M. Exemple pour la variante 4000 K',link:{k:'vdoc',id:77,label:'Devis PR2612-0077'},author_name:'Cyril',pinned:true,done:false}],async list(){return this.db.slice()},async add(n){const r={id:Date.now(),at:new Date().toISOString(),...n,author_name:n.author,pinned:false,done:false};this.db.unshift(r);return r},async upd(id,p){return p},async del(){},async me(){return 'u1'}};
window.AO_TUN={stats:async()=>[{tunnel:'devis',entres:12,en_cours:5,convertis:4,sortis:3,finis:0,valeur:6420}],runs:async()=>[],exit:async()=>{},run:async()=>({ok:true})};
window.AO_PRO_DATA={leads:async()=>[{id:1,at:new Date().toISOString(),email:'contact@exemple.fr',name:'Paul Exemple',phone:'06 00 00 00 00',company:'',project:'Salle de bain 6 m², 6 spots',source:'page',campaign:'spots-salle-de-bain',consent:true}],newKey:async()=>({key:'x'.repeat(48),url:'https://…/ao-tunnel?a=lead'})};
window.AO_MAIL={enqueue:async()=>true,run:async()=>({}),stats:async()=>[],unsubs:async()=>[],ping:async()=>({ok:true,sentToday:12,daily:4000})};
S.me=S.users[0].id;S.space='adm';S.mode='adm';
S.clients=[{id:5,name:'Exemple Rénovation',type:'Pro',email:'contact@exemple.fr',city:'Lyon',stage:'Client'}];
S.vdocs=(S.vdocs||[]).filter(d=>d.id!==77);
S.vdocs.push({id:77,t:'D',num:'PR2612-0077',client:5,date:new Date(),valid:30,obj:'Éclairage appartement',lines:[{kind:'sec',name:'Cuisine'},{name:'Spot encastré 36° 4000 K',qty:6,pu:18.5,taux:20},{name:'Réglette LED sous meuble 60 cm',qty:2,pu:24,taux:20},{kind:'sub',name:'Sous-total Cuisine'},{kind:'sec',name:'Salle de bain'},{name:'Spot IP65 TBTS',qty:4,pu:22,taux:20},{name:'Miroir lumineux IP44',qty:1,pu:189,taux:20},{kind:'sub',name:'Sous-total Salle de bain'}],st:'Brouillon'});
S.mtun=null;mtNorm();prNorm();S.mtun.pub.pages=[{id:'g1',slug:'spots-salle-de-bain',titre:'Spots salle de bain IP65',sous:'Devis gratuit sous 24 h ouvrées',texte:'Décrivez votre projet : nous vous répondons avec une proposition détaillée.',img:'',bouton:'Recevoir mon devis',canal:'Facebook',cout:240,on:true}];
document.head.insertAdjacentHTML('beforeend','<style>.toast,#toast{opacity:0!important}</style>');renderAdm();'''

TASKS = []  # [(id, titre, [(fichier, légende), ...])]

def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 760}, device_scale_factor=1.5, permissions=['notifications'])
        pg = ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/jspdf.umd.min.js', lambda r: r.fulfill(path='/tmp/libs/jspdf-2.5.1/package/dist/jspdf.umd.min.js', content_type='application/javascript'))
        def _lf(r):
            u = r.request.url; d = u.split('/dist/')[1]
            base = '/tmp/libs/leaflet.markercluster-1.5.3/package/dist/' if 'markercluster' in u else '/tmp/libs/leaflet-1.9.4/package/dist/'
            r.fulfill(path=base + d, content_type='text/css' if d.endswith('.css') else 'application/javascript')
        if os.path.exists('/tmp/libs/leaflet-1.9.4'):
            pg.route('https://cdn.jsdelivr.net/npm/leaflet*/**', _lf)
            pg.route('https://tile.openstreetmap.org/**', lambda r: r.fulfill(path='/tmp/libs/tile.png', content_type='image/png'))
        pg.goto('http://localhost:8765/vg.html#gestion'); pg.wait_for_timeout(1500)
        E = lambda c: pg.evaluate("c=>window.__E(c)", c)
        E(SETUP); pg.wait_for_timeout(600)
        def shot(name, sel=None, txt=None, n='1', wait=350):
            pg.wait_for_timeout(wait)
            ok = pg.evaluate(HL, [sel, txt, n])
            if not ok: print('  ! cible introuvable', name, sel, txt)
            pg.wait_for_timeout(150)
            path = f'{OUT}/{name}.png'
            pg.screenshot(path=path)
            pg.evaluate("()=>document.querySelectorAll('.vg-hl').forEach(x=>x.remove())")
            im = Image.open(path).convert('RGB'); im = im.resize((390, int(390 * im.height / im.width)))
            im.save(f'{OUT}/{name}.jpg', quality=74, optimize=True); os.remove(path)
            return f'img/notice/{name}.jpg'
        def reset(js=''):
            E("try{close()}catch(e){};document.querySelectorAll('#ntPan,#prLand,#prPop').forEach(x=>x.remove());NT.open=false;S.space='adm';S.mode='adm';" + js + ";renderAdm();scrollTo(0,0)")
            pg.wait_for_timeout(400)

        # 1. Devis avec sections
        st = []
        reset("S.tab='vdev'"); st.append((shot('devis-1', None, 'Nouveau devis'), 'Devis clients → Nouveau devis'))
        E("vEdit(77)"); pg.wait_for_timeout(500)
        st.append((shot('devis-2', '[data-vsadd]', None), '« 🏷 + Titre de section » pour chaque pièce, puis les lignes en dessous'))
        st.append((shot('devis-3', '[data-vsadd]:nth-of-type(2)', 'Σ + Sous-total'), '« Σ + Sous-total » à la fin du bloc : calcul automatique'))
        TASKS.append(('devis', 'Faire un devis avec sections', st))
        # 2. Signature
        st = []
        reset("S.tab='vdev'"); E("vView(77)")
        st.append((shot('sign-1', None, 'Envoyer'), 'Ouvrez le devis → Envoyer'))
        E("close();vSend(77)"); pg.wait_for_timeout(900)
        st.append((shot('sign-2', '[data-sg="send"]', None), '« ✍️ Envoyer pour signature » : le client signe au doigt'))
        TASKS.append(('signature', 'Faire signer un devis en ligne', st))
        # 3. Notifications
        st = []
        reset("S.tab='soc'"); pg.wait_for_timeout(500)
        st.append((shot('push-1', '[data-pu="on"]', None), 'Réglages → « 🔔 Activer les notifications sur cet appareil »'))
        TASKS.append(('push', 'Recevoir les alertes sur le téléphone', st))
        # 4. Notes
        st = []
        reset("S.tab='dash'"); E("ntFab();NT.loaded=false;ntLoad()"); pg.wait_for_timeout(400)
        st.append((shot('notes-1', '#ntFab', None), 'Bouton 📝 en bas à droite'))
        pg.click('#ntFab'); pg.wait_for_timeout(500)
        st.append((shot('notes-2', '[data-nt="tab"][data-v="perso"]', None), '👥 Équipe ou 🔒 Perso, puis « Ajouter »'))
        TASKS.append(('notes', 'Écrire une note', st))
        # 5. Logo
        st = []
        reset("S.tab='soc'"); pg.wait_for_timeout(500)
        st.append((shot('logo-1', '[data-lg="open"]', None), 'Réglages → Ma société → « Ajouter / Changer le logo »'))
        pg.evaluate("()=>document.querySelector('[data-lg=\"open\"]').click()"); pg.wait_for_timeout(600)
        st.append((shot('logo-2', 'label.btn.pri', None), '« 📁 Choisir une image » : fond transparent et recadrage automatiques'))
        TASKS.append(('logo', 'Changer le logo', st))
        # 6. Mise en page
        st = []
        reset("S.tab='soc'"); pg.wait_for_timeout(500)
        st.append((shot('charte-1', '#dsBox select', None), 'Réglages → « Mise en page des pièces » : modèle et photos'))
        TASKS.append(('charte', 'Choisir la mise en page des pièces', st))
        # 7. Tunnels
        st = []
        reset("S.tab='mkt';MT='tun';MTK='devis'"); pg.wait_for_timeout(500)
        st.append((shot('tun-1', '[data-mtk="devis"]', None), 'E-mailing → Tunnels → choisissez un tunnel'))
        st.append((shot('tun-2', '[data-mtx="param"]', None), '« ⚙ Paramétrage » : remise, délais, mois…'))
        st.append((shot('tun-3', '.mt-sw', None), 'Cochez « Activé » : les e-mails partent tout seuls'))
        TASKS.append(('tunnels', 'Activer un tunnel de vente', st))
        # 8. Pages d'arrivée
        st = []
        reset("S.tab='mkt';MT='pro';PRT='pages';PRE=null"); pg.wait_for_timeout(400)
        st.append((shot('page-1', '[data-prx="newpage"]', None), 'Prospection → Pages d\'arrivée → « + Nouvelle page »'))
        st.append((shot('page-2', '[data-prx="copy"]', None), '« Copier l\'adresse » et collez-la dans votre publicité'))
        E("prLanding('spots-salle-de-bain',true)"); pg.wait_for_timeout(500)
        st.append((shot('page-3', '#prLandF button.pri', None), 'Ce que voit la personne qui clique sur la publicité'))
        TASKS.append(('pages', 'Créer une page d\'arrivée pour une publicité', st))
        # 9. Fenêtre de la boutique
        st = []
        reset("S.tab='mkt';MT='pro';PRT='fen'"); pg.wait_for_timeout(400)
        st.append((shot('fen-1', '[data-prp="on"]', None), 'Prospection → Fenêtre de la boutique → cochez « Affichée »'))
        TASKS.append(('fenetre', 'Proposer le guide aux visiteurs', st))
        # 10. Contacts entrants
        st = []
        reset("S.tab='mkt';MT='pro';PRT='in'"); E("prLoad()"); pg.wait_for_timeout(500)
        st.append((shot('in-1', '[data-prx="tocli"]', None), 'Contacts entrants → « Créer le client »'))
        reset("S.tab='mkt';MT='pro';PRT='res'"); E("prLoad()"); pg.wait_for_timeout(500)
        st.append((shot('in-2', '.box table', None), 'Résultats par source : contacts, devis, CA, coût de la pub'))
        TASKS.append(('entrants', 'Suivre les contacts et les résultats', st))
        # 11. Campagne
        st = []
        reset("S.tab='mkt';MT='camp'"); pg.wait_for_timeout(400)
        st.append((shot('camp-1', '[data-mx="new"]', None), 'E-mailing → Campagnes → « Nouvelle campagne »'))
        TASKS.append(('campagne', 'Envoyer une campagne e-mail', st))
        # 12. Côté boutique : demande de devis
        st = []
        E("S.me=null;S.space='shop';S.mode='shop';document.body.classList.remove('space-adm');S.vit=S.vit||{};S.vit._pro={devisBtn:true};S.mtun=null;render();scrollTo(0,0)"); pg.wait_for_timeout(1600)
        st.append((shot('dev-1', '#prDevisBtn', None), 'Boutique : bouton « 📝 Demander un devis »'))
        pg.click('#prDevisBtn'); pg.wait_for_timeout(500)
        st.append((shot('dev-2', '#prDevF button.pri', None), 'Le client décrit son projet : vous recevez une alerte'))
        TASKS.append(('demande', 'Demande de devis depuis la boutique', st))
        # Ticket : numéro SI à la validation (données fictives)
        st = []
        reset("S.me=S.users[0].id;document.body.classList.add('space-adm');render();S.tab='cpt';cv='ec';S.soc.dolSI='872';S.ecr=[{id:'vt1',date:new Date('2026-12-24T12:00'),tiers:'Carburant',ref:'000123',lib:'Gazole 40 L',cat:'Carburant',ht:58.33,taux:20,tva:11.67,piece:'Brouillon',source:'Photo détourée',path:'pieces/exemple.pdf',kind:'PDF',paid:false,pay:''}]")
        st.append((shot('tk-1', '[data-act="valid"]', None), 'Comptabilité → Brouillons à vérifier : contrôlez puis « Valider »'))
        E("validEcr(S.ecr[0])"); pg.wait_for_timeout(500)
        E("const t=[...document.querySelectorAll('#view table')].find(t=>t.textContent.includes('SI2612'));if(t)t.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('tk-2', '[data-act="ecdl"]', None), 'N° SI donné (ex. SI2612-0873) ; ⬇ télécharge le PDF nommé ff_…'))
        TASKS.append(('ticket', 'Valider un ticket : numéro SI et nom du PDF', st))
        # Fiches techniques : onglet Documents + envoi du devis (données fictives)
        st = []
        reset("S.me=S.users[0].id;document.body.classList.add('space-adm');render();S.tab='stock';S.products=S.products.filter(x=>x.id!==99001);S.products.push({id:99001,ref:'EX-1001',name:'Hublot exemple 11 W 4000 K IP65',cat:'Hublots LED',price:46.9,cost:20,stock:0,min:0,web:true,url:'hublot-exemple',desc:'Hublot étanche pour garage et cave.',mt:'',md:'',kw:'',alt:'',img:'',imgs:[],ean:'',sup:'Exemple',cats:[],cpath:['Luminaires intérieur','Hublots LED'],docs:[{t:'ft',n:'Fiche technique',s:368000,path:'m/ex-ft.pdf',src:'miidex'},{t:'notice',n:'Notice de pose',s:1240000,path:'m/ex-notice.pdf',src:'miidex'}]})")
        E("const p=P(99001);p.eco=0.08;p.fab={gar:24,qmc:1,ub:'EA',douane:'9405119090',fam:'FAMILLE REMISE A',dateT:'01/01/2026',rohs:true,art:{h:22,l:8.4,p:22.4,u:'cm',kg:0.408},condit:[{n:1,q:1,ean:'',h:22,l:8.4,p:22.4,u:'cm',kg:0.41},{n:2,q:10,ean:'43700000000000',h:46,l:25,p:45,u:'cm',kg:4.7}],src:'FAB-DIS Exemple 2026'};pshOpen(99001,'fab')"); pg.wait_for_timeout(500)
        stf = [(shot('fab-1', '#pfeco', None), 'Fiche produit → onglet FAB-DIS : éco-participation, garantie, minimum, conditionnements')]
        E("const t=[...document.querySelectorAll('#dlg table')].pop();if(t)t.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        stf.append((shot('fab-2', '#dlg table', None), 'Conditionnements : carton de 10, palette… avec code-barres et poids'))
        E("PSH.tab='doc';pshDraw()"); pg.wait_for_timeout(400)
        E("const x=document.querySelector('#pdocF');if(x)x.closest('label').scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('doc-1', 'label[title^="Choisir un PDF"]', None), 'Fiche produit → onglet Documents : fiche technique et notice ; « 📎 Ajouter un PDF » pour une fiche publicitaire'))
        E("close();S.vdocs=S.vdocs.filter(d=>d.id!==78);S.vdocs.push({id:78,t:'D',num:'PR2612-0078',client:5,date:new Date(),valid:30,obj:'Éclairage garage',lines:[{pid:99001,ref:'EX-1001',name:'Hublot exemple 11 W 4000 K IP65',qty:4,pu:46.9,taux:20}],st:'Brouillon'});vSend(78)"); pg.wait_for_timeout(1800)
        E("const b=document.querySelector('#vmailBox');if(b)b.scrollIntoView({block:'start'})"); pg.wait_for_timeout(300)
        st.append((shot('doc-m', '[data-vmail="send"]', None), 'Devis → Envoyer : « 📧 Envoyer par e-mail » ; PDF et fiches joints par le serveur'))
        E("const b=document.querySelector('#vdocBox');if(b)b.scrollIntoView({block:'start'})"); pg.wait_for_timeout(300)
        st.append((shot('doc-2', '[data-vdoc="0"]', None), 'Devis → Envoyer : « Fiches à joindre », toutes cochées ; décochez au besoin'))
        E("const b=document.querySelector('[data-vdocm]');if(b)b.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('doc-3', '[data-vdocm="liens"]', None), 'Mode d\'envoi : liens, pièces jointes ou un seul PDF devis + fiches'))
        TASKS.append(('fiches', 'Envoyer un devis par e-mail avec le PDF et les fiches techniques', st))
        TASKS.append(('fabdis', 'Infos FAB-DIS et éco-participation d\'un produit', stf))
        # Statuts e-mail : pause, quarantaine, désinscription (données fictives)
        st = []
        reset("S.me=S.users[0].id;document.body.classList.add('space-adm');render();S.clients=S.clients.filter(c=>c.id<9100);S.clients.push({id:9101,name:'Électricité Exemple',type:'Pro',email:'contact@exemple-elec.fr',contacts:[],notes:[],stage:'Prospect',follow:''},{id:9102,name:'Lumière Exemple',type:'Pro',email:'info@exemple-lum.fr',contacts:[],notes:[],stage:'Prospect',follow:''},{id:9103,name:'Installateur Exemple',type:'Pro',email:'bonjour@exemple-inst.fr',contacts:[],notes:[],stage:'Client',follow:''});MUNI=new Map([['contact@exemple-elec.fr',{email:'contact@exemple-elec.fr',mode:'pause',until:new Date(Date.now()+180*864e5).toISOString(),reason:'Trop d\\'e-mails',at:new Date().toISOString()}],['info@exemple-lum.fr',{email:'info@exemple-lum.fr',mode:'quarantaine',reason:'aucune ouverture depuis 6 mois',at:new Date().toISOString()}]]);MUNSUB=new Set(['contact@exemple-elec.fr','info@exemple-lum.fr']);S.tab='mkt';MT='ctc'")
        pg.wait_for_timeout(400)
        st.append((shot('st-1', '[data-mstf]', None), 'E-mailing → Contacts & accord : filtre et colonne « Statut e-mail »'))
        E("const s=document.querySelector('[data-msta]');if(s)s.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('st-2', '[data-msta]', None), '« Changer… » : adresse invalide, ne plus écrire, sortir de la quarantaine'))
        reset("S.tab='mkt';MT='set'"); pg.wait_for_timeout(400)
        E("const b=document.querySelector('#mhygbox');if(b)b.scrollIntoView({block:'start'})"); pg.wait_for_timeout(300)
        st.append((shot('st-3', '#mz_po', None), 'Réglages : durées de pause, quarantaine des inactifs, e-mail « Voulez-vous continuer ? »'))
        TASKS.append(('statuts', 'Pause, quarantaine et désinscription des contacts', st))
        # Prospects Sirene (données fictives, pas d'appel au service public)
        st = []
        reset("S.tab='mkt';MT='pro';PRT='sir';SIR.tab='cherche';SIR.total=3;SIR.excl=1;SIR.sel=new Set(['900000002']);SIR.rows=[{siren:'900000001',nom:'ÉLECTRICITÉ EXEMPLE',ens:'',adresse:'1 RUE EXEMPLE 69003 LYON',cp:'69003',ville:'LYON',eff:'3-5',crea:'2015-03-01',naf:'43.21A',rge:true,ei:false,dir:'Marc Exemple',dirQ:'Gérant',dirP:'MARC',dirN:'EXEMPLE'},{siren:'900000002',nom:'LUMIÈRE INSTALL EXEMPLE',ens:'',adresse:'2 AVENUE EXEMPLE 69100 VILLEURBANNE',cp:'69100',ville:'VILLEURBANNE',eff:'6-9',crea:'2019-06-01',naf:'43.21A',rge:false,ei:false,dir:'Julie Exemple',dirQ:'Présidente de SAS',dirP:'JULIE',dirN:'EXEMPLE'}]")
        pg.wait_for_timeout(400)
        st.append((shot('sir-1', '[data-sirgo]', None), 'Prospection → 🏢 Entreprises (Sirene) : activité, zone, taille → « Rechercher »'))
        E("const b=document.querySelector('[data-sirimp]');if(b)b.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('sir-2', '[data-sirimp]', None), 'Cochez les entreprises, puis « Importer » dans la liste « Prospects Sirene »'))
        E("S.mlists=(S.mlists||[]).filter(x=>x.id!=='sirene');S.mlists.push({id:'sirene',name:'Prospects Sirene',members:[{email:'',prenom:'Julie',nom:'Exemple',societe:'LUMIÈRE INSTALL EXEMPLE',siren:'900000002',cp:'69100',city:'VILLEURBANNE',src:'Sirene',at:new Date(),optin:''}]});SIR.tab='mail';renderAdm();scrollTo(0,0)"); pg.wait_for_timeout(400)
        E("const b=document.querySelector('[data-sirm]');if(b)b.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('sir-3', '[data-sirsv]', None), '« Chercher le site », collez l\'e-mail pro, choisissez son origine → « Enregistrer »'))
        TASKS.append(('sirene', 'Trouver des entreprises à prospecter (base Sirene)', st))
        # Relance des factures impayées (données fictives)
        st = []
        reset("S.tab='mkt';MT='tun';MTK='impaye'"); pg.wait_for_timeout(500)
        E("const c=document.querySelector('[data-mtk=\"impaye\"]');if(c)c.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('imp-1', '[data-mtk="impaye"]', None), 'E-mailing → Tunnels → « Facture impayée » (rubrique Gestion)'))
        E("const c=document.querySelector('.mt-sw');if(c)c.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('imp-2', '.mt-sw', None), 'Réglez délais et textes (J+7, J+15, appel, J+31) puis cochez « Activé »'))
        reset("S.vdocs=S.vdocs.filter(d=>d.id!==9301);S.vdocs.push({id:9301,t:'F',sub:'std',num:'FA2612-EX01',client:9101,date:new Date(Date.now()-50*864e5),lines:[{name:'Spot LED exemple',qty:4,pu:25,taux:20}],pays:[],ttcF:120});S.tab='inv'")
        E("vView(9301)"); pg.wait_for_timeout(400)
        st.append((shot('imp-3', '[data-va="rel"]', None), 'Litige ou échéancier : ouvrez la facture → « 🔕 Arrêter les relances »'))
        TASKS.append(('impayes', 'Relancer automatiquement les factures impayées', st))
        # Codes promo
        st = []
        reset("S.mpromo=[{code:'SALON15',type:'pct',val:15,min:0,debut:'',fin:'2027-03-31',max:0,perClient:1,cible:'tous',note:'Salon exemple',on:true}];S.tab='mkt';MT='promo'"); pg.wait_for_timeout(400)
        st.append((shot('pm-1', '[data-pm="new"]', None), 'E-mailing → 🏷 Codes promo → « + Nouveau code »'))
        E("pmEdit(0)"); pg.wait_for_timeout(400)
        st.append((shot('pm-2', '#pm_t', None), 'Code, type (%, € ou livraison offerte), valeur, minimum, dates, limites → Enregistrer'))
        TASKS.append(('promo', 'Créer un code promo pour la boutique', st))
        # Marges
        st = []
        E("S.products=[{id:9401,ref:'EX-HUB',ean:'3700000000101',name:'Hublot LED exemple 18 W',price:39.9,cost:21.5,stock:12,min:4,sup:'Miidex lighting',cat:'Applique',web:true,mt:'',md:'',kw:'',alt:'',desc:'',url:'exemple',img:'',cpath:[],sups:[],docs:[]},{id:9402,ref:'EX-SPOT',ean:'3700000000102',name:'Spot encastrable exemple',price:9.9,cost:11.2,stock:40,min:10,sup:'Miidex lighting',cat:'Spot',web:true,mt:'',md:'',kw:'',alt:'',desc:'',url:'exemple',img:'',cpath:[],sups:[],docs:[]},{id:9403,ref:'EX-DAL',ean:'3700000000103',name:'Dalle LED exemple 600 x 600',price:32,cost:0,stock:8,min:2,sup:'Autre fournisseur',cat:'Plafonnier',web:true,mt:'',md:'',kw:'',alt:'',desc:'',url:'exemple',img:'',cpath:[],sups:[],docs:[]}];S.vdocs=S.vdocs.filter(d=>d.id!==9303);S.vdocs.push({id:9303,t:'F',sub:'std',num:'FA2612-EX03',client:9101,date:new Date(),lines:[{pid:9401,name:'Hublot LED exemple 18 W',qty:6,pu:39.9,taux:20},{pid:9402,name:'Spot encastrable exemple',qty:20,pu:9.9,taux:20},{pid:9403,name:'Dalle LED exemple',qty:2,pu:32,taux:20}],pays:[],ttcF:0})")
        reset("S.tab='marge';MGT='cat'"); pg.wait_for_timeout(500)
        st.append((shot('mg-1', '[data-mgt="cat"]', None), 'Finance & RH → Marges → « Catalogue » : produits à perte en rouge'))
        reset("S.tab='marge';MGT='sup'"); pg.wait_for_timeout(500)
        st.append((shot('mg-2', '[data-mgp]', None), '« Par fournisseur » ou « Par produit vendu », période, seuil, ⬇ Excel'))
        TASKS.append(('marges', 'Voir ses marges par produit et par fournisseur', st))
        # Inventaire
        st = []
        reset("S.minv={};S.tab='stock'"); pg.wait_for_timeout(400)
        st.append((shot('inv-1', '[data-invo]', None), 'Produits & stock → « 📋 Inventaire » → Commencer'))
        E("S.minv={inv:{at:new Date().toISOString(),by:'',mode:'plus1',lines:{[S.products[0].id]:{c:S.products[0].stock+2},[S.products[1].id]:{c:Math.max(0,S.products[1].stock-1)}},last:String(S.products[0].id)}};invView()"); pg.wait_for_timeout(400)
        st.append((shot('inv-2', '[data-inv="cam"]', None), '« 📷 Scanner » les codes-barres (ou douchette / saisie) : écarts calculés'))
        E("const b=document.querySelector('[data-inv=\"ok\"]');if(b)b.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('inv-3', '[data-inv="ok"]', None), '« Valider l\'inventaire » : le stock est remplacé par les quantités comptées'))
        E("S.minv={}")
        TASKS.append(('inventaire', 'Faire l\'inventaire au téléphone', st))
        # Expédition d'une commande de gestion
        st = []
        reset("S.vdocs=S.vdocs.filter(d=>d.id!==9302);S.vdocs.push({id:9302,t:'C',num:'CO2612-EX02',client:9101,date:new Date(),objet:'Éclairage exemple',lines:[{name:'Hublot exemple',qty:2,pu:40,taux:20}]});S.tab='orders'")
        E("vView(9302)"); pg.wait_for_timeout(400)
        st.append((shot('exp-1', '[data-va="ship"]', None), 'Ouvrez la commande → « 🚚 Expédier »'))
        E("vShipDlg(9302)"); pg.wait_for_timeout(400)
        st.append((shot('exp-2', '#vs_t', None), 'Transporteur, numéro de suivi, « Prévenir le client » → Enregistrer'))
        TASKS.append(('expedition', 'Expédier une commande et envoyer le suivi', st))
        # Suivi commercial : prospection façon MVC (données fictives)
        st = []
        reset("S.clients=S.clients.filter(c=>c.id<9500);S.clients.push({id:9501,name:'Élec Exemple',type:'Pro',email:'contact@elec-exemple.fr',city:'Lyon',stage:'Prospect',pst:'a',next:psToday(),src:'Sirene',notes:[],follow:'',contacts:[{id:1,prenom:'Paul',nom:'Exemple',email:'contact@elec-exemple.fr',role:'Principal'}]},{id:9502,name:'Installateur Démo',type:'Pro',email:'contact@installateur-demo.fr',city:'Bron',stage:'Prospect',pst:'r',next:psAdd(-2),src:'Salon',notes:[],follow:''},{id:9503,name:'Rénov Fictive',type:'Pro',email:'contact@renov-fictive.fr',city:'Caluire',stage:'Prospect',pst:'d',next:psAdd(5),src:'Site (devis)',notes:[],follow:''});S.tab='crm'"); pg.wait_for_timeout(500)
        st.append((shot('ps-1', '[data-act="newclient"]', None), 'Ventes & CRM → Suivi commercial : « ⏰ Aujourd\'hui » et une colonne par étape'))
        E("clientView(9501)"); pg.wait_for_timeout(400)
        E("const b=document.getElementById('psbox');if(b)b.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('ps-2', '[data-psx="write"]', None), 'Fiche → 🎯 Prospection : étape, prochaine action, modèle, « ✉️ Écrire »'))
        E("psWrite(9501)"); pg.wait_for_timeout(400)
        st.append((shot('ps-3', '#psgo', None), 'Relisez l\'e-mail rempli tout seul, puis « Envoyer » : relance calée'))
        TASKS.append(('prospection', 'Suivre un prospect et lui écrire', st))
        # Aspirateur de prospects (résultat fictif, sans appel réseau)
        st = []
        reset("S.tab='crm';ASP.res=null;S.msets=S.msets||{};S.msets.asp={deps:'01, 38, 42, 69',gr:['elec','pac','pv','lum'],mail:true}"); pg.wait_for_timeout(400)
        st.append((shot('asp-1', '[data-asp="open"]', None), 'Suivi commercial → « 🧲 Aspirateur de prospects »'))
        E("aspView()"); pg.wait_for_timeout(400)
        st.append((shot('asp-2', '[data-asp="run"]', None), 'Départements, métiers, puis « 🧲 Lancer la recherche »'))
        E("ASP.res={found:6,stat:{opp:2,closed:0,dup:1,stop:0,nomail:0,err:0},list:[{siren:'900000001',name:'ÉLEC EXEMPLE',email:'contact@elec-exemple.fr',tel:'',city:'Bourg-en-Bresse',cp:'01000',doms:['Radiateurs électriques, dont régulation.'],kind:'g',ok:true,on:true},{siren:'900000002',name:'CLIM DÉMO',email:'info@clim-demo.fr',tel:'',city:'Vienne',cp:'38200',doms:['Pompe à chaleur : chauffage'],kind:'g',ok:true,on:true},{siren:'900000003',name:'SOLAIRE FICTIF',email:'jean.fictif@exemple.fr',tel:'',city:'Saint-Étienne',cp:'42000',doms:['Panneaux solaires photovoltaïques'],kind:'n',ok:true,on:false}]};S.msets.asp.last='26/12/2026 · 01, 38, 42, 69';aspView()"); pg.wait_for_timeout(400)
        E("const b=document.querySelector('[data-asp=\"add\"]');if(b)b.scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('asp-3', '[data-asp="add"]', None), 'Cochez, puis « ➕ Ajouter au suivi » : les fiches arrivent en « À contacter »'))
        E("ASP.res=null")
        TASKS.append(('aspirateur', 'Trouver des prospects avec l\'aspirateur', st))
        # Carte des tiers (positions fictives, fond de carte neutre)
        st = []
        reset("S.clients=S.clients.filter(c=>c.id<9600);S.clients.push({id:9601,name:'Client Exemple',type:'Pro',city:'Lyon',cp:'69003',stage:'Client',notes:[],geo:{lat:45.76,lng:4.85,q:'a',k:'|69003|lyon|'}},{id:9602,name:'Prospect Démo',type:'Pro',city:'Bourg-en-Bresse',cp:'01000',stage:'Prospect',pst:'a',notes:[],geo:{lat:46.2,lng:5.22,q:'c',k:'|01000|bourg-en-bresse|'}},{id:9603,name:'Prospect Fictif',type:'Pro',city:'Vienne',cp:'38200',stage:'Prospect',pst:'r',notes:[],geo:{lat:45.52,lng:4.87,q:'c',k:'|38200|vienne|'}},{id:9604,name:'Client Saint-Étienne',type:'Pro',city:'Saint-Étienne',cp:'42000',stage:'Client',notes:[],geo:{lat:45.44,lng:4.39,q:'c',k:'|42000|saint-étienne|'}});S.msets=S.msets||{};S.msets.map={t:['cli','pro','fou','mix'],st:['a','c','r','d'],mode:'pts',met:'cli',ca:'',city:'',km:30};MAPS.view=null;S.tab='carte'"); pg.wait_for_timeout(1500)
        st.append((shot('carte-1', '[data-map="pts"]', None), 'Tiers → Carte : un point par entreprise, couleur selon le type'))
        E("document.getElementById('mapc').scrollIntoView({block:'start'});MAPS.m.setView([45.76,4.85],9)"); pg.wait_for_timeout(900)
        E("MAPS.m.eachLayer(l=>{if(l instanceof L.MarkerClusterGroup){const m=l.getLayers().find(x=>/Client Exemple/.test(x.getPopup().getContent()));if(m)l.zoomToShowLayer(m,()=>m.openPopup())}})"); pg.wait_for_timeout(900)
        st.append((shot('carte-2', '.leaflet-popup [data-mapo]', None), 'Touchez un point, puis « Ouvrir la fiche »'))
        E("document.querySelector('#view table').scrollIntoView({block:'center'})"); pg.wait_for_timeout(400)
        st.append((shot('carte-3', '[data-map="xls"]', None), 'Tableau par département sous la carte, exportable en Excel'))
        E("MAPS.view=null")
        TASKS.append(('carte', 'Voir clients, prospects et fournisseurs sur la carte', st))
        # Projets (données fictives)
        st = []
        reset("""S.clients=S.clients.filter(c=>c.id<9700);S.clients.push({id:9701,name:'Client Projet Démo',type:'Pro',stage:'Client',notes:[]});S.suppliers=S.suppliers.filter(x=>x.id<9700);S.suppliers.push({id:9701,name:'Fournisseur Démo',contacts:[]});S.adocs=(S.adocs||[]).filter(d=>!String(d.num).startsWith('SIDEMO'));S.adocs.push({id:97011,t:'F',sub:'std',num:'SIDEMO-0001',supRef:'FA-DEMO',sup:9701,date:new Date(),proj:'pjdemo',lines:[{name:'Câble électrique 100 m',qty:2,pu:80,rem:0,taux:20},{name:'Peinture blanche 10 L',qty:4,pu:45,rem:0,taux:20},{name:'Lames PVC clipsables 20 m²',qty:2,pu:380,rem:0,taux:20},{name:'Mitigeur lavabo',qty:2,pu:70,rem:0,taux:20}],rem:0,pays:[]});S.mproj=[{id:'pjdemo',name:'Chantier Exemple',client:9701,marge:10,statut:'cours',created:new Date().toISOString()}];PJV.cur=null;S.tab='proj'"""); pg.wait_for_timeout(500)
        st.append((shot('proj-1', '[data-pj="open"]', None), 'Achats → Projets : touchez un projet (ou « ➕ Nouveau projet »)'))
        E("PJV.cur='pjdemo';renderAdm()"); pg.wait_for_timeout(500)
        E("document.querySelector('[data-pj=\"lot\"]').scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('proj-2', '[data-pj="lot"]', None), 'Coût par poste : le plus cher en premier ; touchez un poste pour voir ou corriger ses lignes'))
        E("window.scrollTo(0,0);pjBillDlg(PJ('pjdemo'))"); pg.wait_for_timeout(400)
        st.append((shot('proj-3', '#pjbf button.pri', None), '« 🧾 Refacturer » : mois, client, marge, TVA → facture en brouillon'))
        E("close();PJV.cur=null;S.mproj=[];S.adocs=S.adocs.filter(d=>d.proj!=='pjdemo')")
        TASKS.append(('projets', 'Suivre un chantier et le refacturer', st))
        # SUPER PDP (connexion simulée, données fictives)
        st = []
        reset("""window.AO_PDP=window.AO_PDP||{async call(a){if(a==='status')return{ok:true,configured:false};return{ok:true}}};PDPS={st:{ok:true,configured:false},busy:false,msg:''};S.tab='efac'"""); pg.wait_for_timeout(500)
        E("document.getElementById('pdpbox').scrollIntoView({block:'start'})"); pg.wait_for_timeout(300)
        st.append((shot('pdp-1', '[data-pdp="save"]', None), 'Conformité & e-facturation : collez l\'identifiant et la clé secrète, puis « 🔗 Connecter SUPER PDP »'))
        E("PDPS.st={ok:true,configured:true,reachable:true,company:'SOCIÉTÉ EXEMPLE',env:'production'};S.soc.pdpOn=true;renderAdm();document.getElementById('pdpbox').scrollIntoView({block:'start'})"); pg.wait_for_timeout(300)
        st.append((shot('pdp-2', '[data-pdp="fetch"]', None), '« 📥 Récupérer les factures reçues » (ou automatique à l\'ouverture de la Comptabilité)'))
        E("PDPS.st=null;S.soc.pdpOn=false")
        TASKS.append(('superpdp', 'Recevoir les factures électroniques (SUPER PDP)', st))
        # Variantes (produits fictifs)
        st = []
        reset("""S.products=S.products.filter(p=>!String(p.ref).startsWith('DEMO-V'));[['DEMO-V1','Spot démo Ø 90 mm blanc 5 W 3000 K',14],['DEMO-V2','Spot démo Ø 90 mm blanc 5 W 4000 K',14],['DEMO-V3','Spot démo Ø 90 mm blanc 7 W 3000 K',16],['DEMO-V4','Spot démo Ø 90 mm blanc 7 W 4000 K',16]].forEach(([r,n,pr],i)=>S.products.push({id:99800+i,ref:r,name:n,cat:'Spots démo',cpath:['Spots démo'],cats:[],price:pr,cost:6,stock:8,min:1,sup:'Fournisseur Démo',web:true,aud:'all',url:'spot-demo-'+i,desc:'Spot de démonstration',mt:'',md:'',kw:'',alt:'',imgs:[],img:''}));S.tab='stock'"""); pg.wait_for_timeout(400)
        E("varOpen(99800)"); pg.wait_for_timeout(400)
        st.append((shot('var-1', '[data-vi="99801"]', None), 'Produits & stock → « 🔗 Variantes » : les modèles trouvés, références cochées'))
        st.append((shot('var-2', '[data-vact="go"]', None), '« Regrouper la sélection », puis « Confirmer »'))
        E("varMake(VARS.G[0].items,VARS.G[0].ks);close();pshOpen(99800,'var')"); pg.wait_for_timeout(400)
        st.append((shot('var-3', '[data-vout="99801"]', None), 'Fiche produit → onglet Variantes : valeurs, référence montrée en premier, Retirer'))
        E("close();S.space='shop';S.mode='shop';document.body.classList.remove('space-adm');render();location.hash='#produit-spot-demo-0'"); pg.wait_for_timeout(700)
        st.append((shot('var-4', '.bvar a:not(.on)', None), 'Boutique : le client choisit la couleur de lumière et la puissance, la référence suit'))
        E("location.hash='#gestion';S.products=S.products.filter(p=>!String(p.ref).startsWith('DEMO-V'));S.space='adm';S.mode='adm';document.body.classList.add('space-adm')"); pg.wait_for_timeout(300)
        TASKS.append(('variantes', 'Regrouper des références en variantes', st))
        # Pages légales et retours (données fictives)
        st = []
        reset("S.tab='soc'"); pg.wait_for_timeout(400)
        E("lgDlg()"); pg.wait_for_timeout(400)
        st.append((shot('lg-1', '#lg_mn', None), 'Réglages → « ⚖️ Pages légales » : médiateur, délai, adresse de retour ; Voir ou Modifier chaque page'))
        E("close();S.space='shop';S.mode='shop';document.body.classList.remove('space-adm');S.cart=[{pid:(S.products.find(p=>p.web)||S.products[0]).id,qty:1}];render();cartView()"); pg.wait_for_timeout(500)
        E("document.getElementById('cgvok')&&document.getElementById('cgvok').scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
        st.append((shot('lg-2', '#cgvok', None), 'Au panier : case « J\'accepte les CGV » obligatoire pour commander ou payer'))
        E("close();S.cart=[];S.space='adm';S.mode='adm';document.body.classList.add('space-adm')")
        TASKS.append(('legal', 'Compléter les pages légales (CGV, médiateur)', st))
        st = []
        reset("""cloud.client={name:'Paul Exemple',email:'paul@exemple.fr',role:'Client'};MYAC={clients:[{id:1,name:'Paul Exemple',type:'Particulier'}],orders:[{id:1205,date:new Date(Date.now()-5*864e5).toISOString(),status:'Livrée',lines:[{pid:1,qty:2,pu:20,name:'Spot démo 7 W 3000 K'},{pid:2,qty:1,pu:15,name:'Applique démo IP54'}]}],avoirs:[],quotes:[],tickets:[],pending:[],vdocs:[],soc:{email:'contact@exemple.fr'}};S.space='shop';S.mode='shop';document.body.classList.remove('space-adm');render()"""); pg.wait_for_timeout(400)
        E("open('<h2>Mon compte</h2><div class=\"tools acctabs\"><button class=\"chip on\">Commandes</button></div><div id=\"acpane\"></div>');acctTab('cmd')"); pg.wait_for_timeout(300)
        st.append((shot('ret-1', '[data-rret]', None), 'Le client : « Mon compte » → Commandes → « ↩ Retour »'))
        E("rretDlg('o:1205');document.querySelector('[data-rrc=\"0\"]').checked=true"); pg.wait_for_timeout(300)
        st.append((shot('ret-2', '#rretf button.pri', None), 'Il coche les produits, choisit le motif, ajoute une photo, puis « Envoyer la demande »'))
        E("""close();cloud.client=null;MYAC=null;S.space='adm';S.mode='adm';document.body.classList.add('space-adm');S.tickets=(S.tickets||[]).filter(t=>t.id!==9801);S.clients=S.clients.filter(c=>c.id!==9801);S.clients.push({id:9801,name:'Paul Exemple',email:'paul@exemple.fr',type:'Particulier',stage:'Client',notes:[]});S.orders=S.orders.filter(o=>o.id!==98011);S.orders.push({id:98011,client:9801,date:new Date(Date.now()-9*864e5),status:'Livrée',livAt:new Date(Date.now()-5*864e5).toISOString(),paid:true,web:true,lines:[{pid:(S.products[0]||{}).id,qty:2,pu:20}]});S.tickets.push({id:9801,client:9801,subject:'Retour · commande 98011',type:'Retour',prio:'Normale',status:'Ouvert',date:new Date(),order:98011,msgs:[{me:false,t:'Je change d’avis (rétractation)',d:new Date()}],ret:{src:'o:98011',lines:[{pid:(S.products[0]||{}).id,qty:1,pu:20,name:'Spot démo 7 W 3000 K',ref:'DEMO-1'}],motif:'Je change d’avis (rétractation)',msg:'Trop puissant pour la pièce',st:'Demandée',pro:false}});S.tab='ret';render();renderAdm()"""); pg.wait_for_timeout(600)
        st.append((shot('ret-3', '[data-ret="open"]', None), 'Vous : Ventes → Retours → touchez la demande'))
        E("retOpen(9801)"); pg.wait_for_timeout(300)
        st.append((shot('ret-4', '[data-ret="ok"]', None), 'Délai vérifié ; « ✅ Accepter le retour » envoie l\'adresse de retour au client'))
        E("const t=S.tickets.find(x=>x.id===9801);t.ret.st='Reçue';retOpen(9801)"); pg.wait_for_timeout(300)
        st.append((shot('ret-5', '[data-ret="av"]', None), 'Colis reçu et remis en stock : « 🧾 Préparer l\'avoir », déjà rempli'))
        E("close();S.tickets=S.tickets.filter(t=>t.id!==9801);S.orders=S.orders.filter(o=>o.id!==98011);S.clients=S.clients.filter(c=>c.id!==9801)")
        TASKS.append(('retours', 'Traiter un retour produit', st))
        # Commande rapide et Google Shopping (produits fictifs)
        st = []
        reset("""S.products=S.products.filter(p=>!String(p.ref).startsWith('DEMO-Q'));S.products.push({id:99901,ref:'DEMO-Q1',name:'Spot démo 7 W 4000 K',cat:'Spots démo',price:16.5,cost:6,stock:8,min:1,web:true,aud:'all',url:'spot-demo-q1',desc:'',mt:'',md:'',kw:'',alt:'',img:''},{id:99902,ref:'DEMO-Q2',name:'Hublot démo IP65',cat:'Spots démo',price:22,cost:9,stock:0,min:1,web:true,aud:'all',url:'hublot-demo-q2',desc:'',mt:'',md:'',kw:'',alt:'',img:''});S.space='shop';S.mode='shop';document.body.classList.remove('space-adm');render()"""); pg.wait_for_timeout(400)
        E("qoOpen({txt:'DEMO-Q1   12\\nDEMO-Q2   4\\nXX-000   2'})"); pg.wait_for_timeout(300)
        st.append((shot('qo-1', '#qot', None), '⚡ Commande rapide : collez la liste, référence puis quantité (ou un fichier Excel)'))
        E("QO.rows=qoParse(QO.txt);qoDraw()"); pg.wait_for_timeout(300)
        E("document.querySelector('[data-qo=\"add\"]').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
        st.append((shot('qo-2', '[data-qo="add"]', None), 'Produits et prix pro vérifiés, inconnus en rouge : « Tout ajouter au panier » ou « 💾 Enregistrer la liste »'))
        E("QOMEM.L=[{id:1,name:'Chantier Villeurbanne',lines:[{ref:'DEMO-Q1',qty:12},{ref:'DEMO-Q2',qty:4}],updated_at:new Date().toISOString()}];qoLists()"); pg.wait_for_timeout(400)
        st.append((shot('qo-3', '[data-qol="buy"]', None), '« Mon compte » → Listes de chantier : « Commander » remet toute la liste au panier'))
        E("close();QOMEM.L=[];S.products=S.products.filter(p=>!String(p.ref).startsWith('DEMO-Q'));S.space='adm';S.mode='adm';document.body.classList.add('space-adm')")
        TASKS.append(('commande-rapide', 'Commande rapide et listes de chantier (pros)', st))
        st = []
        reset("S.tab='seo';render()"); pg.wait_for_timeout(500)
        st.append((shot('gs-1', '[data-gs="copy"]', None), 'SEO & référencement → « 🛍 Google Shopping » : copiez l\'adresse du fichier'))
        E("gsHelp()"); pg.wait_for_timeout(300)
        st.append((shot('gs-2', None, 'Fermer'), 'Le parcours Merchant Center clic par clic (10 minutes, une seule fois)'))
        E("close()")
        TASKS.append(('google-shopping', 'Mettre les produits sur Google Shopping', st))
        print('erreurs page :', errs[:3])
        b.close()
    json.dump(TASKS, open(OUT + '/notice.json', 'w'), ensure_ascii=False, indent=1)
    print(len(TASKS), 'tâches,', sum(len(t[2]) for t in TASKS), 'vignettes')

main()

# Rubrique « Notice en images » de l'Aide, entre les repères <!--vg--> et <!--/vg--> (créés au premier passage)
import html as H
SRC = '/home/claude/suite/index.html'
h = open(SRC).read()
sec = ['<!--vg--><h2 id="h-images">Notice en images</h2>',
       '<p>Les principales tâches en captures d\'écran de l\'appli, format téléphone. Le rond orange <b>1</b> montre où toucher. Les captures sont refaites à chaque nouvelle fonction.</p>',
       '<div class="vg-list">']
for tid, titre, steps in TASKS:
    sec.append(f'<section class="vg-t" id="vg-{tid}"><h3>{H.escape(titre)}</h3><div class="vg-row">')
    for i, (src, cap) in enumerate(steps, 1):
        sec.append(f'<figure class="vg-f"><img src="{src}" alt="{H.escape(cap)}" loading="lazy" width="390" height="760"><figcaption><b>{i}.</b> {H.escape(cap)}</figcaption></figure>')
    sec.append('</div></section>')
sec.append('</div><!--/vg-->')
block = '\n '.join(sec)
if '<!--vg-->' in h:
    a = h.find('<!--vg-->'); z = h.find('<!--/vg-->') + len('<!--/vg-->'); h = h[:a] + block + h[z:]
else:
    h = h.replace('<h2 id="h-notice">', block + '\n\n <h2 id="h-notice">', 1)
    h = h.replace('<a href="#h-notice">Notice</a>', '<a href="#h-images">Notice en images</a><a href="#h-notice">Notice</a>', 1)
    h = h.replace('</head>', '<style>.vg-list{display:grid;gap:18px}.vg-t h3{margin:0 0 8px}.vg-row{display:flex;gap:12px;overflow-x:auto;padding:0 0 8px;scroll-snap-type:x mandatory}.vg-f{margin:0;flex:0 0 200px;scroll-snap-align:start}.vg-f img{width:200px;height:auto;border-radius:14px;border:1px solid var(--line);box-shadow:0 2px 8px #0001;display:block;background:#fff}.vg-f figcaption{font-size:13px;margin-top:6px;line-height:1.35}@media(min-width:900px){.vg-f{flex-basis:220px}.vg-f img{width:220px}}</style></head>', 1)
open(SRC, 'w').write(h)
print('rubrique Notice en images écrite')
