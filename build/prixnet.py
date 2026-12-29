"""Meilleur prix trouvé sur internet (Président seul) : encart de la fiche produit, colonne de Produits & stock, notice, FAQ.
   Aucun prix dans le code : tout vient de la table ao_prix_web (schema-v29). Appelé par build.py ; relançable sans risque.
   python3 build/prixnet.py index.html"""
import re,sys
JS=r'''/*PXWEB*/
/* Meilleur prix trouvé sur internet : table ao_prix_web, lecture réservée au Président (règle côté base) */
if(sb)window.AO_PX={async list(){let out=[];for(let i=0;i<20000;i+=1000){const {data,error}=await sb.from('ao_prix_web').select('pid,seller,price_ttc,url,sites,checked_at').order('pid').range(i,i+999);if(error)throw error;out=out.concat(data||[]);if(!data||data.length<1000)break}return out}};
const PXW={m:null,u:null,busy:false,err:0};
function pxOn(){try{const u=me();return!!(u&&u.role==='Gérant')}catch(e){return false}}
function pxDays(){let n=60;try{n=+localStorage.getItem('ao-px-jours')||60}catch(e){}return Math.min(365,Math.max(1,n))}
async function pxLoad(){if(PXW.busy||!pxOn()||!window.AO_PX||(PXW.m&&PXW.u===S.me)||Date.now()-PXW.err<30000)return;PXW.busy=true;const u=S.me;try{const L=await window.AO_PX.list();PXW.m=new Map(L.map(x=>[+x.pid,x]));PXW.u=u}catch(e){PXW.err=Date.now();console.warn('prix internet',e)}finally{PXW.busy=false}
 if(PXW.m&&pxOn()){pxFill();if(S.mode==='adm'&&S.tab==='stk'||document.querySelector('[data-pxc]'))pxFillCells()}}
function pxGet(p){return PXW.m&&PXW.u===S.me?PXW.m.get(+p.id):null}
function pxOld(x){return Date.now()-new Date(x.checked_at+'T12:00:00')>pxDays()*864e5}
function pxDate(x){return new Date(x.checked_at+'T12:00:00').toLocaleDateString('fr-FR')}
function pxIn(p){if(!PXW.m||PXW.u!==S.me)return'<span class="pxs">Prix internet : lecture…</span>';const x=pxGet(p);
 if(!x)return'<b class="pxt">Meilleur prix trouvé sur internet</b><span class="pxs">Aucun prix trouvé pour ce produit.</span>';
 const v=+x.price_ttc,ht=v/(1+TVA),c=+p.cost||0,mg=ht-c,mine=rmP(p)*(1+TVA),u=/^https:\/\//.test(x.url)?x.url:'';
 return`<b class="pxt">Meilleur prix trouvé sur internet</b><span class="pxp">${esc(x.seller)} : ${eur(v)} TTC</span>${u?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="Ouvre la page de ce vendeur dans un nouvel onglet">Voir l'offre ↗</a>`:''}
 <span class="pxs">${mine>v+.005?`Vous êtes ${eur(mine-v)} plus cher.`:'Vous n\'êtes pas plus cher.'}</span>
 <span class="pxs">${c>0?`Marge si vous vous alignez : <b${mg<0?' class="pxn"':''}>${eur(mg)} HT (${Math.round(mg/ht*100)} %)</b>`:'Prix d\'achat à renseigner pour voir la marge.'}</span>
 <span class="pxs">Relevé le ${pxDate(x)} sur ${x.sites} site${x.sites>1?'s':''}, hors livraison${pxOld(x)?' · <b>prix ancien, à revérifier</b>':''}.</span>`}
function pxBuy(p){if(!pxOn())return'';const c=+p.cost||0,v=+rmP(p)||0,m=v-c,rr=rmOf(p),v0=+p.price||0;return`<aside class="pxbox pxbuy" aria-label="Votre prix d'achat et votre marge, visibles par vous seul"><b class="pxt">Votre prix d'achat</b>${c>0?`<span class="pxp">${eur(c*(1+TVA))} TTC</span><span class="pxs">soit ${eur(c)} HT</span>${v>0?`<span class="pxs">${rr?'Marge après remise':'Votre marge actuelle'} : <b class="pxm${m<0?' pxn':''}">${eur(m)} HT · ${Math.round(m/v*100)} %</b></span>${rr?`<span class="pxs">Avant remise : ${eur(v0-c)} HT · ${Math.round((v0-c)/v0*100)} %</span>`:''}`:''}`:'<span class="pxs">À renseigner dans Gestion → Produits & stock.</span>'}<small>🔒 Visible par vous seul</small></aside>`}
function pxBox(p){if(!pxOn())return'';setTimeout(pxLoad,0);const x=pxGet(p);return`<aside class="pxbox${x&&pxOld(x)?' old':''}" data-pxb="${p.id}" aria-label="Meilleur prix trouvé sur internet, visible par vous seul">${pxIn(p)}<small>🔒 Visible par vous seul</small></aside>`}
function pxFill(){document.querySelectorAll('[data-pxb]').forEach(b=>{const p=P(+b.dataset.pxb);if(p)b.outerHTML=pxBox(p)})}
function pxCell(p){if(!PXW.m||PXW.u!==S.me)return'…';const x=pxGet(p);if(!x)return'<span class="est">—</span>';const v=+x.price_ttc,hi=rmP(p)*(1+TVA)>v+.005;return`<a href="${esc(/^https:\/\//.test(x.url)?x.url:'#')}" target="_blank" rel="noopener noreferrer" class="${pxOld(x)?'pxg':hi?'pxr':'pxk'}" title="${esc(x.seller)}, relevé le ${pxDate(x)}. Ouvre l'offre dans un nouvel onglet.">${eur(v)}</a><br><small class="est">${esc(x.seller)}</small>`}
function pxTd(p){if(!pxOn())return'';setTimeout(pxLoad,0);return`<td class="num" data-pxc="${p.id}">${pxCell(p)}</td>`}
function pxTh(){return pxOn()?`<th class="num" title="Meilleur prix TTC trouvé sur internet. Rouge : vous êtes plus cher. Gris : prix ancien. Visible par vous seul.">Prix internet</th>`:''}
function pxFillCells(){document.querySelectorAll('[data-pxc]').forEach(d=>{const p=P(+d.dataset.pxc);if(p)d.innerHTML=pxCell(p)})}
function pxBar(){return pxOn()?`<p class="est" style="margin:6px 0 10px">Prix internet : passe en gris après <input id="pxj" class="inl" type="number" min="1" max="365" value="${pxDays()}" style="width:70px" aria-label="Nombre de jours avant qu'un prix internet passe en gris"> jours</p>`:''}
document.addEventListener('change',e=>{if(!e.target||e.target.id!=='pxj')return;const n=Math.min(365,Math.max(1,Math.round(+e.target.value)||60));e.target.value=n;try{localStorage.setItem('ao-px-jours',n)}catch(x){}pxFillCells();toast('Prix internet : gris après '+n+' jours')});
/*/PXWEB*/
'''
SES='''/*PXSES*/;if(session)setTimeout(async()=>{try{const r=await sb.from('ao_members').select('role,active').eq('user_id',session.user.id).maybeSingle();if(!r.error&&r.data&&r.data.active&&r.data.role==='Gérant'&&!cloud.member&&!S.me&&S.mode==='shop')await afterSignIn(session)}catch(e){console.warn('reprise de session',e)}},400)/*/PXSES*/'''
CSS='''<style id="pxcss">.pxbox{display:grid;gap:4px;margin:16px 0;padding:14px 16px;border:2px solid #C62828;border-radius:12px;background:#FFF7F6;color:#3a2a26;font-size:15px;line-height:1.45}.pxbox .pxt{font-size:15px}.pxbox .pxp{color:#C62828;font-weight:800;font-size:22px;line-height:1.25}.pxbox a{color:#8E1B1B;font-weight:700;justify-self:start;min-height:44px;display:inline-flex;align-items:center}.pxbuy{border-color:#1557B0;background:#F3F8FF}.pxbox.pxbuy .pxp{color:#1557B0}.pxbox .pxm{font-size:18px;color:#1557B0}.pxbuy+.pxbox{margin-top:0}.pxbox .pxn,.pxbox .pxm.pxn{color:#C62828}.pxbox small{color:#6b5b55}.pxbox.old{border-color:#9a938c;background:#f3f1ee}.pxbox.old .pxp,.pxg{color:#77706a}.pxr{color:#C62828;font-weight:800}.pxk{color:var(--ok);font-weight:700}</style>
'''
def fig(n,f,t):return f'<figure class="vg-f"><img src="img/notice/{f}" alt="{t}" loading="lazy" width="390" height="760"><figcaption><b>{n}.</b> {t}</figcaption></figure>'
AIDE='''<!--PX-AIDE--><h2 id="h-pxweb">Prix d'achat, marge et meilleur prix internet (Président seul)</h2>
 <p>Sur chaque fiche produit de la boutique, un encart <b>bleu</b> vous montre votre prix d'achat TTC et votre marge actuelle, en euros et en pourcentage. Juste en dessous, un encart <b>rouge</b> vous montre le vendeur le moins cher trouvé sur internet et son prix. <b>Vous seul les voyez</b> : ni les clients, ni le reste de l'équipe.</p>
 <ol class="steps">
  <li>Connectez-vous avec votre compte Président, puis touchez <span class="kbd">Voir la boutique</span>.</li>
  <li>Ouvrez un produit : les encarts sont sous le prix. En bleu : votre achat et votre marge. En rouge : le vendeur le moins cher et son prix TTC.</li>
  <li>Touchez <span class="kbd">Voir l'offre</span> pour vérifier sur le site du vendeur (nouvel onglet).</li>
  <li>Lisez <b>Marge si vous vous alignez</b> : ce qu'il vous resterait en vendant au même prix, avant livraison et frais.</li>
  <li>Pour comparer en liste : <span class="kbd">Gestion</span> → <span class="kbd">Produits & stock</span>, colonne <b>Prix internet</b> (TTC). Rouge : vous êtes plus cher. Vert : vous ne l'êtes pas. Gris : prix ancien.</li>
  <li>Le délai avant le gris (60 jours) se change juste au-dessus du tableau. Ce réglage vaut pour l'appareil utilisé.</li>
 </ol>
 <div class="vg-row">'''+fig(1,'px-1.jpg','Boutique : achat et marge en bleu, prix internet en rouge')+fig(2,'px-2.jpg','Gestion : la colonne « Prix internet »')+'''</div><!--/PX-AIDE-->
'''
FAQ=''' <!--PX-FAQ--><details><summary>Comment est calculée la marge de l'encart bleu ?</summary><p>Prix de vente HT moins prix d'achat HT, puis divisé par le prix de vente HT pour le pourcentage : c'est le même calcul que la colonne Marge de Produits & stock. Elle est en HT, car la TVA n'est pas un gain. La livraison, les frais de paiement et l'éco-participation ne sont pas comptés.</p></details>
 <details><summary>Je suis Président et je ne vois pas l'encart : que faire ?</summary><p>Vérifiez que votre nom s'affiche en haut de la boutique. Sinon, touchez « Se connecter » (la connexion se coupe après 30 minutes sans activité). Les pages du catalogue ouvertes depuis Google n'ont pas de connexion : touchez « Voir dans la boutique ».</p></details>
<details><summary>Qui voit le meilleur prix trouvé sur internet ?</summary><p>Le Président seulement. La base refuse la lecture de ces prix à tous les autres comptes, clients et équipe compris.</p></details>
 <details><summary>Les prix internet se mettent-ils à jour tout seuls ?</summary><p>Non, pas pour le moment. Chaque prix porte sa date de relevé, et passe en gris quand il est ancien. Demandez à Claude un nouveau relevé quand vous en avez besoin.</p></details>
 <details><summary>Est-ce vraiment le prix le plus bas du web ?</summary><p>C'est le plus bas trouvé sur les sites comparés (le nom du vendeur est dans l'encart), pour la même référence fabricant, hors livraison. Vérifiez avec « Voir l'offre » avant de changer un prix.</p></details>
 <details><summary>Pourquoi certains produits affichent « Aucun prix trouvé » ?</summary><p>La référence n'était pas en vente sur les sites comparés, ou la comparaison n'était pas sûre : par exemple un lot chez l'un et une pièce à l'unité chez l'autre. Ces cas sont écartés pour ne pas vous induire en erreur.</p></details><!--/PX-FAQ-->
'''
def one(h,a,b):
    assert h.count(a)==1,(h.count(a),a[:80]);return h.replace(a,b)
