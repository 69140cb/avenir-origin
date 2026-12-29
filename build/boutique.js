/* ===== BOUTIQUE : design « lumière du soir » (22/12/2026) — build/boutique.js =====
   Remplace l'affichage de la boutique (renderShop). La gestion, le panier et les commandes ne changent pas.
   Réglages dans S.vit (Réglages → Apparence de la boutique). Les visiteurs les reçoivent dans le catalogue public. */
S.vit=S.vit||{};let VITP=null;
const BI='img/boutique/';
const LIEUX0=[
 {id:'bureau',nom:'Bureau',txt:'Dalles, plafonniers et linéaires',img:BI+'bureau.jpg',kw:'dalle, plafonnier, lineaire, lineo, encastre, reglette'},
 {id:'jardin',nom:'Jardin et allées',txt:'Projecteurs à piquer, bornes et potelets',img:BI+'jardin.jpg',kw:'piquet, borne, potelet, projecteur, jardin, guirlande'},
 {id:'commerce',nom:'Commerce',txt:'Suspensions, rails, spots et ampoules',img:BI+'commerce.jpg',kw:'suspen, rail, spot, gu10, par30, lineaire, vitrine'},
 {id:'facade',nom:'Façade et entrée',txt:'Appliques extérieures et hublots',img:BI+'facade-3000.jpg',kw:'applique exter, applique ip54, applique ip65, appl ip54, appl ip65, hublot'}];
const vit=()=>{const v=VITP||S.vit||{},h=v.hero||{};return{hero:{t:h.t||"L'éclairage pro",p:h.p||'Plafonniers, appliques, projecteurs et ampoules LED pour particuliers et installateurs.',b:h.b||'Choisir par lieu à éclairer',img:h.img||''},lieux:(v.lieux&&v.lieux.length?v.lieux:LIEUX0).filter(l=>!l.off),cats:v.cats||{}}};
const bN=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ');
const bTxt=p=>bN([p.name,p.cat,...(p.cpath||[]),...(p.cats||[])].join(' '));
const bFam=p=>typeof famOf==='function'?famOf(p):p.cat;
const bIn=(p,c)=>typeof inCat==='function'?inCat(p,c):p.cat===c;
/* Mots-clés d'un lieu : virgule = OU, espace = ET */
function lieuProds(l,A){const G=String(l.kw||'').split(',').map(x=>bN(x).trim().split(' ').filter(Boolean)).filter(x=>x.length);return A.filter(p=>{const t=bTxt(p);return G.some(w=>w.every(x=>t.includes(x)))})}
/* Caractéristiques lues dans la désignation */
function spec(p){const n=String(p.name||''),o={};let m;
 if(m=n.match(/\b([2-6]\d00)\s?K\b/i))o.k=+m[1];
 if(m=n.match(/\bIP\s?([2-6]\d)\b/i))o.ip='IP'+m[1];
 if(m=n.match(/\b(\d{1,4}(?:[.,]\d)?)\s?W\b/i))o.w=m[1].replace('.',',')+' W';
 if(m=n.match(/\b(GU10|GU5\.3|E27|E14|B22|G9|G4|GX53|R7S|G13|G5)\b/i))o.c=m[1].toUpperCase();
 const t=bTxt(p);o.pose=/piquet/.test(t)?'À piquer au sol':/encastr/.test(t)?'Encastré':/suspen/.test(t)?'Suspendu':/\bappl|mural/.test(t)?'Au mur':/plafon|saillie|hublot/.test(t)?'Au plafond ou en saillie':'';
 return o}
const kNom=k=>k<=3300?'blanc chaud':k<5000?'blanc neutre':'blanc froid';
const specL=p=>{const s=spec(p);return[s.w,s.k?s.k+' K':'',s.ip,s.c].filter(Boolean).join(', ')};
const bImg=(p,cl)=>p.img?`<img src="${esc(p.img)}" alt="${esc(p.alt||p.name)}" loading="lazy"${cl?` class="${cl}"`:''}>`:`<span role="img" aria-label="${esc(p.alt||p.name)}" style="display:contents">${ICON[p.cat]||ICON.Ampoule}</span>`;
const bTeam=()=>{try{const u=typeof me==='function'&&me();return!!u&&!['Client','Client pro'].includes(u.role)}catch(e){return false}};
const bStk=p=>!bTeam()?'':p.stock<1?`<span class="bs att">Sur commande, sous ${esc(p.dly||DLY())}</span>`:p.stock<=p.min?`<span class="bs att">Plus que ${p.stock} en stock</span>`:'<span class="bs">En stock</span>';
/* Variantes : une seule carte par groupe (p.vg), avec le nombre de versions et le prix « dès » */
const BVN=new Map();
function bGrp(R){const m=new Map(),out=[];R.forEach(p=>{if(!p.vg)return out.push(p);const o=m.get(p.vg);if(o){o.L.push(p);return}const n={L:[p],i:out.length};m.set(p.vg,n);out.push(p)});
 m.forEach(o=>{if(o.L.length<2){BVN.delete(o.L[0].id);return}const rep=o.L.find(x=>x.vm)||o.L[0],mn=Math.min(...o.L.map(x=>+x.price||0));out[o.i]=rep;BVN.set(rep.id,{n:o.L.length,min:mn,diff:o.L.some(x=>(+x.price||0)!==mn)})});return out}
