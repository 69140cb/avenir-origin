"""Remises (rayon, fournisseur, produit) et minimums de commande par fournisseur : réglages dans Gestion, prix barré en boutique,
   panier, commande, notice et FAQ. Aucun prix d'achat n'est publié. Appelé par build.py après prixnet ; relançable sans risque.
   python3 build/remise.py index.html"""
import re,sys
JS=r'''/*REMISE*/
/* ===== Remises et minimums de commande par fournisseur (29/12/2026) =====
   S.mrem : [{id,t:'cat'|'sup'|'prod',k,pct,debut,fin,on,since}]. Le prix d'origine de la fiche n'est jamais modifié.
   Catalogue public : p.rem=[[%,début,fin,prix de référence HT]] (remises sous le prix d'achat déjà écartées), p.mf = fournisseur à minimum (produit sans stock), _vit._frn = seuils. */
function rmL(){return Array.isArray(S.mrem)?S.mrem:(S.mrem=[])}
function rmDay(d){return(d?new Date(d):new Date()).toLocaleDateString('sv-SE',{timeZone:'Europe/Paris'})}
function rmMinus(d,n){const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()-n);return x.toISOString().slice(0,10)}
function rmHit(r,p){return r.t==='sup'?p.sup===r.k:r.t==='prod'?String(p.id)===String(r.k):inCat(p,r.k)}
function rmStart(r){const s=r.since||rmDay();return r.debut&&r.debut>s?r.debut:s}
/* Prix de référence barré : le plus bas pratiqué dans les 30 jours avant le début de la remise (p.ph = anciens prix datés) */
function rmBase(p,r){const d0=rmMinus(rmStart(r),30);let b=+p.price||0;(p.ph||[]).forEach(([d,v])=>{if(d>=d0&&+v>0&&+v<b)b=+v});return b}
function rmTest(p,r){const c=+p.cost||0,b=rmBase(p,r),n=r2(b*(1-r.pct/100));return{b,n,ko:!(c>0)?'nocost':n<c-.0049?'perte':n>=(+p.price||0)?'nul':''}}
function rmPub(p,day){const d=day||rmDay();return rmL().filter(r=>r.on&&+r.pct>0&&(!r.fin||r.fin>=d)&&rmHit(r,p)).map(r=>{const t=rmTest(p,r);return t.ko?null:[+r.pct,r.debut||'',r.fin||'',t.b]}).filter(Boolean)}
/* Remise applicable à un produit un jour donné : la plus forte, sans cumul (ni entre elles, ni avec la remise pro) */
function rmOf(p,day){if(!p||p.svc)return null;const L=p.rem||(isTeamU()&&S.mrem&&S.mrem.length?rmPub(p,day):null);if(!L||!L.length)return null;const d=day||rmDay();let o=null;
 L.forEach(([pct,a,z,b])=>{if((a&&d<a)||(z&&d>z))return;const net=r2(b*(1-pct/100));if(net<p.price-.004&&(!o||net<o.net))o={pct,old:b,net,fin:z}});return o}
function rmP(p){const r=rmOf(p);return r?r.net:(p?p.price:0)}
/* Prix d'une ligne de commande : meilleure des deux remises (pro ou promo), puis code, jamais sous le prix d'achat */
function rmUnit(p,k,kc,day){const a=+p.price||0,r=rmOf(p,day),u=r2(Math.min(r2(a*(k||1)),r?r.net:Infinity)*(kc||1)),c=+p.cost||0;return Math.max(u,c>0?Math.min(a,Math.ceil(c*100-1e-6)/100):0)}
function rmPc(n){return String(Math.round(n*10)/10).replace('.',',')}
function rmTag(p){const r=rmOf(p);return r?`<span class="rmt">−${rmPc(r.pct)} %</span>`:''}
function rmPx(p){const r=rmOf(p);if(!r)return`${eur(p.price*(1+TVA))} <span>TTC</span>`;return`<s class="rmo" aria-label="Ancien prix">${eur(r.old*(1+TVA))}</s><em class="rmn">${eur(r.net*(1+TVA))}</em> <span>TTC</span>`}
function rmFiche(p){const r=rmOf(p);if(!r)return`<b>${eur(p.price*(1+TVA))}</b> TTC<br><span style="font-size:16px">${eur(p.price)} HT</span>`;const a=r2(r.old*(1+TVA)),b=r2(r.net*(1+TVA));
 return`<span class="rmt big">−${rmPc(r.pct)} %</span> <s class="rmo" aria-label="Ancien prix">${eur(a)}</s> <b class="rmn">${eur(b)}</b> TTC<br><span style="font-size:16px">${eur(r.net)} HT · <strong>vous économisez ${eur(r2(a-b))}</strong></span>`}
/* --- Minimums de commande par fournisseur (réglages : fournisseur.cmd={on,base:'achat'|'client',min,franco,maj,av}) --- */
function rmRatio(name){const L=S.products.filter(p=>p.web===true&&p.sup===name&&+p.cost>0&&+p.price>0).map(p=>p.cost/p.price).sort((a,b)=>a-b);return L.length?Math.min(1,L[Math.floor(L.length*.1)]):0}
function rmSeuils(s){const c=s.cmd||{},q=c.base==='client'?1:rmRatio(s.name),f=v=>q>0?Math.ceil(r2((+v||0)/q)-1e-6):Math.ceil(+v||0);return{min:f(c.min),franco:f(c.franco),maj:Math.max(0,+c.maj||0)}}
function rmFrn(){return(S.suppliers||[]).filter(s=>s.cmd&&s.cmd.on).map(s=>Object.assign({id:s.id,nom:s.name},rmSeuils(s)))}
function rmMf(p){if(p.svc||+p.stock>0)return 0;const s=(S.suppliers||[]).find(x=>x.name===p.sup&&x.cmd&&x.cmd.on);return s?s.id:0}
function rmPubX(p){const o={},r=rmPub(p),m=rmMf(p);if(r.length)o.rem=r;if(m)o.mf=m;return o}
/* Livraison d'une liste [{pid,qty,pu}] : fournisseur à minimum d'abord (bloqué sous le minimum, majoration, puis franco), sinon règle générale */
function rmPort(lines){const T=isTeamU(),F=T?rmFrn():((S.vit||{})._frn||[]),G=new Map();let tot=0;(lines||[]).forEach(l=>{const p=P(l.pid);if(!p||p.svc)return;const v=l.qty*l.pu;tot+=v;const m=T?rmMf(p):p.mf,f=m&&F.find(x=>x.id===m);if(f)G.set(m,{f,v:(G.has(m)?G.get(m).v:0)+v})});
 if(!G.size)return{port:portOf(tot),grp:[],manque:[]};const grp=[...G.values()].map(x=>({nom:x.f.nom,v:r2(x.v),min:x.f.min,franco:x.f.franco,maj:x.f.maj}));
 return{port:r2(grp.reduce((s,g)=>s+(g.v>=g.franco-.004?0:g.maj),0)),grp,manque:grp.filter(g=>g.v<g.min-.004)}}
function rmCart(){return rmPort((S.cart||[]).map(l=>({pid:l.pid,qty:l.qty,pu:rmP(P(l.pid))})))}
function rmPortLab(){const c=rmCart(),pt=c.port;if(!pt)return' <small class="est">offerts</small>';const g=c.grp.filter(x=>x.maj>0&&x.v<x.franco);return` <small class="est">(offerts dès ${g.length?eur(g[0].franco)+' HT de produits '+esc(g[0].nom):eur(+portCfg().franco)+' HT'})</small>`}
{const _cv=cartView;cartView=function(){const r=_cv.apply(this,arguments);try{if(!S.cart.length)return r;const c=rmCart(),L=document.querySelector('#dlg .lines');if(!L||!c.grp.length)return r;
 L.insertAdjacentHTML('afterend',`<div id="frnMsg" role="status">${c.grp.map(g=>g.v<g.min-.004?`<p class="frn ko"><b>Il manque ${eur(r2((g.min-g.v)*(1+TVA)))} TTC pour commander.</b><br>Produits ${esc(g.nom)} : minimum ${eur(r2(g.min*(1+TVA)))} TTC (${eur(g.min)} HT), votre panier est à ${eur(r2(g.v*(1+TVA)))}.</p>`:g.v<g.franco-.004?`<p class="frn">Plus que <b>${eur(r2((g.franco-g.v)*(1+TVA)))} TTC</b> de produits ${esc(g.nom)} pour la livraison offerte.</p>`:`<p class="frn ok">Livraison offerte : seuil atteint sur les produits ${esc(g.nom)}.</p>`).join('')}</div>`);
 if(c.manque.length)document.querySelectorAll('#co button.pri,#payCard').forEach(b=>{b.disabled=true;b.title='Le minimum de commande n\'est pas atteint'})}catch(e){console.warn('minimum fournisseur',e)}return r}}
function rmBlock(e){const c=rmCart();if(!c.manque.length)return false;if(e&&e.preventDefault)e.preventDefault();toast('Minimum de commande '+c.manque[0].nom+' non atteint');return true}
/* --- Gestion : Produits & stock → Remises & minimums --- */
function rmMed(L){if(!L.length)return null;const a=[...L].sort((x,y)=>x-y),n=a.length;return n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2}
function rmSim(r){const A=S.products.filter(p=>p.web===true&&!p.svc&&rmHit(r,p)),ok=[],ko=[];A.forEach(p=>{const t=rmTest(p,r);t.ko?ko.push([p,t.ko]):ok.push([p,t.n])});const m=(p,v)=>(v-p.cost)/v*100;
 const av=Math.min(...[...new Set(A.map(p=>p.sup))].map(n=>{const s=(S.suppliers||[]).find(x=>x.name===n);return s&&s.cmd&&+s.cmd.av>0?+s.cmd.av:Infinity}));
 return{n:A.length,ok:ok.length,ko,m0:rmMed(ok.filter(([p])=>p.price>0).map(([p])=>m(p,p.price))),m1:rmMed(ok.filter(x=>x[1]>0).map(([p,v])=>m(p,v))),av:r.pct>av?av:0}}
function rmMar(){return!!rightOf('marge')}
function rmSimH(r){if(!r.k||!(+r.pct>0))return'<span class="est">Choisissez une cible et un pourcentage : le résultat s\'affiche ici.</span>';const s=rmSim(r),pe=s.ko.filter(x=>x[1]==='perte'),nc=s.ko.filter(x=>x[1]==='nocost');
 return`<b>${s.ok.toLocaleString('fr-FR')} produit${s.ok>1?'s':''} en vente</b> avec la remise${rmMar()&&s.m0!=null?` · marge médiane ${Math.round(s.m0)} % → <b>${Math.round(s.m1)} %</b>`:''}${pe.length?`<br><span class="rmk">🛡 ${pe.length} produit${pe.length>1?'s gardent leur':' garde son'} prix normal : la remise passerait sous le prix d'achat (${pe.slice(0,4).map(x=>esc(x[0].ref)).join(', ')}${pe.length>4?'…':''}).</span>`:''}${nc.length?`<br><span class="rmk">${nc.length} sans prix d'achat : pas de remise.</span>`:''}${s.av?`<br><span class="rmk">⚠️ Plus de ${rmPc(s.av)} % : au-delà de votre seuil d'alerte fournisseur.</span>`:''}`}
function rmNom(r){return r.t==='prod'?((P(+r.k)||{}).name||'Produit supprimé'):r.k}
function rmEtat(r){const d=rmDay();return!r.on?['En pause','var(--muted)']:r.fin&&d>r.fin?['Terminée','var(--muted)']:r.debut&&d<r.debut?['Programmée','#b7791f']:['Active','var(--ok)']}
function rmFr(d){return d?d.split('-').reverse().join('/'):''}
function rmView(){const w=rightOf('stock')==='w',L=rmL(),F=(S.suppliers||[]).filter(s=>s.cmd);
 return`<div class="tools"><button data-rm="back" title="Revient à la liste des produits">‹ Produits & stock</button></div><h2>🏷 Remises & minimums</h2>
 <p class="sub">Le prix d'origine est barré en boutique, avec le nouveau prix et le pourcentage. Aucune remise ne peut passer sous votre prix d'achat. Si deux remises visent le même produit, la plus forte s'applique, sans cumul.</p>
 ${w?'<div class="tools"><button class="pri" data-rm="new" title="Crée une remise sur un rayon, un fournisseur ou un produit ; elle arrive en pause">+ Nouvelle remise</button></div>':''}
 <div class="rml">${L.length?L.map((r,i)=>{const[e,c]=rmEtat(r);return`<div class="box rmc"><div class="rmh"><span><small>${{cat:'Rayon',sup:'Fournisseur',prod:'Produit'}[r.t]}</small><b>${esc(rmNom(r))}</b></span><strong class="rmn">−${rmPc(+r.pct)} %</strong></div><p><b style="color:${c}">${e}</b>${r.debut||r.fin?` · ${r.debut?'du '+rmFr(r.debut):''}${r.fin?' au '+rmFr(r.fin):''}`:' · sans date de fin'}</p><p>${rmSimH(r)}</p>${w?`<div class="row" style="flex-wrap:wrap"><button class="${r.on?'':'pri'}" data-rm="tog" data-v="${i}" title="${r.on?'Arrête la remise : les prix normaux reviennent en boutique':'Affiche la remise en boutique'}">${r.on?'Mettre en pause':'Allumer'}</button><button data-rm="edit" data-v="${i}" title="Change la cible, le pourcentage ou les dates">Modifier</button><button data-rm="del" data-v="${i}" title="Supprime la remise (deuxième clic pour confirmer)" style="color:var(--bad)">Supprimer</button></div>`:''}</div>`}).join(''):'<div class="box"><p>Aucune remise pour le moment.</p></div>'}</div>
 <h2 style="margin-top:28px">Minimums de commande par fournisseur</h2><p class="sub">Pour les produits que vous n'avez pas en stock : commande bloquée sous le minimum, supplément en dessous du franco, puis livraison offerte.</p>
 ${w?'<div class="tools"><button data-rm="fnew" title="Règle un minimum de commande pour un autre fournisseur">+ Ajouter un fournisseur</button></div>':''}
 <div class="rml">${F.length?F.map(s=>{const c=s.cmd,q=rmSeuils(s);return`<div class="box rmc"><div class="rmh"><span><small>Fournisseur</small><b>${esc(s.name)}</b></span><b style="color:${c.on?'var(--ok)':'var(--muted)'}">${c.on?'Actif':'En pause'}</b></div><p>Minimum ${eur(+c.min||0)} HT · supplément ${eur(+c.maj||0)} HT · franco dès ${eur(+c.franco||0)} HT<br><span class="est">Montants comptés sur ${c.base==='client'?'le prix payé par le client':'votre prix d\'achat'}</span></p><p><b>Le client voit :</b> minimum ${eur(q.min)} HT (${eur(r2(q.min*(1+TVA)))} TTC), livraison offerte dès ${eur(q.franco)} HT (${eur(r2(q.franco*(1+TVA)))} TTC)</p>${w?`<div class="row" style="flex-wrap:wrap"><button data-rm="ftog" data-v="${s.id}" title="${c.on?'Suspend le minimum : la règle de livraison générale s\'applique':'Applique ce minimum dans le panier'}">${c.on?'Mettre en pause':'Allumer'}</button><button data-rm="fedit" data-v="${s.id}" title="Change les montants et le mode de calcul">Modifier</button></div>`:''}</div>`}).join(''):'<div class="box"><p>Aucun minimum réglé.</p></div>'}</div>`}
function rmOpts(t,k){const L=t==='sup'?[...new Set(S.products.filter(p=>p.web).map(p=>p.sup).filter(Boolean))]:[...new Set(S.products.filter(p=>p.web).flatMap(p=>p.cpath&&p.cpath.length?p.cpath:[p.cat]))].filter(Boolean);const F=t==='cat'?new Set(S.products.filter(p=>p.web).map(famOf)):null;L.sort((a,b)=>(F?(F.has(b)-F.has(a)):0)||a.localeCompare(b,'fr'));return'<option value="">Choisir…</option>'+L.map(x=>`<option value="${esc(x)}" ${x===k?'selected':''}>${F&&!F.has(x)?'– ':''}${esc(x)}</option>`).join('')}
function rmCible(t,k){return t==='prod'?`<label for="rm_k">Référence du produit</label><input id="rm_k" value="${esc((P(+k)||{}).ref||'')}" placeholder="ex. MI-7770B" autocomplete="off" title="Référence exacte du produit, comme dans Produits & stock">`:`<label for="rm_k">${t==='sup'?'Fournisseur':'Rayon ou sous-rayon'}</label><select id="rm_k" title="${t==='sup'?'Tous les produits en vente de ce fournisseur':'Tous les produits en vente de ce rayon'}">${rmOpts(t,k)}</select>`}
function rmEdit(i){const r=i==null?{t:'cat',k:'',pct:'',debut:'',fin:''}:rmL()[i];open(`<h2>${i==null?'Nouvelle remise':'Modifier la remise'}</h2><div id="rmf" data-v="${i==null?'':i}">
 <div class="fld"><label for="rm_t">La remise porte sur</label><select id="rm_t" title="Un rayon entier, tous les produits d'un fournisseur, ou un seul produit">${[['cat','Un rayon'],['sup','Un fournisseur'],['prod','Un produit']].map(([a,b])=>`<option value="${a}" ${r.t===a?'selected':''}>${b}</option>`).join('')}</select></div>
 <div class="fld" id="rm_c">${rmCible(r.t,r.k)}</div>
 <div class="fld"><label for="rm_p">Remise (%)</label><input id="rm_p" type="number" inputmode="decimal" min="1" max="90" step="0.5" value="${esc(String(r.pct))}" title="Pourcentage retiré du prix d'origine"></div>
 <div class="row" style="gap:10px;flex-wrap:wrap"><div class="fld" style="flex:1;min-width:140px"><label for="rm_d">Début (facultatif)</label><input id="rm_d" type="date" value="${esc(r.debut||'')}" title="Vide : dès que vous l'allumez"></div><div class="fld" style="flex:1;min-width:140px"><label for="rm_f">Fin (facultatif)</label><input id="rm_f" type="date" value="${esc(r.fin||'')}" title="Dernier jour inclus. Vide : jusqu'à ce que vous l'arrêtiez"></div></div>
 <div class="box" id="rm_s" role="status">${rmSimH(r)}</div>
 <div class="row" style="flex-wrap:wrap;margin-top:12px"><button class="pri" data-rm="save" title="Enregistre la remise${i==null?' en pause':''}">Enregistrer</button><button data-act="close" title="Ferme sans enregistrer">Annuler</button></div>${i==null?'<p class="est">Elle sera enregistrée en pause : rien ne change en boutique avant « Allumer ».</p>':''}</div>`)}
function rmRead(){const v=x=>($('#'+x)||{value:''}).value.trim(),t=v('rm_t');let k=v('rm_k');if(t==='prod'){const p=S.products.find(x=>norm(x.ref)===norm(k)&&k);k=p?String(p.id):''}return{t,k,pct:Math.round((parseFloat(v('rm_p').replace(',','.'))||0)*10)/10,debut:v('rm_d'),fin:v('rm_f')}}
function rmFedit(id){const s=(S.suppliers||[]).find(x=>x.id===id)||null,c=(s&&s.cmd)||{base:'achat',min:80,franco:150,maj:6,av:''},L=(S.suppliers||[]).filter(x=>!x.cmd&&S.products.some(p=>p.sup===x.name));
 open(`<h2>Minimum de commande${s?' · '+esc(s.name):''}</h2><div id="rmff" data-v="${s?s.id:''}">${s?'':`<div class="fld"><label for="rf_s">Fournisseur</label><select id="rf_s" title="Fournisseurs qui ont des produits dans l'appli">${L.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div>`}
 <div class="fld"><label for="rf_b">Les montants comptent</label><select id="rf_b" title="Votre prix d'achat : vous protège du minimum du fournisseur. Prix du client : seuils plus bas pour lui, le risque est pour vous"><option value="achat" ${c.base!=='client'?'selected':''}>Mon achat chez le fournisseur</option><option value="client" ${c.base==='client'?'selected':''}>Le prix payé par le client</option></select></div>
 <div class="fld"><label for="rf_m">Minimum de commande (€ HT)</label><input id="rf_m" type="number" inputmode="decimal" min="0" step="1" value="${+c.min||0}" title="En dessous, le client ne peut pas valider sa commande"></div>
 <div class="fld"><label for="rf_j">Supplément sous le franco (€ HT)</label><input id="rf_j" type="number" inputmode="decimal" min="0" step="0.5" value="${+c.maj||0}" title="Ajouté une seule fois à la commande, à la place des frais de livraison habituels"></div>
 <div class="fld"><label for="rf_f">Franco de port dès (€ HT)</label><input id="rf_f" type="number" inputmode="decimal" min="0" step="1" value="${+c.franco||0}" title="À partir de ce montant, aucun frais pour le client"></div>
 <div class="fld"><label for="rf_a">M'avertir si une remise dépasse (%)</label><input id="rf_a" type="number" inputmode="decimal" min="0" max="90" step="1" value="${c.av||''}" title="Simple alerte dans vos remises, sans blocage. Vide : pas d'alerte" placeholder="ex. 10"></div>
 <div class="row" style="flex-wrap:wrap"><button class="pri" data-rm="fsave" title="Enregistre ces montants">Enregistrer</button><button data-act="close" title="Ferme sans enregistrer">Annuler</button></div></div>`)}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-rm]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();const a=b.dataset.rm,i=b.dataset.v===''||b.dataset.v==null?null:+b.dataset.v,L=rmL(),fin=m=>{(typeof saveSoon==='function')&&saveSoon();renderAdm();if(m)toast(m)};
 if(a==='open'){close();S.tab='stock';S.rmv=true;renderAdm();return window.scrollTo(0,0)}if(a==='back'){S.rmv=false;return renderAdm()}
 if(rightOf('stock')!=='w')return toast('Votre rôle ne permet pas de modifier les remises');
 if(a==='new')return rmEdit(null);if(a==='edit')return rmEdit(i);if(a==='fnew')return rmFedit(null);if(a==='fedit')return rmFedit(i);
 if(a==='tog'){const r=L[i];r.on=!r.on;if(r.on)r.since=rmDay();return fin(r.on?'Remise allumée : visible en boutique dans quelques secondes':'Remise en pause : prix normaux')}
 if(a==='del'){if(b.dataset.ok!=='1'){b.dataset.ok='1';b.textContent='Sûr ? Supprimer';return}L.splice(i,1);return fin('Remise supprimée')}
 if(a==='save'){const r=rmRead();if(!r.k)return toast(r.t==='prod'?'Référence introuvable':'Choisissez une cible');if(!(r.pct>=1&&r.pct<=90))return toast('Remise entre 1 et 90 %');if(r.debut&&r.fin&&r.fin<r.debut)return toast('La fin est avant le début');const j=$('#rmf').dataset.v;if(j!=='')Object.assign(L[+j],r);else L.push(Object.assign({id:Math.max(0,...L.map(x=>+x.id||0))+1,on:false},r));close();return fin(j!==''?'Remise modifiée':'Remise enregistrée, en pause')}
 if(a==='ftog'){const s=S.suppliers.find(x=>x.id===i);s.cmd.on=!s.cmd.on;return fin(s.cmd.on?'Minimum actif dans le panier':'Minimum en pause')}
 if(a==='fsave'){const d=$('#rmff').dataset.v,s=S.suppliers.find(x=>x.id===+(d||($('#rf_s')||{}).value));if(!s)return toast('Choisissez un fournisseur');const n=x=>Math.max(0,r2(parseFloat(String($('#'+x).value).replace(',','.'))||0)),c={on:s.cmd?s.cmd.on:true,base:$('#rf_b').value,min:n('rf_m'),maj:n('rf_j'),franco:n('rf_f'),av:n('rf_a')};if(c.franco<c.min)return toast('Le franco doit être au moins égal au minimum');s.cmd=c;close();return fin('Minimum '+s.name+' enregistré')}},true);
['input','change'].forEach(ev=>document.addEventListener(ev,e=>{const f=e.target.closest&&e.target.closest('#rmf');if(!f)return;if(e.target.id==='rm_t'){if(ev==='input')return;$('#rm_c').innerHTML=rmCible(e.target.value,'')}$('#rm_s').innerHTML=rmSimH(rmRead())},true));
{const _st=stock;stock=function(){return S.rmv?rmView():_st.apply(this,arguments)}}
{const _sf=supFiche;supFiche=function(id){const r=_sf.apply(this,arguments);try{const s=S.suppliers.find(x=>x.id===id);if(s&&rightOf('stock')&&!$('#dlg [data-rm="open"]'))$('#dlg').insertAdjacentHTML('beforeend',`<div class="box" style="margin-top:14px"><h3 style="margin:0 0 6px">Minimum de commande et remises</h3><p class="sub" style="margin:0 0 8px">${s.cmd?`Minimum ${eur(+s.cmd.min||0)} HT · +${eur(+s.cmd.maj||0)} HT · franco dès ${eur(+s.cmd.franco||0)} HT${s.cmd.on?'':' (en pause)'}`:'Aucun minimum réglé.'}</p><button data-rm="open" title="Ouvre la page Remises & minimums">Régler</button></div>`)}catch(e){}return r}}
/* Historique des prix : l'ancien prix est gardé avec sa date (un seul par jour) pour le prix barré */
function rmHist(p,b0){try{const o=+JSON.parse(b0).price;if(!(o>0)||o===+p.price)return;const h=Array.isArray(p.ph)?p.ph:[],d=rmDay();if(h.length&&h[h.length-1][0]===d)return;p.ph=[...h,[d,o]].slice(-12)}catch(e){}}
/*/REMISE*/
'''
CSS='''<style id="rmcss">.bph,.bzoom{position:relative}.rmt{position:absolute;top:8px;left:8px;z-index:2;background:#C62828;color:#fff;font-weight:700;font-size:14px;line-height:1;padding:6px 8px;border-radius:6px}.rmt.big{position:static;display:inline-block;font-size:17px;vertical-align:6px;margin-right:4px}.bcard .bph .rmt{font-size:14px;color:#fff}.rmo{color:var(--b-mute,#6B5D4F);font-weight:400}.bcard .bp .rmo{display:block;font-size:15px}.rmn{color:#C62828;font-style:normal}.bprix .rmt{color:#fff;font-weight:700}#dlg .lines>div>span:first-child{min-width:0}#dlg .lines .num{flex:none;white-space:nowrap}.bprix .rmo{font-size:20px;margin-right:6px}.bprix strong{font-weight:600;color:var(--b-brun,#2B2118)}.rml{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))}.rmc p{margin:8px 0}.rmh{display:flex;justify-content:space-between;align-items:center;gap:12px}.rmh small{display:block;color:var(--mute)}.rmh strong{font-size:24px;white-space:nowrap}.rmc button,#rmf button,#rmff button{min-height:44px}.rmk{font-size:14px}.frn{margin:10px 0 0;padding:10px 12px;border-radius:10px;background:#F3ECDF}.frn.ko{background:#FDECEA;color:#7A1C17}.frn.ok{background:#EAF5ED;color:#1D6B38}#co button:disabled,#payCard:disabled{opacity:.45;cursor:not-allowed}</style>
'''
def fig(n,f,t):return f'<figure class="vg-f"><img src="img/notice/{f}" alt="{t}" loading="lazy" width="390" height="760"><figcaption><b>{n}.</b> {t}</figcaption></figure>'
AIDE='''<!--RM-AIDE--><h2 id="h-remise">Remises et minimums de commande</h2>
 <p>Une remise se règle en une fois pour un <b>rayon</b>, un <b>fournisseur</b> ou <b>un produit</b>. En boutique, le prix d'origine est barré, avec le nouveau prix et le pourcentage. Votre prix d'origine reste enregistré : il revient dès que la remise s'arrête.</p>
 <ol class="steps">
  <li><span class="kbd">Gestion</span> → <span class="kbd">Produits & stock</span> → <span class="kbd">🏷 Remises & minimums</span>.</li>
  <li>Touchez <span class="kbd">+ Nouvelle remise</span>, choisissez la cible et le pourcentage. L'encadré montre tout de suite le nombre de produits et votre marge après remise.</li>
  <li>Dates facultatives : sans date de fin, la remise dure jusqu'à ce que vous l'arrêtiez.</li>
  <li><span class="kbd">Enregistrer</span> : elle arrive <b>en pause</b>. Touchez <span class="kbd">Allumer</span> pour l'afficher en boutique, <span class="kbd">Mettre en pause</span> pour revenir aux prix normaux.</li>
  <li>🛡 Un produit qui passerait sous votre prix d'achat garde son prix normal, et sa référence vous est signalée.</li>
  <li>Plus bas, <b>Minimums de commande par fournisseur</b> : montant minimum, supplément et franco de port, pour les produits que vous n'avez pas en stock. <span class="kbd">Modifier</span> change les montants et le mode de calcul (votre achat, ou le prix du client).</li>
 </ol>
 <div class="vg-row">'''+fig(1,'rm-1.jpg','Produits & stock → 🏷 Remises & minimums')+fig(2,'rm-2.jpg','Nouvelle remise : cible, pourcentage, résultat')+fig(3,'rm-3.jpg','Boutique : prix barré, nouveau prix et pourcentage')+fig(4,'rm-4.jpg','Panier : minimum de commande fournisseur')+'''</div><!--/RM-AIDE-->
'''
FAQ=''' <!--RM-FAQ--><details><summary>Deux remises sur le même produit se cumulent-elles ?</summary><p>Non : la plus forte s'applique, seule. Pour un client professionnel, c'est aussi la meilleure des deux entre sa remise pro et la remise affichée. Un code promo, lui, s'applique en plus, sans jamais passer sous votre prix d'achat.</p></details>
 <details><summary>Une remise peut-elle me faire vendre à perte ?</summary><p>Non : un produit dont le prix remisé passerait sous votre prix d'achat garde son prix normal. Le serveur refait ce contrôle au paiement, codes promo et remise pro compris. Un produit sans prix d'achat n'a pas de remise. La livraison et les frais de paiement ne sont pas comptés.</p></details>
 <details><summary>Quel prix est barré ?</summary><p>Votre prix de vente enregistré. Si vous l'avez augmenté il y a peu, l'appli reprend le plus bas des 30 jours avant la remise, car la loi l'impose pour toute annonce de réduction. L'historique des prix commence au 29/12/2026 : pour un prix changé avant, vérifiez vous-même.</p></details>
 <details><summary>Au bout de combien de temps la remise se voit-elle en boutique ?</summary><p>Quelques secondes après « Allumer », en rechargeant la boutique. Les pages du catalogue lues par Google suivent dans les 4 heures. Attendez « Enregistré » en haut avant de fermer la page.</p></details>
 <details><summary>Comment est calculé le minimum de commande du client ?</summary><p>En mode « Mon achat », vos montants sont convertis en prix de vente d'après vos marges chez ce fournisseur, sans jamais montrer vos prix d'achat au client. En mode « Prix du client », les montants sont pris tels quels. Un produit en stock n'est pas concerné. Le calcul est une moyenne prudente : sur un petit panier inhabituel, vérifiez votre achat avant de commander.</p></details>
 <details><summary>Que paie le client entre le minimum et le franco ?</summary><p>Le supplément du fournisseur, une seule fois, à la place des frais de livraison habituels. Au-dessus du franco, rien. Si le panier ne contient que des produits en stock, la règle de livraison générale s'applique.</p></details>
 <details><summary>La remise compte-t-elle dans les devis ?</summary><p>Oui : le prix proposé dans un nouveau devis est le prix remisé du jour, et vous pouvez toujours le modifier. Les devis déjà faits ne changent pas.</p></details><!--/RM-FAQ-->
'''
def apply(h):
    if '/*REMISE*/' in h:   # déjà posé : on remplace seulement les blocs
        h=re.sub(r'/\*REMISE\*/.*?/\*/REMISE\*/\n',lambda m:JS,h,flags=re.S);h=re.sub(r'<style id="rmcss">.*?</style>\n',lambda m:CSS,h,flags=re.S)
        h=re.sub(r'<!--RM-AIDE-->.*?<!--/RM-AIDE-->\n',lambda m:AIDE,h,flags=re.S);h=re.sub(r' ?<!--RM-FAQ-->.*?<!--/RM-FAQ-->\n',lambda m:FAQ,h,flags=re.S);return h
    def one(a,b,n=1):
        nonlocal h
        assert h.count(a)==n,(h.count(a),a[:110]);h=h.replace(a,b)
    a='/* Notes de la gestion : Équipe et Perso';one(a,JS+a)
    h=h.replace('</head>',CSS+'</head>',1)
    # boutique
    one("price:(p.price*(1+TVA)).toFixed(2)","price:(rmP(p)*(1+TVA)).toFixed(2)")
    one("${eur(pp.price*(1+TVA))} <small","${eur(rmP(pp)*(1+TVA))} <small");one("TTC · ${eur(pp.price)} HT","TTC · ${eur(rmP(pp))} HT")
    one('<div class="pr"><b>${eur(p.price*(1+TVA))}','<div class="pr"><b>${eur(rmP(p)*(1+TVA))}')
    one('<p class="price" style="margin:6px 0 0">${eur(p.price*(1+TVA))}','<p class="price" style="margin:6px 0 0">${eur(rmP(p)*(1+TVA))}')
    one('<span class="bph">${bImg(p)}</span><span>${esc(p.name)}</span></a><small>${esc(specL(p)','<span class="bph">${rmTag(p)}${bImg(p)}</span><span>${esc(p.name)}</span></a><small>${esc(specL(p)')
    one('<div class="bp"><b>${eur(p.price*(1+TVA))} <span>TTC</span>','<div class="bp"><b>${rmPx(p)}')
    one('<div class="bprix"><b>${eur(p.price*(1+TVA))}</b> TTC<br><span style="font-size:16px">${eur(p.price)} HT</span>','<div class="bprix">${rmFiche(p)}')
    one('{pa:(a,b)=>a.price-b.price,pd:(a,b)=>b.price-a.price','{pa:(a,b)=>rmP(a)-rmP(b),pd:(a,b)=>rmP(b)-rmP(a)')
    # panier, commande
    one('<small style="color:var(--mute)">${eur(p.price*(1+TVA))} × <input','<small style="color:var(--mute)">${(r=>r?`<s>${eur(r.old*(1+TVA))}</s> `:"")(rmOf(p))}${eur(rmP(p)*(1+TVA))} × <input')
    one('<b class="num">${eur(l.qty*p.price*(1+TVA))}</b>','<b class="num">${eur(l.qty*rmP(p)*(1+TVA))}</b>')
    n=h.count('S.cart.reduce((s,l)=>s+l.qty*P(l.pid).price,0)');assert n==4,n
    h=h.replace('S.cart.reduce((s,l)=>s+l.qty*P(l.pid).price,0)','S.cart.reduce((s,l)=>s+l.qty*rmP(P(l.pid)),0)')
    n=h.count('S.cart.map(l=>({pid:l.pid,qty:l.qty,pu:P(l.pid).price}))');assert n==2,n
    h=h.replace('S.cart.map(l=>({pid:l.pid,qty:l.qty,pu:P(l.pid).price}))','S.cart.map(l=>({pid:l.pid,qty:l.qty,pu:rmP(P(l.pid))}))')
    one('S.cart.reduce((s,l)=>s+l.qty*((P(l.pid)||{}).price||0),0)','S.cart.reduce((s,l)=>s+l.qty*rmP(P(l.pid)),0)')
    one("pt=portOf(tot),c=portCfg(),L=document","pt=rmCart().port,L=document")
    one("""Frais de livraison${pt?` <small class="est">(offerts dès ${eur(+c.franco)} HT)</small>`:' <small class="est">offerts</small>'}""","Frais de livraison${rmPortLab()}")
    one("pt=typeof portOf==='function'?portOf(tot):0,L=document","pt=rmCart().port,L=document")
    one("t=(tot+portOf(tot))*(1+TVA);","t=(tot+rmCart().port+cartEco())*(1+TVA);")
    one("const _checkout=checkout;checkout=function(e){","const _checkout=checkout;checkout=function(e){if(S.cart.length&&rmBlock(e))return;")
    # commandes reçues : mêmes règles que le serveur, au jour de la commande
    one("const hb=lines.reduce((t,l)=>t+l.qty*Math.round(P(l.pid).price*k*100)/100,0)","const hb=lines.reduce((t,l)=>t+l.qty*rmUnit(P(l.pid),k,1,rmDay(x.created_at)),0)")
    one("pu:Math.round(P(l.pid).price*k*kc*100)/100}))","pu:rmUnit(P(l.pid),k,kc,rmDay(x.created_at))}))")
    one("try{const hh=o.lines.reduce((s2,l)=>s2+l.qty*l.pu,0),pv=noPort?0:typeof portOf==='function'?portOf(hh):0;","try{const rp=rmPort(o.lines),pv=noPort?0:rp.port;if(rp.manque.length)o.note=(o.note?o.note+' · ':'')+'Sous le minimum fournisseur '+rp.manque.map(g=>g.nom).join(', ');")
    one("  S.orders.push(o);n++;await sb.from('ao_inbox')","  if(paidC){const tt=r2(o.lines.reduce((s2,l)=>s2+l.qty*l.pu,0)*(1+TVA));if(Math.abs(tt-(+p.amount||0))>.05*Math.max(1,o.lines.length))o.note=(o.note?o.note+' · ':'')+'Montant payé '+eur(+p.amount||0)+' différent du calcul '+eur(tt)+' : à vérifier'}\n  S.orders.push(o);n++;await sb.from('ao_inbox')")
    # devis et blocs d'e-mail : prix remisé du jour
    one("return r2(p.price*(pro?1-S.soc.remisePro/100:1))}","return Math.min(r2(p.price*(pro?1-S.soc.remisePro/100:1)),rmP(p))}")
    one("pu=x.price*(pro?1-S.soc.remisePro/100:1),link","pu=Math.min(x.price*(pro?1-S.soc.remisePro/100:1),rmP(x)),link")
    # données
    one("'mpromo','minv','mproj'];\nconst cloud","'mpromo','mrem','minv','mproj'];\nconst cloud")
    one("k==='mpromo'?(S.mpromo=[]):k==='minv'","k==='mpromo'?(S.mpromo=[]):k==='mrem'?(S.mrem=[]):k==='minv'")
    one("mpromo:'Codes promo',minv:","mpromo:'Codes promo',mrem:'Remises',minv:")
    one("star:!!p.star,sord:p.sord||0,starAt:p.starAt||0});","star:!!p.star,sord:p.sord||0,starAt:p.starAt||0,...rmPubX(p)});")
    one("{_seo:{cats:SEO.cats||{},redirs:","{_frn:rmFrn(),_seo:{cats:SEO.cats||{},redirs:")
    one("if(b0!==undefined&&JSON.stringify(p)===b0)continue;const sg=pSig(p);","if(b0!==undefined&&JSON.stringify(p)===b0)continue;if(b0!==undefined)rmHist(p,b0);const sg=pSig(p);")
    # gestion : bouton, notice, FAQ, aide
    one('''aria-label="Filtrer les produits"><button class="pri" data-act="newprod">Nouveau produit</button>''','''aria-label="Filtrer les produits"><button class="pri" data-act="newprod">Nouveau produit</button><button data-rm="open" title="Remises par rayon, fournisseur ou produit, et minimums de commande par fournisseur">🏷 Remises & minimums</button>''')
    a='<!--PX-AIDE-->';one(a,AIDE+' '+a);a='<!--PX-FAQ-->';one(a,FAQ.strip()+'\n '+a)
    h=h.replace('<a href="#h-pxweb">Prix internet</a>','<a href="#h-remise">Remises</a><a href="#h-pxweb">Prix internet</a>',1)
    one("s:['#h-fiche','#h-pxweb',","s:['#h-fiche','#h-remise','#h-pxweb',")
    one("k:['produit','stock','catégor',","k:['produit','stock','catégor','remise','minimum','franco',")
    return h
if __name__=='__main__':
    s=open(sys.argv[1]).read();open(sys.argv[1],'w').write(apply(s))