def apply(h):
    h=re.sub(r'/\*PXWEB\*/.*?/\*/PXWEB\*/\n','',h,flags=re.S);h=re.sub(r'<style id="pxcss">.*?</style>\n','',h,flags=re.S)
    for t in('AIDE','FAQ'):h=re.sub(r' ?<!--PX-%s-->.*?<!--/PX-%s-->\n'%(t,t),'',h,flags=re.S)
    for x in("${pxBuy(p)}","${pxBox(p)}","${pxTd(p)}","${pxTh()}","${pxBar()}"):h=h.replace(x,'')
    a='/* Notes de la gestion : Équipe et Perso';h=one(h,a,JS+a)
    a='\n <div class="bach"><label><span>Quantité';h=one(h,a,'${pxBuy(p)}${pxBox(p)}'+a)
    a='<th class="num">Vente HT</th><th class="num mg">Marge</th><th class="num">Stock</th></tr></thead><tbody>${l.slice(pg*PPG';h=one(h,a,a.replace('Vente HT</th>','Vente HT</th>${pxTh()}'))
    a='data-act="pprice" data-v="${p.id}" aria-label="Prix de vente"></td>';h=one(h,a,a+'${pxTd(p)}')
    h=h.replace("s:['#h-fiche','#h-pxweb','#h-envente'","s:['#h-fiche','#h-envente'");a="stock:{t:'Produits & stock',s:['#h-fiche',";h=one(h,a,a+"'#h-pxweb',")
    # La boutique reprend la session du Président après un rechargement (avant : seulement depuis #gestion)
    h=re.sub(r"/\*PXSES\*/.*?/\*/PXSES\*/","",h,flags=re.S);a="\n render();loadPublic()}\n/* Paiement par carte (Stripe, fonction ao-pay) */"
    h=one(h,a,a.replace("loadPublic()}","loadPublic()"+SES+"}"))
    a='${pager}<div class="scroll"><table class="stack"><thead><tr>${w?`<th><input type="checkbox" data-psa';h=one(h,a,'${pxBar()}'+a)
    h=h.replace('</head>',CSS+'</head>',1)
    a='<h2 id="h-2fa">';h=one(h,a,AIDE+' '+a) if ' '+a not in h else one(h,' '+a,' '+AIDE+' '+a)
    if '#h-pxweb"' not in h:h=h.replace('<a href="#h-2fa">','<a href="#h-pxweb">Prix internet</a><a href="#h-2fa">',1)
    a=' <details><summary>Comment activer la double authentification ?';h=one(h,a,FAQ+a)
    return h
if __name__=='__main__':
    s=open(sys.argv[1]).read();open(sys.argv[1],'w').write(apply(s))