const bCard=p=>{const v=BVN.get(p.id),eco=+p.eco>0?`<small class="beco">+ ${eur(p.eco*(1+TVA))} éco-part.</small>`:'';return`<article class="bcard"><a href="#produit-${esc(p.url)}"><span class="bph">${bImg(p)}</span><span>${esc(p.name)}</span></a><small>${esc(specL(p)&&!v?specL(p):v?v.n+' versions au choix':'Réf. '+p.ref)}</small>${v?'':bStk(p)}${v?`<div class="bp vg"><b>${v.diff?'<span>dès</span> ':''}${eur(v.min*(1+TVA))} <span>TTC</span>${eco}</b><a class="bchoix" href="#produit-${esc(p.url)}" title="Choisir la version (couleur de lumière, puissance…)">Choisir</a></div>`:`<div class="bp"><b>${eur(p.price*(1+TVA))} <span>TTC</span>${eco}</b><button data-act="add" data-v="${p.id}" aria-label="Ajouter ${esc(p.name)} au panier">Ajouter</button></div>`}</article>`};
const BF={key:'',f:{},sort:'',n:24,g:0,k:'3000',open:false};
const bHash=()=>location.hash.slice(1);
const bLieu=()=>bHash().startsWith('lieu-')?vit().lieux.find(l=>'lieu-'+l.id===bHash()):null;
function bFams(A){const m=new Map();A.forEach(p=>{const f=bFam(p);if(f)m.set(f,(m.get(f)||0)+1)});return[...m].sort((a,b)=>b[1]-a[1]).map(x=>x[0])}
function bNav(A){const act=S.cat!=='Tout'?S.cat:'';let h=document.getElementById('bnavT');if(!h){h=document.createElement('nav');h.id='bnavT';h.className='bnav';h.setAttribute('aria-label','Catégories');const l=$('.logo');l.parentNode.insertBefore(h,l.nextSibling)}
 const F=bFams(A),L=n=>F.slice(0,n).map(c=>`<a href="#categorie-${slugify(c)}" class="${act&&(act===c||A.some(p=>bFam(p)===c&&bIn(p,act)))?'on':''}">${esc(c)}</a>`).join('');
 const inp='<input type="search" data-bq placeholder="Produit ou référence" aria-label="Rechercher un produit ou une référence">';
 const up=(el,x)=>{if(el.dataset.h!==x){const had=el.contains(document.activeElement);if(had&&el.querySelector('input'))return;el.innerHTML=x;el.dataset.h=x}const i=el.querySelector('input');if(i&&i!==document.activeElement)i.value=S.q||''};
 const qb=typeof qoOK==='function'&&qoOK()&&!bTeam()?'<button type="button" class="bqo" data-qo="open" title="Coller une liste de références pour remplir le panier">⚡ Commande rapide</button>':'';up(h,L(5)+inp+qb);up($('#bnavM'),`<div class="bl">${L(20)}</div>`+inp+qb)}
function bHome(A){const v=vit(),c=!!v.hero.img,st=A.filter(p=>p.star).sort((a,b)=>((a.sord||999)-(b.sord||999))||((b.starAt||0)-(a.starAt||0))).slice(0,typeof STARMAX==='number'?STARMAX:8),F=bFams(A);
 const kb=(k,t)=>`<button data-bkel="${k}" aria-pressed="${BF.k===k}">${t}</button>`,ph=st.length?st:A.filter(p=>p.img&&(!bTeam()||p.stock>0)).slice(0,8);
 BVN.clear();const g=bGrp(ph);ph.length=0;ph.push(...g);
 return`<section class="bhero ${c?'cust':''}">${c?`<img class="cust" src="${esc(v.hero.img)}" alt="">`:['eteinte','3000','4000','6000'].map(k=>`<img src="${BI}facade-${k}.jpg" alt="${k==='3000'?'Façade le soir, éclairée par des appliques':''}" data-bki="${k}" style="opacity:${k==='eteinte'||BF.k===k?1:0}">`).join('')}
 <div class="bt"><h1>${esc(v.hero.t)}</h1><p>${esc(v.hero.p)}</p><a class="bmain" href="#lieux" data-blx>${esc(v.hero.b)}</a></div></section>
 ${c?'':`<section class="bkel" aria-label="Couleur de la lumière"><p>Blanc chaud, neutre ou froid ? Changez la lumière de la façade pour voir la différence avant d'acheter.</p><div>${kb('3000','3000 K chaud')}${kb('4000','4000 K neutre')}${kb('6000','6000 K froid')}${kb('0','Éteint')}</div></section>`}
 ${ph.length?`<section class="bsec"><h2>${st.length?'À la une':'Notre sélection'}</h2><div class="bgrid">${ph.map(bCard).join('')}</div></section>`:''}
 ${typeof bRefs==='function'?bRefs():''}
 <section class="bsec" id="blieux"><h2>Quel lieu voulez-vous éclairer ?</h2><div class="blieux">${v.lieux.map(l=>`<a href="#lieu-${esc(l.id)}"><img src="${esc(l.img)}" alt="" loading="lazy"><span><b>${esc(l.nom)}</b><em>${esc(l.txt||'')}</em></span></a>`).join('')}</div></section>
 
 ${shopPro()?'<div style="height:72px"></div>':`<section class="bpro"><div><h2>Installateurs, vos prix pro sur chaque fiche</h2><p>Une fois votre compte pro ouvert, vous voyez votre tarif à la place du prix public. Vos devis, commandes et factures restent dans « Mon compte ».</p><button class="bdark" data-bacc>Me connecter ou créer un compte</button></div><img src="${BI}applique.jpg" alt="Applique éclairant un mur vers le haut et vers le bas" loading="lazy"></section>`}`}
const BFAC=[['k','Lumière',p=>{const k=spec(p).k;return k?k+' K, '+kNom(k):''}],['ip','Étanchéité',p=>spec(p).ip||''],['c','Culot',p=>spec(p).c||''],['pose','Pose',p=>spec(p).pose||'']];
function bList(A){const l=bLieu(),q=(S.q||'').trim(),v=vit(),cat=S.cat;let L,t,d='',im='',cr='',sub='';
 if(q){const w=bN(q).trim().split(' ').filter(Boolean);L=A.filter(p=>{const x=bN(p.name+' '+p.ref+' '+(p.ean||''))+' '+bTxt(p);return w.every(y=>x.includes(y))});t='Résultats pour « '+q+' »'}
 else if(l){L=lieuProds(l,A);t=l.nom;d=l.txt||'';im=l.img;cr=esc(l.nom)}
 else{L=A.filter(p=>bIn(p,cat));const f=L.length?bFam(L[0]):cat,cm=SEO.cats[cat],o=v.cats[cat]||v.cats[f]||{};t=cm?cm.t:cat;d=o.txt||(cm?cm.d:'');im=o.img||'';cr=(f!==cat?`<a href="#categorie-${slugify(f)}">${esc(f)}</a> / `:'')+esc(cat);
  const S1=[...new Set(A.filter(p=>bFam(p)===f&&p.cpath&&p.cpath.length>1).map(p=>p.cpath[1]))].sort((a,b)=>a.localeCompare(b,'fr'));if(S1.length>1||(S1.length&&f!==cat))sub=`<nav class="bsub" aria-label="Sous-catégories"><a href="#categorie-${slugify(f)}" class="${f===cat?'on':''}">Tout</a>${S1.map(c=>`<a href="#categorie-${slugify(c)}" class="${c===cat?'on':''}">${esc(c)}</a>`).join('')}</nav>`}
 const key=q?'q':l?'l'+l.id:'c'+cat;if(BF.key!==key){BF.key=key;BF.f={};BF.n=24;BF.sort='';BF.open=false}
 const X=L.map(p=>[p,BFAC.map(f=>f[2](p))]);
 const ok=(x,skip)=>BFAC.every(([k],i)=>i===skip||!(BF.f[k]||[]).length||BF.f[k].includes(x[1][i]))&&(skip===9||!BF.f.stk||!bTeam()||x[0].stock>0);
 const fac=BFAC.map(([k,n],i)=>{const m=new Map();X.filter(x=>ok(x,i)).forEach(x=>{if(x[1][i])m.set(x[1][i],(m.get(x[1][i])||0)+1)});(BF.f[k]||[]).forEach(x=>m.has(x)||m.set(x,0));if(m.size<2&&!(BF.f[k]||[]).length)return'';return`<fieldset><legend>${n}</legend>${[...m].sort((a,b)=>a[0].localeCompare(b[0],'fr',{numeric:true})).slice(0,10).map(([y,c])=>`<label><input type="checkbox" data-bf="${k}" value="${esc(y)}" ${(BF.f[k]||[]).includes(y)?'checked':''}>${esc(y)}<i>${c}</i></label>`).join('')}</fieldset>`}).join('');
 const nst=X.filter(x=>ok(x,9)&&x[0].stock>0).length;let R=X.filter(x=>ok(x)).map(x=>x[0]);
 const so={pa:(a,b)=>a.price-b.price,pd:(a,b)=>b.price-a.price,ph:(a,b)=>(b.star?1:0)-(a.star?1:0)}[BF.sort];if(so)R=[...R].sort(so);
 BVN.clear();R=bGrp(R);const nf=Object.values(BF.f).reduce((s,x)=>s+(Array.isArray(x)?x.length:x?1:0),0);
 return(im&&!q?`<section class="btete"><img src="${esc(im)}" alt=""><h1>${esc(t)}</h1></section>`:`<div class="btitre"><h1>${esc(t)}</h1></div>`)+
 (d?`<div class="bintro"><p>${esc(d)}</p></div>`:'')+(cr?`<nav class="bcrumb" aria-label="Fil d'Ariane"><a href="#">Accueil</a> / ${cr}</nav>`:'')+sub+
 (L.length?`<section class="blist"><div class="bfil"><details ${BF.open||innerWidth>900?'open':''}><summary>Filtrer${nf?' ('+nf+')':''}</summary><form>${fac}${bTeam()?`<fieldset><legend>Disponibilité (équipe)</legend><label><input type="checkbox" data-bf="stk" ${BF.f.stk?'checked':''}>En stock<i>${nst}</i></label></fieldset>`:''}${nf?'<button type="button" data-bfx>Effacer les filtres</button>':''}</form></details></div>
 <div class="bres"><div class="bbar"><span role="status">${R.length} produit${R.length>1?'s':''}</span><label>Trier par <select data-bsort>${[['','Ordre du catalogue'],['pa','Prix croissant'],['pd','Prix décroissant'],['ph','À la une d’abord']].map(([a,b])=>`<option value="${a}" ${BF.sort===a?'selected':''}>${b}</option>`).join('')}</select></label></div>
 ${R.length?`<div class="bgrid">${R.slice(0,BF.n).map(bCard).join('')}</div>`:'<p class="bvide">Aucun produit avec ces filtres. Retirez-en un pour élargir.</p>'}${R.length>BF.n?`<button data-bplus style="align-self:center">Voir plus (${R.length-BF.n} restants)</button>`:''}</div></section>`
 :`<section class="blist"><p class="bvide">${q?'Aucun produit trouvé. Essayez une référence ou un seul mot, par exemple « applique ».':'Pas encore de produit en ligne ici.'} Écrivez-nous à ${esc(S.soc.email)}, nous vous répondons avec un prix.</p></section>`)}
const bPhotos=p=>[p.img,...(p.imgs||[])].filter(Boolean);
/* Documents du produit (fiche technique, notice…) : téléchargement réservé aux comptes connectés (note 22) */
const bLogged=()=>{try{return!!(typeof me==='function'&&me())}catch(e){return false}};
const bDocLab=t=>({ft:'Fiche technique',notice:'Notice de pose',pub:'Fiche publicitaire',ldt:'Photométrie (LDT)'})[t]||'Document';
const bKb=n=>!n?'':n<1048576?Math.max(1,Math.round(n/1024))+' Ko':(n/1048576).toFixed(1).replace('.',',')+' Mo';
function bDocs(p){const L=(p.docs||[]).filter(x=>x&&x.path);if(!L.length)return'';
 if(!bLogged())return`<div class="bdocs"><h2>Documents</h2><p class="bdl lock">🔒 ${L.length} document${L.length>1?'s':''} : ${esc([...new Set(L.map(x=>(x.n||bDocLab(x.t)).toLowerCase()))].join(', '))}</p><button class="bsec2" data-bacc>Se connecter pour télécharger</button></div>`;
 return`<div class="bdocs"><h2>Documents</h2>${L.map((x,i)=>`<button class="bdl" data-bdoc="${p.id}:${i}" aria-label="Télécharger ${esc(x.n||bDocLab(x.t))}">⬇ <span>${esc(x.n||bDocLab(x.t))}</span><small>${/\.ldt$/i.test(x.path)?'LDT':'PDF'}${x.s?' · '+bKb(x.s):''}</small></button>`).join('')}</div>`}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-bdoc]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();const [pid,i]=b.dataset.bdoc.split(':');const p=S.products.find(x=>String(x.id)===pid);const x=p&&(p.docs||[]).filter(y=>y&&y.path)[+i];if(!x)return;
 if(!window.AO_DOCS||!bLogged())return toast('Connectez-vous pour télécharger les documents');const nm=((p.ref?p.ref+' - ':'')+(x.n||bDocLab(x.t))).replace(/[^\p{L}\p{N} ._-]+/gu,'')+(/\.ldt$/i.test(x.path)?'.ldt':'.pdf');
 try{const u=await window.AO_DOCS.url(x.path,600,nm);const a=document.createElement('a');a.href=u;a.download=nm;document.body.appendChild(a);a.click();a.remove()}catch(err){toast('Document indisponible pour le moment')}},true);
/* Sélecteurs de variantes sur la fiche : un choix par critère ; chaque choix ouvre la référence correspondante */
function bVarPick(G,cur,l,v){return G.filter(x=>(x.va||{})[l]===v).map(x=>[x,Object.keys(cur).filter(m=>m!==l&&(x.va||{})[m]===cur[m]).length]).sort((a,b)=>b[1]-a[1])[0][0]}
function bVarSel(p,A){if(!p.vg)return'';const G=A.filter(x=>x.vg===p.vg&&x.va);if(G.length<2)return'';const cur=p.va||{},labs=[...new Set(G.flatMap(x=>Object.keys(x.va)))];
 const F=labs.map(l=>{const vals=[...new Set(G.map(x=>x.va[l]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{numeric:true}));if(vals.length<2)return'';
  return`<fieldset><legend>${esc(l)} : <b>${esc(cur[l]||'')}</b></legend><div>${vals.map(v=>{const t=bVarPick(G,cur,l,v),ex=G.some(x=>x.va[l]===v&&labs.every(m=>m===l||x.va[m]===cur[m]));return`<a href="#produit-${esc(t.url)}" class="${v===cur[l]?'on':''}${ex?'':' alt'}" aria-current="${v===cur[l]?'true':'false'}" title="${esc(l+' : '+v+(ex?'':' (change aussi un autre choix)'))}">${esc(v)}</a>`}).join('')}</div></fieldset>`}).join('');
 return F?`<div class="bvar">${F}<p class="bvref">Version choisie : réf. <b>${esc(p.ref)}</b></p></div>`:''}
function bProd(p,A){const s=spec(p),G=bPhotos(p),i=Math.min(BF.g,Math.max(0,G.length-1)),paras=(p.desc||'').split('\n').filter(Boolean),f=bFam(p),l=vit().lieux.find(l=>lieuProds(l,[p]).length);
 BVN.clear();const rel=bGrp([...new Set([...A.filter(x=>x!==p&&x.cat===p.cat&&(!p.vg||x.vg!==p.vg)),...(l?lieuProds(l,A).filter(x=>x!==p&&(!p.vg||x.vg!==p.vg)):[])])]).slice(0,4);
 const rows=[['Couleur de lumière',s.k?s.k+' K, '+kNom(s.k):''],['Puissance',s.w],['Étanchéité',s.ip],['Culot',s.c],['Pose',s.pose],['Référence',p.ref],['Code EAN',p.ean],['Catégorie',p.cat],['Livraison','France métropolitaine']].filter(x=>x[1]);
 return`<section class="bpp"><nav aria-label="Fil d'Ariane" style="flex:1 1 100%;font-size:15px;color:var(--b-mute)"><a href="#">Accueil</a> / ${f!==p.cat?`<a href="#categorie-${slugify(f)}">${esc(f)}</a> / `:''}<a href="#categorie-${slugify(p.cat)}">${esc(p.cat)}</a></nav>
 <div class="bgal"><button class="bzoom" data-bz aria-label="Agrandir la photo">${G.length?`<img src="${esc(G[i])}" alt="${esc(p.alt||p.name)}">`:bImg(p)}</button>${G.length>1?`<div class="bmin">${G.map((g,j)=>`<button data-bg="${j}" aria-pressed="${j===i}" aria-label="Photo ${j+1}"><img src="${esc(g)}" alt=""></button>`).join('')}</div>`:''}</div>
 <div class="binf"><h1>${esc(p.name)}</h1><div class="bprix"><b>${eur(p.price*(1+TVA))}</b> TTC<br><span style="font-size:16px">${eur(p.price)} HT</span>${+p.eco>0?`<br><span class="beco">+ ${eur(p.eco*(1+TVA))} TTC d'éco-participation DEEE (${eur(p.eco)} HT), en plus du prix</span>`:''}</div>
 ${bVarSel(p,A)}${!bTeam()?'':p.stock<1?`<p class="bstk att">Sur commande · visible par l'équipe seulement</p>`:`<p class="bstk">En stock : ${p.stock} · visible par l'équipe seulement</p>`}
 <div class="bach"><label><span>Quantité</span> <input type="number" id="bqty" value="1" min="1" max="999" aria-label="Quantité"></label><button class="bmain" data-badd="${p.id}">Ajouter au panier</button></div>
 ${shopPro()?'':'<p class="bnote">Installateur ? <button data-bacc>Connectez-vous</button> pour voir votre prix pro.</p>'}
 <dl class="bspec">${rows.map(([a,b])=>`<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>${bDocs(p)}<div class="bdesc">${paras.map(x=>`<p>${esc(x)}</p>`).join('')}</div></div></section>
 ${rel.length?`<section class="bsec" style="padding-top:0;padding-bottom:72px"><h2>Dans la même gamme</h2><div class="bgrid">${rel.map(bCard).join('')}</div></section>`:''}`}
renderShop=function(){
 document.body.classList.add('vshop');const A=S.products.filter(shopOK),root=$('#shop');let bq=document.getElementById('bq');if(!bq){bq=document.createElement('div');bq.id='bq';bq.innerHTML='<div id="bprev"></div><nav id="bnavM" class="bnav" aria-label="Catégories"></nav><div id="bbody"></div><footer class="bfoot"></footer>';root.appendChild(bq)}
 $('#cartN').textContent=S.cart.reduce((s,l)=>s+l.qty,0);
 $('.logo').innerHTML=S.soc.logo?`<img src="${esc(S.soc.logo)}" alt="${esc(S.soc.nom)}" >`:`${S.space==='adm'?'<i></i>':''}${esc(S.soc.nom)}`;
 bNav(A);const pp=S.pp&&A.find(p=>p.url===S.pp),home=!pp&&S.cat==='Tout'&&!S.q&&!bLieu();
 if(pp&&BF.pp!==pp.id){BF.pp=pp.id;BF.g=0}
 $('#bprev').innerHTML=VITP?'<div class="bprev"><span>Aperçu : les visiteurs ne voient pas encore ces changements.</span><button data-bpv="ok">Mettre en ligne</button><button data-bpv="no">Revenir aux réglages</button></div>':'';
 $('#bbody').innerHTML=pp?bProd(pp,A):home?bHome(A):bList(A);
 bq.querySelector('.bfoot').innerHTML=`<div><b>${esc(S.soc.nom)}</b> · Distribution de matériel d'éclairage · ${esc(S.soc.email)}${S.soc.tel?' · '+esc(S.soc.tel):''}${S.soc.siren?' · SIREN '+esc(S.soc.siren):''}</div><div>Livraison à Lyon, dans le Grand Lyon et partout en France · pas de retrait sur place · <a href="/catalogue/">Catalogue complet</a> · <a href="#" data-bnews title="Recevoir nos nouveautés et offres par e-mail (confirmation par e-mail)">Recevoir nos nouveautés</a></div><div class="blg"><a href="#page-mentions">Mentions légales</a> · <a href="#page-cgv">CGV</a> · <a href="#page-rgpd">Données personnelles</a> · <a href="#page-livr">Livraison et retours</a> · <a href="#page-retract">Formulaire de rétractation</a></div>`;
 if(pp)return setHead({title:mtOf(pp),desc:mdOf(pp),url:pUrl(pp),type:'product',ld:ldProduct(pp)});
 const cm=SEO.cats[S.cat],l=bLieu();
 setHead(home?{title:'Éclairage LED pro : plafonniers, appliques, ampoules | '+SEO.shop,desc:'Plafonniers, appliques, projecteurs et ampoules LED pour particuliers et installateurs. Prix pro, livraison en France.',url:SEO.domain+'/',ld:{'@context':'https://schema.org','@type':'Organization',name:S.soc.nom,url:S.soc.web||SEO.domain,email:S.soc.email,...(S.soc.tel?{telephone:S.soc.tel}:{}),...(S.soc.siren?{identifier:S.soc.siren,vatID:S.soc.tva}:{}),...(socAdr()?{address:{'@type':'PostalAddress',streetAddress:S.soc.adresse,postalCode:S.soc.cp,addressLocality:S.soc.ville,addressCountry:'FR'}}:{})}}
 :{title:(l?'Éclairage '+l.nom.toLowerCase():cm?cm.t:S.cat)+' | '+SEO.shop,desc:l?l.txt:cm?cm.d:'Toute la gamme '+S.cat.toLowerCase()+' Avenir Origin.',url:SEO.domain+'/'+(l?'lieu-'+l.id:slugify(S.cat)),ld:{'@context':'https://schema.org','@type':'CollectionPage',name:l?l.nom:S.cat}})};
{const _r=render;render=function(){document.body.classList.toggle('vshop',S.mode==='shop'||S.space!=='adm');return _r.apply(this,arguments)}}
addEventListener('hashchange',()=>{const h=bHash();if(h.startsWith('lieu-')){S.pp=null;S.cat='Tout';S.q='';S.mode='shop';render();scrollTo(0,0)}else if(h===''||h.startsWith('categorie-')||h.startsWith('produit-')){if(S.q){S.q='';if(S.mode==='shop')renderShop()}if(S.mode==='shop')scrollTo(0,0)}});
document.addEventListener('input',e=>{const t=e.target;if(!t.matches||!t.matches('[data-bq]'))return;if(S.pp){S.pp=null}S.q=t.value;clearTimeout(BF.tq);BF.tq=setTimeout(renderShop,140)});
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset)return;if(t.dataset.bf){const k=t.dataset.bf;BF.open=true;if(k==='stk')BF.f.stk=t.checked;else{const a=BF.f[k]=BF.f[k]||[];t.checked?a.push(t.value):a.splice(a.indexOf(t.value),1)}BF.n=24;renderShop()}else if(t.dataset.bsort!=null){BF.sort=t.value;renderShop()}});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-bkel],[data-blx],[data-bplus],[data-bfx],[data-bg],[data-bz],[data-badd],[data-bacc],[data-bpv]');if(!b)return;const d=b.dataset;
 if(d.bkel!=null){BF.k=d.bkel;document.querySelectorAll('[data-bki]').forEach(i=>i.style.opacity=i.dataset.bki==='eteinte'||i.dataset.bki===BF.k?1:0);document.querySelectorAll('[data-bkel]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.bkel===BF.k));return}
 if(d.blx!=null){e.preventDefault();const y=document.getElementById('blieux');return y&&scrollTo({top:y.getBoundingClientRect().top+scrollY-80,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}
 if(d.bplus!=null){BF.n+=24;return renderShop()}if(d.bfx!=null){BF.f={};return renderShop()}
 if(d.bg!=null){BF.g=+d.bg;return renderShop()}
 if(d.bz!=null){const i=b.querySelector('img');if(i){open(`<img src="${esc(i.getAttribute('src'))}" alt="${esc(i.alt)}" style="display:block;width:100%;max-height:78vh;object-fit:contain;background:#fff">`);$('#dlg').classList.add('wide')}return}
 if(d.badd){const n=+d.badd,q=Math.min(999,Math.max(1,parseInt($('#bqty').value)||1)),l=S.cart.find(x=>x.pid===n);l?l.qty+=q:S.cart.push({pid:n,qty:q});renderShop();return toast(q>1?q+' articles ajoutés au panier':'Ajouté au panier')}
 if(d.bacc!=null){const a=document.getElementById('acctBtn');return a&&!a.hidden?a.click():toast('La connexion se fait sur le site en ligne')}
 if(d.bpv){const v=VITP;VITP=null;if(d.bpv==='ok'){S.vit=v;BD=null;toast('Nouvelle apparence enregistrée')}S.mode='adm';S.tab='soc';render();if(d.bpv==='no')bapOpen()}});
/* ---------- RECADRAGE : bords détectés automatiquement, puis glisser et zoomer ---------- */
function bCrop(file,W,H,white){return new Promise(async res=>{let im;try{im=await createImageBitmap(file)}catch(x){toast('Photo illisible : utilisez un fichier JPG ou PNG');return res(null)}
 const o=document.createElement('div');o.className='bcrop';o.innerHTML=`<p style="margin:0;text-align:center">Glissez la photo pour la placer, puis réglez le zoom.${im.width<W*.8||im.height<H*.8?`<br><b style="color:#F4C56B">Photo petite (${im.width} × ${im.height}) : elle risque d'être floue. Idéal : ${W} × ${H}.</b>`:''}</p><canvas></canvas><input type="range" min="0" max="100" value="0" aria-label="Zoom"><div class="row"><button data-x="auto">Recadrer automatiquement</button><button data-x="no">Annuler</button><button class="acc" data-x="ok">Valider</button></div>`;document.body.appendChild(o);
 const c=o.querySelector('canvas'),g=c.getContext('2d'),r=o.querySelector('input');c.width=Math.min(900,W);c.height=Math.round(c.width*H/W);const K=c.width/W;
 const cov=Math.max(W/im.width,H/im.height),fit=Math.min(W/im.width,H/im.height),lo=white?fit*.8:cov,hi=cov*4;let s=lo,x=0,y=0;
 const cl=()=>{const w=im.width*s,h=im.height*s;x=w>=W?Math.min(0,Math.max(W-w,x)):Math.min(W-w,Math.max(0,x));y=h>=H?Math.min(0,Math.max(H-h,y)):Math.min(H-h,Math.max(0,y))};
 const draw=(G=g,k=K)=>{G.fillStyle='#fff';G.fillRect(0,0,W*k,H*k);G.imageSmoothingQuality='high';G.drawImage(im,x*k,y*k,im.width*s*k,im.height*s*k)};
 const zs=()=>r.value=Math.round(100*Math.log(s/lo)/Math.log(hi/lo));
 const auto=()=>{let q=null;const n=200,t=document.createElement('canvas'),a=n/Math.max(im.width,im.height);t.width=Math.max(1,im.width*a|0);t.height=Math.max(1,im.height*a|0);const T=t.getContext('2d');T.fillStyle='#fff';T.fillRect(0,0,t.width,t.height);T.drawImage(im,0,0,t.width,t.height);const D=T.getImageData(0,0,t.width,t.height).data,px=(i,j)=>{const p=(j*t.width+i)*4;return[D[p],D[p+1],D[p+2]]},df=(u,v)=>Math.abs(u[0]-v[0])+Math.abs(u[1]-v[1])+Math.abs(u[2]-v[2]);
  const c0=px(0,0),cs=[px(t.width-1,0),px(0,t.height-1),px(t.width-1,t.height-1)];if(cs.every(z=>df(z,c0)<36)){let x0=1e9,y0=1e9,x1=-1,y1=-1;for(let j=0;j<t.height;j++)for(let i=0;i<t.width;i++)if(df(px(i,j),c0)>30){x0=Math.min(x0,i);x1=Math.max(x1,i);y0=Math.min(y0,j);y1=Math.max(y1,j)}if(x1>x0+4&&y1>y0+4)q=[x0/a,y0/a,(x1+1)/a,(y1+1)/a]}
  if(q){const w=q[2]-q[0],h=q[3]-q[1];s=Math.min(hi,Math.max(lo,Math.min(W*.86/w,H*.86/h)));x=W/2-(q[0]+w/2)*s;y=H/2-(q[1]+h/2)*s}else{s=cov;x=(W-im.width*s)/2;y=(H-im.height*s)/2}cl();zs();draw()};
 auto();r.oninput=()=>{const n=lo*Math.pow(hi/lo,r.value/100),f=n/s;x=W/2-(W/2-x)*f;y=H/2-(H/2-y)*f;s=n;cl();draw()};
 let dr=null;c.onpointerdown=e=>{dr=[e.clientX,e.clientY,x,y];c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(!dr)return;const k=W/c.getBoundingClientRect().width;x=dr[2]+(e.clientX-dr[0])*k;y=dr[3]+(e.clientY-dr[1])*k;cl();draw()};c.onpointerup=c.onpointercancel=()=>dr=null;
 const fin=v=>{o.remove();res(v)};
 o.addEventListener('click',async e=>{const b=e.target.closest('[data-x]');if(!b)return;e.stopPropagation();if(b.dataset.x==='auto')return auto();if(b.dataset.x==='no')return fin(null);const t=document.createElement('canvas');t.width=W;t.height=H;draw(t.getContext('2d'),1);let q=.86,bl;do{bl=await new Promise(z=>t.toBlob(z,'image/jpeg',q));q-=.1}while(bl.size>300*1024&&q>.4);fin(bl)})})}
async function bPut(bl,nom){if(window.AO_VPUT)return window.AO_VPUT(bl,nom);return new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(bl)})}
/* ---------- RÉGLAGES → APPARENCE DE LA BOUTIQUE ---------- */
let BD=null,BPID=null;
const bCopy=()=>{const v=vit();return JSON.parse(JSON.stringify({hero:v.hero,lieux:(S.vit&&S.vit.lieux&&S.vit.lieux.length?S.vit.lieux:LIEUX0),cats:v.cats}))};
function bapOpen(){if(rightOf('soc')!=='w')return;BD=BD||bCopy();const A=S.products.filter(p=>p.web===true),F=bFams(A);
 const fl=(k,l,v,ar)=>`<div class="fld"><label>${l}${ar?`<textarea rows="2" data-bv="${k}">${esc(v||'')}</textarea>`:`<input data-bv="${k}" value="${esc(v||'')}">`}</label></div>`;
 const ph=(k,src,W,H,def)=>`<div class="bim">${src?`<img src="${esc(src)}" alt="">`:'<span class="est">Pas de photo</span>'}<label class="btn">Changer la photo<input type="file" accept="image/*" data-bim="${k}" data-w="${W}" data-h="${H}" hidden></label>${def?`<button type="button" data-bdel="${k}">Remettre l'image d'origine</button>`:''}</div>`;
 const op=[...document.querySelectorAll('#dlg .bap details')].map(d=>d.open),sec=(i,t,s,h)=>`<details class="nsec" ${op[i]?'open':''}><summary><span>${t}</span><small>${s}</small></summary><div class="in">${h}</div></details>`;
 const P1=BPID!=null&&S.products.find(p=>p.id===BPID);
 open(`<div class="bap"><h2>Apparence de la boutique</h2><p class="sub">Changez les textes et les photos, regardez l'aperçu, puis mettez en ligne. Chaque photo est recadrée et allégée automatiquement.</p>
 ${sec(0,"Page d'accueil",BD.hero.img?'votre photo':'façade éclairée',fl('hero.t','Titre',BD.hero.t)+fl('hero.p','Texte',BD.hero.p,1)+fl('hero.b','Bouton',BD.hero.b)+ph('hero.img',BD.hero.img||BI+'facade-3000.jpg',1920,1080,!!BD.hero.img)+(BD.hero.img?"<p class=\"est\">Avec votre photo, le sélecteur 3000 K / 4000 K / 6000 K n'est plus affiché.</p>":''))}
 ${sec(1,'Lieux à éclairer',BD.lieux.filter(l=>!l.off).length+' affichés',BD.lieux.map((l,i)=>`<div class="bli"><div class="row" style="margin:0 0 8px"><b style="flex:1">${esc(l.nom||'Nouveau lieu')}</b>${i?`<button type="button" data-bup="${i}">Monter</button>`:''}<button type="button" data-boff="${i}">${l.off?'Afficher':'Masquer'}</button></div>${fl('lieux.'+i+'.nom','Nom',l.nom)}${fl('lieux.'+i+'.txt','Phrase',l.txt)}${fl('lieux.'+i+'.kw','Mots qui rattachent les produits (virgule = ou, espace = et)',l.kw,1)}<p class="est">${lieuProds(l,A).length} produit(s) en vente rattaché(s)</p>${ph('lieux.'+i+'.img',l.img,1200,900,!!(LIEUX0.find(z=>z.id===l.id)||{}).img&&l.img!==(LIEUX0.find(z=>z.id===l.id)||{}).img)}</div>`).join('')+'<button type="button" data-badl>Ajouter un lieu</button>')}
 ${sec(2,'Catégories',F.length+' en vente',F.length?F.map(f=>`<div class="bli"><b>${esc(f)}</b>${fl('cats.'+encodeURIComponent(f).replace(/\./g,'%2E')+'.txt','Conseil affiché sous le titre',(BD.cats[f]||{}).txt,1)}${ph('cats.'+encodeURIComponent(f).replace(/\./g,'%2E')+'.img',(BD.cats[f]||{}).img,1920,1080,!!(BD.cats[f]||{}).img)}</div>`).join(''):'<p class="est">Mettez d\'abord des produits en vente.</p>')}
 ${sec(3,'Photos des produits','enregistrées tout de suite',`<input type="search" data-bps placeholder="Chercher un produit en vente (réf. ou nom)" aria-label="Chercher un produit en vente"><div id="bpsr" class="row"></div>${P1?`<h3 style="margin-top:14px">${esc(P1.name)}</h3><div class="bpl">${bPhotos(P1).map((g,i)=>`<div><img src="${esc(g)}" alt="Photo ${i+1}">${i?`<button type="button" data-bp1="${i}">Mettre en premier</button>`:'<span class="est">Photo principale</span>'}<button type="button" data-bpx="${i}">Retirer</button></div>`).join('')}</div>${bPhotos(P1).length<6?'<div class="bim"><label class="btn">Ajouter une photo<input type="file" accept="image/*" data-bim="prod" data-w="1200" data-h="1200" hidden></label></div>':'<p class="est">6 photos au maximum.</p>'}`:''}`)}
 <div class="row" style="margin-top:16px"><button data-bsv="pv">Aperçu</button><button class="pri" data-bsv="ok">Mettre en ligne</button></div></div>`);$('#dlg').classList.add('wide')}
const bSet=(k,v)=>{const a=k.split('.').map(x=>decodeURIComponent(x));let o=BD;a.slice(0,-1).forEach(x=>o=o[x]=o[x]||{});o[a[a.length-1]]=v};
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset)return;if(t.dataset.bv&&BD)bSet(t.dataset.bv,t.value);if(t.dataset.bps!=null){const w=bN(t.value).trim().split(' ').filter(Boolean),R=w.length?S.products.filter(p=>p.web===true&&w.every(x=>bN(p.ref+' '+p.name).includes(x))).slice(0,8):[];$('#bpsr').innerHTML=R.map(p=>`<button type="button" data-bpo="${p.id}">${esc(p.ref)} ${esc(p.name.slice(0,44))}</button>`).join('')||(w.length?'<span class="est">Aucun produit en vente avec ce mot.</span>':'')}});
document.addEventListener('change',async e=>{const t=e.target;if(!t.dataset||!t.dataset.bim||!t.files[0])return;const k=t.dataset.bim,W=+t.dataset.w,H=+t.dataset.h,bl=await bCrop(t.files[0],W,H,k==='prod');t.value='';if(!bl)return;
 try{toast('Envoi de la photo…');const u=await bPut(bl,k==='prod'?'produit-'+BPID:'boutique');if(k==='prod'){const p=S.products.find(p=>p.id===BPID);if(!p)return;const L=[...bPhotos(p),u];p.img=L[0];p.imgs=L.slice(1);p.imgPath=p.imgPath||'manuel';renderAdm()}else bSet(k,u);bapOpen();toast('Photo ajoutée')}catch(x){toast('Photo non envoyée : '+(x.message||x))}});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-bap],[data-bsv],[data-bup],[data-boff],[data-badl],[data-bdel],[data-bpo],[data-bp1],[data-bpx]');if(!b)return;const d=b.dataset;
 if(d.bap!=null){BD=null;return bapOpen()}
 if(d.bpo){BPID=+d.bpo;return bapOpen()}
 if(d.bp1||d.bpx){const p=S.products.find(p=>p.id===BPID),L=bPhotos(p),i=+(d.bp1||d.bpx),x=L.splice(i,1);if(d.bp1)L.unshift(x[0]);p.img=L[0]||'';p.imgs=L.slice(1);p.imgPath=p.imgPath||'manuel';renderAdm();return bapOpen()}
 if(!BD)return;
 if(d.bup){const i=+d.bup;[BD.lieux[i-1],BD.lieux[i]]=[BD.lieux[i],BD.lieux[i-1]];return bapOpen()}
 if(d.boff){const l=BD.lieux[+d.boff];l.off=!l.off;return bapOpen()}
 if(d.badl!=null){BD.lieux.push({id:'lieu'+Date.now().toString(36),nom:'Nouveau lieu',txt:'',img:BI+'applique.jpg',kw:''});return bapOpen()}
 if(d.bdel){const m=d.bdel.match(/^lieux\.(\d+)/);bSet(d.bdel,m?(LIEUX0.find(z=>z.id===BD.lieux[+m[1]].id)||{}).img||'':'');return bapOpen()}
 if(d.bsv==='pv'){VITP=BD;close();S.mode='shop';S.pp=null;S.cat='Tout';S.q='';if(location.hash)history.replaceState(null,'',location.pathname+location.search);render();return scrollTo(0,0)}
 if(d.bsv==='ok'){S.vit=BD;BD=null;close();renderAdm();toast('Nouvelle apparence enregistrée')}});
{const _soc=soc;soc=function(){const h=_soc.apply(this,arguments);return rightOf('soc')==='w'?h+'<div class="box" style="margin-top:14px"><h3>Apparence de la boutique</h3><p class="sub" style="margin-bottom:10px">Photos, titre, lieux à éclairer, catégories et photos des produits.</p><button class="pri" data-bap>Modifier l\'apparence</button></div>':h}}
/* ===== FIN BOUTIQUE ===== */

/* v28 : inscription / réinscription aux e-mails, avec confirmation par e-mail (double accord) */
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-bnews]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 open(`<h2>Recevoir nos nouveautés</h2><p class="sub">Nouveautés, offres pros et conseils, au plus une fois par semaine. Désinscription en un clic à tout moment.</p><form id="bnewsf"><div class="fld"><label for="bnewse">Adresse e-mail</label><input id="bnewse" type="email" autocomplete="email" required></div><label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0 12px"><input type="checkbox" id="bnewsc" required> <span>J'accepte de recevoir les e-mails d'information de ${esc(S.soc.nom||'Avenir Origin')}.</span></label><div class="row"><button class="pri" title="Vous recevrez un e-mail pour confirmer">S'inscrire</button></div><p class="est" id="bnewsm">Un e-mail de confirmation vous sera envoyé : l'inscription n'est valable qu'après votre clic.</p></form>`);
 $('#bnewsf').onsubmit=async ev=>{ev.preventDefault();const m=$('#bnewsm'),bt=ev.target.querySelector('button');if(!$('#bnewsc').checked){m.textContent='Cochez la case d\'accord.';return}bt.disabled=true;
  try{await window.AO_SUBSCRIBE($('#bnewse').value.trim(),'boutique');$('#dlg').innerHTML='<button class="x" data-act="close" aria-label="Fermer">✕</button><h2>Vérifiez votre boîte e-mail</h2><p>Nous venons de vous envoyer un e-mail : cliquez sur « Je confirme mon inscription » pour terminer (pensez aux indésirables).</p>'}catch(err){m.textContent='Impossible : '+(err.message||err);bt.disabled=false}}},true);
