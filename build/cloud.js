/* ================= VERSION EN LIGNE : SUPABASE (base de données + connexion) ================= */
const SB_URL='https://zbubfzdisxzfiqvowrss.supabase.co',SB_KEY='sb_publishable_QohWzFNg329pLlsg7W3txg_jRgd6wQW';
const sb=window.supabase?window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'ao-auth',experimental:{passkey:true}}}):null;
const KEYS=['products','clients','suppliers','orders','purchases','ecr','rec','mvts','opps','campaigns','tickets','leaves','staff','mos','boms','avoirs','charges','soc','sdocs','log','efStat','erSent','refMap','roles','misc','vdocs','adocs','releves','dimp','cdocs','boite','mcamps','mlists','mtpls','msets','mauto','vit','mtun','mpromo','minv','mproj'];
const cloud={ready:false,member:null,last:{},timer:null,saving:false,dirty:false,members:[],authMsg:'',mode:'login'};
const enc=v=>JSON.parse(JSON.stringify(v,function(k,x){const o=this[k];if(o instanceof Date)return{__d:o.getTime()};if((k==='url'||k==='logo')&&typeof o==='string'&&o.startsWith('blob:'))return null;return x}));
const dec=v=>JSON.parse(JSON.stringify(v),(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===1&&typeof x.__d==='number'?new Date(x.__d):x);
const getKey=k=>k==='misc'?{cash:S.cash,auto:S.auto,lockDate:S.lockDate,seo:SEO}:(S[k]===undefined?(k==='mtun'?(S.mtun={}):k==='mpromo'?(S.mpromo=[]):k==='minv'?(S.minv={}):k==='mproj'?(S.mproj=[]):null):S[k]);
function setKey(k,v){if(k==='misc'){if(v){if(v.cash!=null)S.cash=v.cash;S.auto=!!v.auto;S.lockDate=v.lockDate||null;if(v.seo)Object.assign(SEO,v.seo)}return}if(k==='roles'){Object.keys(v||{}).forEach(r=>{if(S.roles[r])S.roles[r]=v[r]});return}S[k]=v}
/* Catalogue public : seulement les produits « en vente » pour tout le monde ; les « pros seulement » vont dans pro_catalog (lisible des comptes pros) */
const pubItem=p=>({id:p.id,ref:p.ref,ean:p.ean,name:p.name,cat:p.cat,cpath:p.cpath,price:p.price,stock:0,min:0,cost:0,sup:'',img:p.img,src:p.src,url:p.url,mt:p.mt,md:p.md,kw:p.kw,alt:p.alt,desc:p.desc,web:true,aud:p.aud==='pro'?'pro':'all',dly:p.dly||'',imgs:(p.imgs||[]).slice(0,5),eco:+p.eco>0?+p.eco:0,docs:(p.docs||[]).filter(x=>x&&x.path).map(x=>({t:x.t,n:x.n,s:x.s||0,path:x.path})),...(typeof gsBrand==='function'&&gsBrand(p)?{brand:gsBrand(p)}:{}),...(p.refCli?{refCli:p.refCli}:{}),...(typeof gsSet==='function'&&gsSet().dispo?{dispo:+p.stock>0?1:0}:{}),...(p.vg&&p.va?{vg:p.vg,va:p.va,vm:!!p.vm}:{}),star:!!p.star,sord:p.sord||0,starAt:p.starAt||0});
/* Les réglages d'apparence (S.vit) voyagent dans le catalogue public, sur une ligne « id −1 » jamais en vente : les visiteurs les lisent sans droit supplémentaire */
function publicCatalog(){const L=S.products.filter(p=>p.web===true&&p.aud!=='pro').map(pubItem);const PB=S.mtun&&S.mtun.pub,SO=S.soc||{},V=Object.assign({},S.vit||{},{_soc:['nom','forme','capital','siren','siret','tva','rcs','dirigeant','qualite','adresse','cp','ville','pays','tel','email','web','delai','penalites','delaiCmd'].reduce((o,k)=>{if(SO[k])o[k]=SO[k];return o},{})},S.soc&&S.soc.logo?{_logo:S.soc.logo,_logoMark:S.soc.logoMark||''}:{},{_seo:{cats:SEO.cats||{},redirs:(SEO.redirs||[]).slice(0,500).map(r=>({from:r.from,to:r.to}))}},PB?{_pro:{popup:PB.popup||null,devisBtn:PB.devisBtn!==false,pages:(PB.pages||[]).map(g=>({slug:g.slug,titre:g.titre,sous:g.sous||'',texte:g.texte||'',img:g.img||'',bouton:g.bouton||'',on:g.on!==false,fin:g.fin||''}))}}:{});if(Object.keys(V).length)L.push({id:-1,ref:'',name:'',cat:'',url:'',price:0,stock:0,web:false,_vit:V});return L}
function proCatalog(){return S.products.filter(p=>p.web===true&&p.aud==='pro').map(pubItem)}
window.AO_PRO=()=>!!(cloud.client&&cloud.client.role==='Client pro');
function saveSoon(){if(!cloud.member)return;clearTimeout(cloud.timer);cloud.timer=setTimeout(saveNow,1200)}
function setSaved(t,bad){let b=document.getElementById('saveBadge');if(!b){b=document.createElement('span');b.id='saveBadge';b.className='savebadge';const top=document.querySelector('.top');top&&top.insertBefore(b,document.getElementById('uTile'))}b.textContent=t;b.classList.toggle('bad',!!bad);b.title=bad?'Vérifiez la connexion internet ; l\'appli réessaie à la prochaine modification':'Toutes les modifications sont enregistrées dans la base Avenir Origin'}
/* ---- Fiabilité à plusieurs : fusion par fiche + version par rubrique (v10) ----
   Chaque rubrique (clients, ventes…) a un numéro de version. On n'écrit que si personne ne l'a changée depuis
   notre dernière lecture ; sinon on relit, on rejoue NOS modifications fiche par fiche sur la version du serveur,
   et on réessaie. Les fiches des collègues ne sont donc jamais écrasées. */
cloud.base={};cloud.rev={};cloud.pulling=false;cloud.pendingRender=false;
const KLAB={vit:'Apparence de la boutique',dimp:'Imports Google Drive',cdocs:'Documents clients reçus',releves:'Extraits de compte PDF',boite:'Boîte à factures',adocs:'Achats fournisseurs (DF/CF/FF)',products:'Produits',clients:'Tiers (clients)',suppliers:'Fournisseurs',orders:'Commandes boutique',purchases:'Réassort (BC)',ecr:'Comptabilité',rec:'Charges récurrentes',mvts:'Banque',opps:'Opportunités',campaigns:'Marketing',tickets:'Service client',leaves:'Congés',staff:'Salariés',mos:'Production',boms:'Nomenclatures',avoirs:'Avoirs boutique',charges:'Charges',soc:'Réglages société',sdocs:'Documents société',log:'Journal de connexion',efStat:'E-facturation',erSent:'E-reporting',refMap:'Références fournisseurs',roles:'Droits',misc:'Réglages',vdocs:'Ventes (devis, commandes, factures)',mcamps:'E-mailing : campagnes',mlists:'E-mailing : listes',mtpls:'E-mailing : modèles',msets:'E-mailing : réglages',mauto:'E-mailing : automatiques',mtun:'Tunnels de vente',mpromo:'Codes promo',minv:'Inventaires',mproj:'Projets (chantiers)'};
const isList=Array.isArray;
function idsOf(arr){const seen={};return arr.map(x=>{if(x&&typeof x==='object'&&x.id!=null)return'i:'+x.id;if(x&&typeof x==='object'&&x.n!=null)return'n:'+x.n;const j='j:'+JSON.stringify(x);seen[j]=(seen[j]||0)+1;return j+'#'+seen[j]})}
function itemsOf(v){const m=new Map();if(isList(v)){const ids=idsOf(v);v.forEach((x,i)=>m.set(ids[i],x))}else if(v&&typeof v==='object')Object.keys(v).forEach(k=>m.set('k:'+k,v[k]));return m}
const J=x=>JSON.stringify(x);
function vDiff(base,loc){const B=itemsOf(base),L=itemsOf(loc),up=[],del=[];L.forEach((x,id)=>{if(!B.has(id)||J(B.get(id))!==J(x))up.push([id,x,B.has(id)])});B.forEach((x,id)=>{if(!L.has(id))del.push([id,x])});return{up,del}}
function applyDiff(server,d,arr){if(arr){const a=[...(isList(server)?server:[])],ids=idsOf(a),ix=new Map(ids.map((id,i)=>[id,i]));
  d.del.forEach(([id])=>{if(ix.has(id))a[ix.get(id)]=undefined});d.up.forEach(([id,x])=>{if(ix.has(id)&&a[ix.get(id)]!==undefined)a[ix.get(id)]=x;else a.push(x)});return a.filter(x=>x!==undefined)}
 const o={...(server&&typeof server==='object'&&!isList(server)?server:{})};d.del.forEach(([id])=>delete o[id.slice(2)]);d.up.forEach(([id,x])=>o[id.slice(2)]=x);return o}
const itLab=x=>x&&typeof x==='object'?String(x.num||x.name||x.ref||x.lib||x.title||x.subject||x.objet||x.nom||x.id||x.n||'').slice(0,120):String(x).slice(0,120);
/* Deux personnes créent une fiche au même moment avec le même numéro interne : la nôtre prend le suivant, et ses liens suivent */
function resolveIds(k,d,server){const S0=itemsOf(server),mine=d.up.filter(([id,x,had])=>!had&&S0.has(id)&&id.startsWith('i:')&&typeof x.id==='number');if(!mine.length)return false;
 const loc=getKey(k);let mx=Math.max(0,...(isList(server)?server:[]).map(x=>+x.id||0),...(isList(loc)?loc:[]).map(x=>+x.id||0));
 mine.forEach(e=>{const old=e[1].id,nw=++mx,o=isList(loc)&&loc.find(x=>x.id===old&&J(enc(x))===J(e[1]));if(o)o.id=nw;e[1]={...e[1],id:nw};e[0]='i:'+nw;
  const re=(list,f)=>(list||[]).forEach(x=>{if(x&&x[f]===old)x[f]=nw});
  if(k==='clients'){re(S.orders,'client');re(S.vdocs,'client');re(S.opps,'client');re(S.tickets,'client');re(S.clients,'link')}
  if(k==='products'){[S.orders,S.vdocs,S.opps,S.purchases].forEach(L=>(L||[]).forEach(z=>re(z.lines,'pid')))}
  if(k==='orders')re(S.avoirs,'orderId');
  toast('Deux fiches créées au même moment : la vôtre a reçu le numéro '+nw)});return true}
/* Deux factures validées au même moment avec le même numéro : la nôtre prend le numéro suivant (numérotation sans doublon) */
function fixNums(k,merged,d){if((k!=='vdocs'&&k!=='adocs')||!isList(merged))return merged;const mineIds=new Set(d.up.map(e=>e[0]));
 merged.forEach(x=>{if(!x.num||!mineIds.has('i:'+x.id))return;if(!merged.some(y=>y!==x&&y.num===x.num))return;const pre=x.num.slice(0,x.num.lastIndexOf('-')+1),old=x.num;
  const n=Math.max(0,...merged.filter(y=>y.num&&y.num.startsWith(pre)).map(y=>+y.num.slice(pre.length)||0))+1;x.num=pre+String(n).padStart(4,'0');
  const o=(S.vdocs||[]).find(y=>y.id===x.id);if(o)o.num=x.num;toast('Numéro ajusté : '+old+' → '+x.num+' (un collègue a validé au même moment)')});return merged}
/* Remplace le contenu local par la version fusionnée en gardant les mêmes objets (les écrans ouverts restent valides) */
function inPlace(k,next){const cur=getKey(k);
 if(k==='misc'||k==='roles'||cur!==S[k]){setKey(k,dec(next));return}
 if(isList(cur)&&isList(next)){const nd=dec(next),ci=idsOf(enc(cur)),ni=idsOf(next),cm=new Map(ci.map((id,i)=>[id,cur[i]])),out=[];
  ni.forEach((id,i)=>{const o=cm.get(id);if(o&&typeof o==='object'){if(J(enc(o))!==J(next[i])){Object.keys(o).forEach(p=>delete o[p]);Object.assign(o,nd[i])}out.push(o)}else out.push(nd[i])});cur.splice(0,cur.length,...out);return}
 if(cur&&typeof cur==='object'&&!isList(cur)&&next&&typeof next==='object'){const nd=dec(next);Object.keys(cur).forEach(p=>{if(!(p in nd))delete cur[p]});Object.assign(cur,nd);return}
 setKey(k,dec(next))}
const lastJ=k=>cloud.base[k]===undefined?undefined:J(cloud.base[k]);
async function saveKey(k){const loc=enc(getKey(k));if(lastJ(k)===J(loc))return false;const base=cloud.base[k],arr=isList(loc),d=vDiff(base,loc);
 let rev=cloud.rev[k]??-1,data=loc,merged=false;
 const log=[...d.up.map(([id,x,had])=>({item:id,action:had?'modification':'ajout',label:itLab(x)})),...d.del.map(([id,x])=>({item:id,action:'suppression',label:itLab(x)}))].slice(0,100);
 for(let t=0;t<5;t++){
  const r=await sb.rpc('ao_save',{p_key:k,p_data:data,p_rev:rev,p_log:log,p_who:(me()||{}).name||''});if(r.error)throw r.error;
  if(r.data!=null){cloud.rev[k]=r.data;cloud.base[k]=JSON.parse(J(data));if(merged){const now=enc(getKey(k)),during=vDiff(loc,now);inPlace(k,applyDiff(data,during,arr))}return merged}
  const s=await sb.from('ao_docs').select('data,rev').eq('key',k).maybeSingle();if(s.error)throw s.error;
  const sv=s.data?s.data.data:(arr?[]:{});rev=s.data?s.data.rev:-1;resolveIds(k,d,sv);data=fixNums(k,applyDiff(sv,d,arr),d);merged=true}
 throw new Error('trop de modifications simultanées, réessai automatique')}
async function saveNow(){if(!cloud.member||!sb)return;if(cloud.saving||cloud.pulling){cloud.dirty=true;return}cloud.saving=true;let any=false,mg=false;
 try{if(await saveProducts())any=true;for(const k of KEYS){if(k==='products')continue;if(k==='roles'&&!(me()&&me().role==='Gérant'))continue;if(lastJ(k)===J(enc(getKey(k))))continue;any=true;if(await saveKey(k))mg=true}
  const pc=enc(publicCatalog()),ps=J(pc);if(cloud.last.public_catalog!==ps){const r=await sb.from('ao_docs').upsert([{key:'public_catalog',data:pc,updated_at:new Date().toISOString()}],{onConflict:'key'});if(r.error)throw r.error;cloud.last.public_catalog=ps;any=true}const pk=enc(proCatalog()),pks=J(pk);if(cloud.last.pro_catalog!==pks){const r2=await sb.from('ao_docs').upsert([{key:'pro_catalog',data:pk,updated_at:new Date().toISOString()}],{onConflict:'key'});if(!r2.error){cloud.last.pro_catalog=pks;any=true}}
  if(any)setSaved(mg?'Enregistré · fusionné avec un collègue':'Enregistré');if(mg)softRender()}
 catch(e){setSaved('Non enregistré : '+(e.message||'réseau'),true);cloud.dirty=true}
 cloud.saving=false;if(cloud.dirty){cloud.dirty=false;saveSoon()}}
/* Récupère toutes les 15 s les modifications des collègues et les intègre sans perdre les vôtres */
function softRender(){const a=document.activeElement,typing=a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName);if(S.mode==='adm'&&S.me&&!$('#ov').classList.contains('on')&&!typing){renderAdm();cloud.pendingRender=false}else cloud.pendingRender=true}
async function pull(){if(!cloud.member||!sb||cloud.saving||cloud.pulling||document.hidden)return;cloud.pulling=true;let n=0;
 try{const r=await sb.from('ao_docs').select('key,rev');if(r.error)throw r.error;const ch=(r.data||[]).filter(x=>KEYS.includes(x.key)&&x.key!=='products'&&x.rev!==cloud.rev[x.key]).map(x=>x.key);
  if(ch.length){const s=await sb.from('ao_docs').select('key,data,rev').in('key',ch);if(s.error)throw s.error;
   for(const x of s.data||[]){const k=x.key,loc=enc(getKey(k)),arr=isList(loc),mine=cloud.base[k]===undefined?{up:[],del:[]}:vDiff(cloud.base[k],loc);resolveIds(k,mine,x.data);
    const merged=fixNums(k,applyDiff(x.data,mine,arr),mine);cloud.base[k]=x.data;cloud.rev[k]=x.rev;inPlace(k,merged);if(mine.up.length||mine.del.length)cloud.dirty=true;n++}}}
 catch(e){}
 try{n+=await pullProducts()}catch(e){}
 cloud.pulling=false;if(n){softRender();if(cloud.dirty){cloud.dirty=false;saveSoon()}}}
setInterval(pull,15000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pull()});
window.addEventListener('focus',()=>pull());
document.addEventListener('click',()=>{if(cloud.pendingRender&&!$('#ov').classList.contains('on'))setTimeout(()=>{if(cloud.pendingRender)softRender()},50)});
/* Journal des modifications (Utilisateurs & droits) */
async function histView(){open('<h2>Journal des modifications</h2><p class="est">Chargement…</p>');$('#dlg').classList.add('wide');
 const r=await sb.from('ao_history').select('at,who,key,action,label').order('at',{ascending:false}).limit(400);
 if(r.error){$('#dlg').innerHTML='<button class="x" data-act="close" aria-label="Fermer">✕</button><h2>Journal des modifications</h2><p class="est">Journal indisponible : '+esc(r.error.message)+'</p>';return}
 const L=r.data||[],who=[...new Set(L.map(x=>x.who).filter(Boolean))],keys=[...new Set(L.map(x=>x.key))];
 const rows=f=>L.filter(x=>(!f.w||x.who===f.w)&&(!f.k||x.key===f.k)).map(x=>`<tr><td>${new Date(x.at).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})}</td><td>${esc(x.who||'—')}</td><td>${esc(KLAB[x.key]||x.key)}</td><td>${x.action==='suppression'?'<b style="color:var(--bad)">suppression</b>':x.action==='ajout'?'<b style="color:var(--ok)">ajout</b>':'modification'}</td><td>${esc(x.label||'')}</td></tr>`).join('')||'<tr><td colspan="5" class="est">Aucune modification enregistrée.</td></tr>';
 $('#dlg').innerHTML='<button class="x" data-act="close" aria-label="Fermer">✕</button>'+`<h2>Journal des modifications</h2><p class="sub">Les 400 dernières modifications : qui, quand, quelle rubrique, quelle fiche.</p>
 <div class="tools"><select id="hjw" style="width:auto"><option value="">Toutes les personnes</option>${who.map(w=>`<option>${esc(w)}</option>`).join('')}</select><select id="hjk" style="width:auto"><option value="">Toutes les rubriques</option>${keys.map(k=>`<option value="${esc(k)}">${esc(KLAB[k]||k)}</option>`).join('')}</select></div>
 <div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Qui</th><th>Rubrique</th><th>Action</th><th>Fiche</th></tr></thead><tbody id="hjb">${rows({})}</tbody></table></div>`;
 const up=()=>{$('#hjb').innerHTML=rows({w:$('#hjw').value,k:$('#hjk').value})};$('#hjw').onchange=up;$('#hjk').onchange=up}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-act="histview"]');if(!b)return;e.stopImmediatePropagation();histView()},true);
{const _uv=usersView;usersView=function(){return _uv.apply(this,arguments)+`<div class="box" style="margin-top:18px"><h3>Journal des modifications</h3><p class="sub" style="margin-bottom:8px">Qui a ajouté, modifié ou supprimé quoi, et quand. Les enregistrements de plusieurs personnes en même temps sont fusionnés fiche par fiche : personne n'écrase le travail d'un autre.</p><button data-act="histview">Ouvrir le journal</button></div>`}}

/* ---- Sauvegardes (v11) : chaque nuit + à la demande, export Excel, restauration par le Président ---- */
const bkDate=d=>new Date(d).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'});
const bkCell=v=>v==null?'':typeof v==='object'?(typeof v.__d==='number'&&Object.keys(v).length===1?new Date(v.__d):JSON.stringify(v)):v;
async function bkXlsx(docs,members,name){const X=await getXLSX(),wb=X.utils.book_new(),used=new Set();
 const sheet=(label,rows)=>{let n=label.replace(/[\\/?*\[\]:]/g,' ').slice(0,31),i=2;while(used.has(n))n=label.slice(0,28)+' '+i++;used.add(n);const ws=X.utils.aoa_to_sheet(rows.length?rows:[['(vide)']],{cellDates:true});X.utils.book_append_sheet(wb,ws,n)};
 const sum=[['Rubrique','Nombre de lignes']];
 Object.keys(docs).sort((a,b)=>(KLAB[a]||a).localeCompare(KLAB[b]||b,'fr')).forEach(k=>{const v=docs[k],lab=KLAB[k]||k;
  if(Array.isArray(v)){const cols=[...new Set(v.flatMap(x=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x):['valeur']))];sheet(lab,[cols,...v.map(x=>cols.map(c=>bkCell(x&&typeof x==='object'&&!Array.isArray(x)?x[c]:x)))]);sum.push([lab,v.length])}
  else if(v&&typeof v==='object'){sheet(lab,[['Champ','Valeur'],...Object.keys(v).map(c=>[c,bkCell(v[c])])]);sum.push([lab,Object.keys(v).length])}});
 if(members&&members.length){const cols=[...new Set(members.flatMap(Object.keys))];sheet('Comptes',[cols,...members.map(m=>cols.map(c=>bkCell(m[c])))]);sum.push(['Comptes',members.length])}
 const ws=X.utils.aoa_to_sheet(sum);ws['!cols']=[{wch:36},{wch:18}];X.utils.book_append_sheet(wb,ws,'Sommaire');wb.SheetNames.unshift(wb.SheetNames.pop());
 const buf=X.write(wb,{bookType:'xlsx',type:'array',cellDates:true});await dlFn.save({filename:name,data:new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})})}
async function bkView(){open('<h2>Sauvegardes</h2><p class="est">Chargement…</p>');$('#dlg').classList.add('wide');
 const r=await sb.rpc('ao_backup_list'),pres=me()&&me().role==='Gérant';
 const L=r.error?[]:(r.data||[]);
 $('#dlg').innerHTML='<button class="x" data-act="close" aria-label="Fermer">✕</button>'+`<h2>Sauvegardes</h2><p class="sub">Une copie complète de toutes les données est faite <b>chaque nuit vers 3 h</b> (les 35 dernières sont gardées, environ un mois). Vous pouvez aussi en faire une à la main avant une grosse modification. Chaque sauvegarde se télécharge en Excel : un onglet par rubrique.</p>
 ${r.error?`<p class="est" style="color:var(--bad)">Sauvegardes indisponibles : ${esc(r.error.message)}</p>`:''}
 <div class="row"><button class="pri" data-bk="now">Sauvegarder maintenant</button><button data-bk="xlsnow">Exporter les données actuelles en Excel</button></div>
 <div class="scroll" style="margin-top:10px"><table class="stack"><thead><tr><th>Date</th><th>Type</th><th>Par</th><th class="num">Taille</th><th></th></tr></thead><tbody>${L.map(b=>`<tr><td>${bkDate(b.at)}</td><td>${esc(b.kind)}</td><td>${esc(b.who||'')}</td><td class="num">${Math.max(1,Math.round(b.taille/1024))} Ko</td><td style="white-space:nowrap"><button data-bk="xls:${b.id}" style="min-height:36px">Excel</button> <button data-bk="json:${b.id}" style="min-height:36px">Fichier complet</button>${pres?` <button data-bk="rest:${b.id}" style="min-height:36px">Restaurer…</button>`:''}</td></tr>`).join('')||'<tr><td colspan="5" class="est">Aucune sauvegarde pour l\'instant.</td></tr>'}</tbody></table></div>
 <p class="est">« Fichier complet » (.json) sert à tout remettre en place si besoin. La restauration est réservée au Président ; l'état actuel est d'abord sauvegardé automatiquement.</p>`}
async function bkGet(id){const r=await sb.from('ao_backups').select('at,data').eq('id',id).maybeSingle();if(r.error||!r.data)throw new Error(r.error?r.error.message:'introuvable');return r.data}
async function bkRestoreDlg(id){const b=await bkGet(id),keys=Object.keys(b.data.docs||{}).sort((x,y)=>(KLAB[x]||x).localeCompare(KLAB[y]||y,'fr'));
 $('#dlg').innerHTML='<button class="x" data-act="close" aria-label="Fermer">✕</button>'+`<h2>Restaurer la sauvegarde du ${bkDate(b.at)}</h2><p class="sub">Cochez les rubriques à remettre <b>dans l'état de cette date</b>. Tout ce qui a été saisi depuis dans ces rubriques sera remplacé. L'état actuel est sauvegardé juste avant, pour pouvoir revenir en arrière.</p>
 <div class="g2">${keys.map(k=>`<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-bkk="${esc(k)}"> ${esc(KLAB[k]||k)} <small class="est">(${Array.isArray(b.data.docs[k])?b.data.docs[k].length+' lignes':'réglages'})</small></label>`).join('')}</div>
 <div class="row"><button class="acc" data-bk="go:${id}">Restaurer les rubriques cochées</button><button data-bk="back">Retour</button></div><p class="est" id="bkmsg"></p>`}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-bk],[data-act="bkview"]');if(!b)return;e.stopImmediatePropagation();
 if(b.dataset.act==='bkview')return bkView();const[a,id]=b.dataset.bk.split(':');
 try{
  if(a==='now'){b.disabled=true;b.textContent='Sauvegarde…';await saveNow();const r=await sb.rpc('ao_backup',{p_kind:'manuelle',p_who:(me()||{}).name||''});if(r.error)throw r.error;toast('Sauvegarde faite');return bkView()}
  if(a==='xlsnow'){toast('Préparation du fichier Excel…');const docs={};KEYS.forEach(k=>docs[k]=enc(getKey(k)));await bkXlsx(docs,cloud.members,'Avenir Origin données '+new Date().toISOString().slice(0,10)+'.xlsx');return}
  if(a==='xls'){toast('Préparation du fichier Excel…');const x=await bkGet(+id);await bkXlsx(x.data.docs||{},x.data.members||[],'Avenir Origin sauvegarde '+new Date(x.at).toISOString().slice(0,16).replace('T',' ').replace(':','h')+'.xlsx');return}
  if(a==='json'){const x=await bkGet(+id);await dlFn.save({filename:'Avenir Origin sauvegarde '+new Date(x.at).toISOString().slice(0,16).replace('T',' ').replace(':','h')+'.json',data:new Blob([JSON.stringify(x.data)],{type:'application/json'})});return}
  if(a==='rest')return bkRestoreDlg(+id);if(a==='back')return bkView();
  if(a==='go'){const keys=[...document.querySelectorAll('[data-bkk]:checked')].map(x=>x.dataset.bkk);if(!keys.length)return toast('Cochez au moins une rubrique');
   if(b.dataset.ok!=='1'){b.dataset.ok='1';b.textContent='Confirmer : remplacer '+keys.length+' rubrique(s)';return}
   b.disabled=true;$('#bkmsg').textContent='Restauration…';const r=await sb.rpc('ao_restore',{p_id:+id,p_keys:keys,p_who:(me()||{}).name||''});if(r.error)throw r.error;
   await pull();toast(r.data+' rubrique(s) restaurée(s)');close();renderAdm()}
 }catch(err){toast('Impossible : '+(err.message||err))}},true);
{const _uv2=usersView;usersView=function(){return _uv2.apply(this,arguments)+`<div class="box" style="margin-top:18px"><h3>Sauvegardes</h3><p class="sub" style="margin-bottom:8px">Copie complète chaque nuit vers 3 h, téléchargeable en Excel ; sauvegarde à la demande ; restauration rubrique par rubrique.</p><button data-act="bkview">Ouvrir les sauvegardes</button></div>`}}


/* ---- E-mailing (v13) : file d'envoi Supabase + fonction ao-mail (Brevo) ---- */
window.AO_MAIL={
 enqueue:async rows=>{const r=await sb.from('ao_mail_queue').insert(rows);if(r.error)throw r.error;return true},
 enqueue1:async row=>{const r=await sb.from('ao_mail_queue').insert([row]).select('id').single();if(r.error)throw new Error(r.error.message);return r.data.id},
 status:async id=>{const r=await sb.from('ao_mail_queue').select('status,error').eq('id',id).maybeSingle();return r.error?null:r.data},
 run:async()=>{const {data,error}=await sb.functions.invoke('ao-mail',{body:{action:'run'}});if(error){let b=null;try{b=await error.context.json()}catch(x){}throw new Error((b&&b.error)||error.message)}return data},
 ping:async()=>{const {data,error}=await sb.functions.invoke('ao-mail',{body:{action:'ping'}});if(error){let b=null;try{b=await error.context.json()}catch(x){}return{ok:false,error:(b&&b.error)||'Fonction e-mailing indisponible'}}return data},
 sms:async(items,opt)=>{const {data,error}=await sb.functions.invoke('ao-mail',{body:{action:'sms',items,...(opt||{})}});if(error){let b=null;try{b=await error.context.json()}catch(x){}throw new Error((b&&b.error)||error.message)}return data},
 stats:async()=>{const r=await sb.rpc('ao_mail_stats');if(r.error)throw r.error;return r.data},
 unsubs:async()=>{const r=await sb.from('ao_unsub').select('email').limit(10000);if(r.error)return[];return(r.data||[]).map(x=>x.email)},
 /* v28 : statuts e-mail (stop, pause, quarantaine, invalide) */
 statuts:async()=>{let r=await sb.from('ao_unsub').select('email,mode,until,reason,at,source').limit(20000);if(r.error){r=await sb.from('ao_unsub').select('email,at,source').limit(20000);if(r.error)return[];return(r.data||[]).map(x=>({...x,mode:'stop'}))}return r.data||[]},
 mark:async(email,mode,reason)=>{const r=await sb.from('ao_unsub').insert([{email:String(email).toLowerCase(),mode,reason:reason||null,source:'équipe'}]);if(r.error)throw new Error(r.error.message);return true},
 unmark:async email=>{const r=await sb.from('ao_unsub').delete().eq('email',String(email).toLowerCase()).in('mode',['quarantaine','invalide']);if(r.error)throw new Error(r.error.message);return true},
 hyg:async()=>{const r=await sb.from('ao_docs').select('data').eq('key','mhyg').maybeSingle();return r.data&&r.data.data||null},
 reeng:async()=>{const r=await sb.from('ao_mail_reeng').select('email,sent_at').limit(5000);return r.error?[]:r.data||[]}};
window.AO_SUBSCRIBE=async(email,source)=>{const r=await fetch('https://zbubfzdisxzfiqvowrss.supabase.co/functions/v1/ao-mail?a=s',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,consent:true,source:source||'boutique'})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Erreur');return true};

/* ---- v15 Produits : une ligne par produit (table ao_products) — 32 000 références sans tout réécrire à chaque modification ---- */
cloud.pBase=new Map();cloud.pTs=null;
const pSig=p=>JSON.stringify(enc(p));
/* Ouverture rapide (22/12) : le catalogue est gardé sur l'appareil, CHIFFRÉ (AES-256). La clé est dans ao_docs « cachekey », lisible par l'équipe connectée seulement :
   sans connexion, la copie est illisible. À la connexion on ne télécharge que les produits modifiés depuis. Sans copie : téléchargement complet, 6 paquets à la fois. */
const pcDb=()=>new Promise((ok,ko)=>{const q=indexedDB.open('ao-cache',1);q.onupgradeneeded=()=>q.result.createObjectStore('k');q.onsuccess=()=>ok(q.result);q.onerror=()=>ko(q.error)});
const pcDo=async(m,f)=>{const d=await pcDb();try{return await new Promise((ok,ko)=>{const x=d.transaction('k',m),q=f(x.objectStore('k'));x.oncomplete=()=>ok(q.result);x.onerror=x.onabort=()=>ko(x.error)})}finally{d.close()}};
const pcZip=async(b,z)=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(z?new CompressionStream('gzip'):new DecompressionStream('gzip'))).arrayBuffer());
async function pcKey(k){if(!window.crypto||!crypto.subtle||!window.indexedDB||!window.CompressionStream)return null;
 if(!k){const n=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));await sb.from('ao_docs').upsert([{key:'cachekey',data:{k:n}}],{onConflict:'key',ignoreDuplicates:true});const r=await sb.from('ao_docs').select('data').eq('key','cachekey').maybeSingle();k=r.data&&r.data.data&&r.data.data.k}
 return k?crypto.subtle.importKey('raw',Uint8Array.from(atob(k),c=>c.charCodeAt(0)),'AES-GCM',false,['encrypt','decrypt']):null}
async function pcRead(key){const c=await pcDo('readonly',o=>o.get('produits'));if(!c||c.v!==1)return null;const b=await crypto.subtle.decrypt({name:'AES-GCM',iv:c.iv},key,c.ct);return{ts:c.ts,lag:c.lag||0,rows:JSON.parse(new TextDecoder().decode(await pcZip(b,false)))}}
/* lag : si des produits venaient d'être modifiés au moment de la copie, on relit 5 minutes de marge la fois suivante */
async function pcWrite(key,sigs,ts,lag){const iv=crypto.getRandomValues(new Uint8Array(12)),z=await pcZip(new TextEncoder().encode('['+sigs.join(',')+']'),true),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,z);await pcDo('readwrite',o=>o.put({v:1,iv,ct,ts,lag},'produits'))}
const pcDrop=()=>pcDo('readwrite',o=>o.delete('produits')).catch(()=>{});
function loadMsg(t){const m=document.getElementById('lgmsg');if(m){m.textContent=t;m.style.color='var(--ok)'}else if(!S.me&&S.space==='adm'){let b=document.getElementById('ldmsg');if(!b){$('#view').innerHTML='<div class="login lgbox" role="status"><span class="lgk">'+ico('efac')+'</span><h2>Ouverture de la gestion</h2><p class="sub" id="ldmsg"></p></div>';b=document.getElementById('ldmsg')}b.textContent=t}}
async function prodChanges(ts){const out=[];for(let f=0;f<=6000;f+=1000){const r=await sb.from('ao_products').select('id,data,deleted,updated_at').gt('updated_at',ts).order('updated_at').order('id').range(f,f+999);if(r.error)throw r.error;out.push(...(r.data||[]));if((r.data||[]).length<1000)return out}return null}
async function prodAll(){const q=await sb.from('ao_products').select('id').order('id',{ascending:false}).limit(1);if(q.error)throw q.error;const mx=q.data&&q.data[0]?+q.data[0].id:0,T=Math.floor(mx/1000)+1,all=[];
 if(T>250){for(let f=0;;f+=1000){const r=await sb.from('ao_products').select('id,data').eq('deleted',false).order('id').range(f,f+999);if(r.error)throw r.error;(r.data||[]).forEach(x=>all.push(x.data));if((r.data||[]).length<1000)return all}}
 const R=new Array(T);let i=0,fin=0;await Promise.all(Array.from({length:6},async()=>{while(i<T){const k=i++;const r=await sb.from('ao_products').select('id,data').eq('deleted',false).gte('id',k*1000).lt('id',(k+1)*1000).order('id').limit(1000);if(r.error)throw r.error;R[k]=(r.data||[]).map(x=>x.data);fin++;loadMsg('Première ouverture sur cet appareil : catalogue '+Math.round(100*fin/T)+' %')}}));
 return R.flat()}
async function loadProducts(ck){let key=null,c=null,all=null,ts=null,redo=true;const now=Date.now();try{key=await pcKey(ck);if(key)c=await pcRead(key)}catch(e){c=null}
 if(c&&c.ts){const ch=await prodChanges(c.lag?new Date(new Date(c.ts).getTime()-c.lag).toISOString():c.ts);if(ch){ts=c.ts;all=c.rows;redo=ch.length>50;if(ch.length){const ix=new Map(all.map((p,i)=>[p.id,i])),del=new Set();ch.forEach(x=>{if(x.updated_at>ts)ts=x.updated_at;const i=ix.get(x.id);if(x.deleted){if(i!=null)del.add(x.id);return}del.delete(x.id);if(i!=null)all[i]=x.data;else{ix.set(x.id,all.length);all.push(x.data)}});if(del.size)all=all.filter(p=>!del.has(p.id))}}}
 if(!all){const m=await sb.from('ao_products').select('updated_at').order('updated_at',{ascending:false}).limit(1);if(m.error)throw m.error;ts=m.data&&m.data[0]?m.data[0].updated_at:null;all=await prodAll()}
 const sigs=all.map(x=>JSON.stringify(x));S.products=sigs.some(x=>x.includes('"__d"'))?dec(all):all;cloud.pBase=new Map(all.map((p,i)=>[p.id,sigs[i]]));cloud.pTs=ts;
 if(key&&ts)setTimeout(async()=>{try{if(redo)await pcWrite(key,sigs,ts,now-new Date(ts).getTime()<3e5?3e5:0);else{const n=sigs.length,q=await sb.from('ao_products').select('id',{head:true,count:'exact'}).eq('deleted',false).lte('updated_at',ts);if(!q.error&&q.count!=null&&q.count!==n&&cloud.pTs===ts)await pcDrop()}}catch(e){}},4000);
 return all.length}
async function saveProducts(){if(!Array.isArray(S.products))return false;if(cloud.pBlock){const t=await sb.from('ao_products').select('id',{head:true,count:'exact'});if(t.error){setSaved('Produits NON enregistrés en ligne : '+t.error.message,true);return false}cloud.pBlock=false;cloud.pBase=new Map();cloud.pTs=null}const up=[],seen=new Set(),who=(me()||{}).name||'';
 for(const p of S.products){if(!p||p.id==null)continue;seen.add(p.id);const b0=cloud.pBase.get(p.id);if(b0!==undefined&&JSON.stringify(p)===b0)continue;const sg=pSig(p);if(b0!==sg)up.push({id:p.id,data:JSON.parse(sg),deleted:false,who,_s:sg})}
 const del=[];cloud.pBase.forEach((v,id)=>{if(!seen.has(id))del.push(id)});if(!up.length&&!del.length)return false;
 for(let i=0;i<up.length;i+=500){const B=up.slice(i,i+500);const r=await sb.from('ao_products').upsert(B.map(({_s,...x})=>x),{onConflict:'id'});if(r.error)throw r.error;B.forEach(x=>cloud.pBase.set(x.id,x._s));if(up.length>1000)setSaved('Enregistrement des produits… '+Math.min(i+500,up.length)+' / '+up.length+' (ne fermez pas la page)')}
 for(let i=0;i<del.length;i+=500){const B=del.slice(i,i+500);const r=await sb.from('ao_products').update({deleted:true,who}).in('id',B);if(r.error)throw r.error;B.forEach(id=>cloud.pBase.delete(id))}
 if(up.length+del.length<=100){try{await sb.from('ao_history').insert([...up.map(x=>({key:'products',item:'i:'+x.id,action:'modification',label:String(x.data.ref||x.data.name||x.id).slice(0,120),who})),...del.map(id=>({key:'products',item:'i:'+id,action:'suppression',label:String(id),who}))])}catch(e){}}
 return true}
async function pullProducts(){if(!cloud.pTs)return 0;const r=await sb.from('ao_products').select('id,data,deleted,updated_at').gt('updated_at',cloud.pTs).order('updated_at').limit(2000);if(r.error||!r.data||!r.data.length)return 0;let n=0;
 const ix=new Map(S.products.map((p,i)=>[p.id,i]));
 for(const x of r.data){if(x.updated_at>cloud.pTs)cloud.pTs=x.updated_at;const i=ix.get(x.id),loc=i!=null?S.products[i]:null,sg=JSON.stringify(x.data);
  if(loc&&pSig(loc)!==cloud.pBase.get(x.id))continue; /* modifié ici et pas encore enregistré : le nôtre gagne */
  if(x.deleted){if(i!=null){S.products.splice(i,1);ix.clear();S.products.forEach((p,j)=>ix.set(p.id,j))}cloud.pBase.delete(x.id);n++;continue}
  if(cloud.pBase.get(x.id)===sg)continue;const d=dec(x.data);if(loc){Object.keys(loc).forEach(k=>delete loc[k]);Object.assign(loc,d)}else{S.products.push(d);ix.set(d.id,S.products.length-1)}cloud.pBase.set(x.id,sg);n++}
 return n}
window.AO_PHOTO=async items=>{if(!sb||!cloud.member)throw new Error('connexion requise');const {data,error}=await sb.functions.invoke('ao-photo',{body:{items}});if(error){let b=null;try{b=await error.context.json()}catch(x){}throw new Error((b&&b.error)||'fonction photos indisponible')}return data};
async function loadAll(){loadMsg('Lecture de vos données…');const r=await sb.from('ao_docs').select('key,data,rev');if(r.error)throw r.error;const got={},rv={};(r.data||[]).forEach(x=>{got[x.key]=x.data;rv[x.key]=x.rev});
 KEYS.forEach(k=>{if(k==='products')return;if(got[k]!==undefined){setKey(k,dec(got[k]));cloud.base[k]=got[k];cloud.rev[k]=rv[k]??0}else{delete cloud.base[k];cloud.rev[k]=-1}});
 if(got.public_catalog)cloud.last.public_catalog=JSON.stringify(got.public_catalog);
 const pMem=loadMembers(),pAcc=loadAccStatus();pMem.catch(()=>{});
 try{await loadProducts(got.cachekey&&got.cachekey.k)}catch(e){if(got.products!==undefined){setKey('products',dec(got.products))}setSaved('Catalogue : table produits indisponible ('+(e.message||'réseau')+')',true);cloud.pBlock=true}
 await pMem;syncFiches();await pAcc;await mergeInbox();enableApiRead();saveSoon();setTimeout(()=>{try{mLoadStats();mPing();setTimeout(mAutoRun,15000)}catch(e){}try{dvPing().then(()=>{if(DV.st&&DV.st.ok)dvSync(false)})}catch(e){}},3000)}
async function loadMembers(){const r=await sb.from('ao_members').select('*').order('id');if(r.error)throw r.error;cloud.members=r.data||[];
 S.users=cloud.members.map(m=>({id:m.id,name:m.name||m.email,email:m.email,role:m.role,on:m.active,last:null,uid:m.user_id,pw:!!m.user_id,ext:m.role==='Comptable'}))}
function syncFiches(){let n=0;const low=v=>String(v||'').trim().toLowerCase();
 (cloud.members||[]).filter(m=>['Client','Client pro'].includes(m.role)&&m.email).forEach(m=>{let ctHit=false;S.clients.forEach(y=>(y.contacts||[]).forEach(p=>{if(low(p.email)===low(m.email)){ctHit=true;if(m.user_id&&p.uid!==m.user_id)p.uid=m.user_id}}));let c=S.clients.find(y=>low(y.email)===low(m.email));if(!c&&ctHit)return;
  const adr=[m.address,[m.cp,m.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  if(!c){c={id:Math.max(0,...S.clients.map(y=>y.id))+1,name:m.company||m.name||m.email,contact:m.company?(m.name||''):'',type:m.company||m.role==='Client pro'?'Pro':'Particulier',email:m.email,tel:m.phone||'',adresse:adr,cp:m.cp||'',city:m.city||'',stage:'Prospect',notes:['Inscrit sur la boutique'],follow:''};S.clients.push(c);n++;return}
  [['tel',m.phone],['cp',m.cp],['city',m.city],['adresse',adr],['contact',m.company?m.name:'']].forEach(([k,v])=>{if(v&&!c[k]){c[k]=v}});
  if(m.role==='Client pro'&&c.type!=='Pro')c.type='Pro'});
 if(n)setTimeout(()=>toast(n+' nouveau(x) client(s) inscrit(s) sur la boutique'),900)}
async function loadAccStatus(){try{const r=await sb.rpc('ao_account_status');if(r.error||!Array.isArray(r.data))return;const m={};r.data.forEach(x=>{if(x.email)m[x.email]={last:x.last_sign_in,mc:!!x.must_change,inv:x.invited_at}});S.acc=m}catch(e){}}
async function mergeInbox(){if(cloud.member&&window.AO_PAY){try{const z=await window.AO_PAY.call({action:'sync'});if(z&&z.added)console.log('Stripe : '+z.added+' paiement(s) rattrapé(s)')}catch(e){}}const r=await sb.from('ao_inbox').select('*').eq('handled',false).order('id').limit(100);if(r.error||!r.data||!r.data.length)return;let n=0,bad=0;
 const txt=(v,m)=>String(v==null?'':v).replace(/[<>]/g,'').trim().slice(0,m);
 let nr=0;for(const x of r.data){const p=x.payload||{},email=txt(p.email,120).toLowerCase();
  if(p.kind==='retour'){if(typeof retFromInbox==='function'&&retFromInbox(p,x.created_at))nr++;else bad++;await sb.from('ao_inbox').update({handled:true}).eq('id',x.id);continue}
  /* Une commande venue d'internet n'est jamais crue sur parole : prix repris du catalogue, quantités bornées, statut « À vérifier » */
  const lines=(Array.isArray(p.lines)?p.lines:[]).slice(0,50).map(l=>({pid:+l.pid,qty:Math.floor(+l.qty)})).filter(l=>S.products.some(q=>q.id===l.pid&&q.web===true)&&l.qty>=1&&l.qty<=999);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!lines.length){bad++;await sb.from('ao_inbox').update({handled:true}).eq('id',x.id);continue}
  let c=S.clients.find(y=>y.email&&y.email.toLowerCase()===email);
  if(!c){c={id:Math.max(0,...S.clients.map(y=>y.id))+1,name:txt(p.name,120)||email,type:p.type==='Pro'?'Pro':'Particulier',email,city:txt(p.city,80),stage:'Prospect',notes:['Créé par une commande en ligne (à vérifier)'],follow:''};S.clients.push(c)}
  const isPro=c.type==='Pro'||(typeof isCo==='function'&&isCo(c));for(let z=lines.length-1;z>=0;z--){const q=P(lines[z].pid);if(q&&q.aud==='pro'&&!isPro)lines.splice(z,1)}if(!lines.length){bad++;await sb.from('ao_inbox').update({handled:true}).eq('id',x.id);continue}
  const pro=isPro&&+S.soc.remisePro>0,k=pro?1-S.soc.remisePro/100:1;
  /* code de réduction d'un tunnel : vérifié dans la base (bonne adresse, pas expiré, pas déjà pris), jamais repris de la commande */
  let kc=1,codeTxt='';if(p.code&&window.AO_TUN){try{const cc=await window.AO_TUN.code(txt(p.code,20).toUpperCase(),email);if(cc&&((!cc.used_at&&new Date(cc.expires_at)>new Date(x.created_at))||(p.sid&&cc.used_ref===p.sid))){kc=1-Math.max(0,Math.min(50,+cc.pct||0))/100;codeTxt=' · code '+cc.code+' (−'+cc.pct+' %)';if(!cc.used_at)await window.AO_TUN.useCode(cc.code,'commande '+x.id)}}catch(e){}}
  /* code promo de la boutique : même règle qu'au paiement (pourcentage, montant fixe réparti sur les lignes, livraison offerte) */
  let noPort=false;if(p.code&&!codeTxt){const cd=txt(p.code,20).toUpperCase(),PR=(S.mpromo||[]).find(z=>String(z.code||'').toUpperCase()===cd&&z.on!==false);if(PR){const d0=new Date(x.created_at).toISOString().slice(0,10);if((!PR.debut||d0>=PR.debut)&&(!PR.fin||d0<=PR.fin)){const hb=lines.reduce((t,l)=>t+l.qty*Math.round(P(l.pid).price*k*100)/100,0);if(PR.type==='pct')kc=1-Math.max(0,Math.min(90,+PR.val||0))/100;else if(PR.type==='eur'&&hb>0)kc=1-Math.max(0,Math.min(90,(+PR.val||0)/hb*100))/100;else if(PR.type==='port')noPort=true;codeTxt=' · code promo '+cd+' ('+(PR.type==='port'?'livraison offerte':PR.type==='eur'?'−'+PR.val+' € HT':'−'+PR.val+' %')+')'}}}
  const paidC=!!(p.paid&&p.sid);const o={id:Math.max(1000,...S.orders.map(y=>y.id))+1,client:c.id,date:new Date(x.created_at),status:paidC?'Payée':'À vérifier',paid:paidC,payRef:paidC?'Carte (Stripe) '+txt(p.sid,80)+' · '+(+p.amount||0).toFixed(2)+' € TTC':'',stk:false,carrier:'',track:'',web:true,lines:lines.map(l=>({pid:l.pid,qty:l.qty,pu:Math.round(P(l.pid).price*k*kc*100)/100})),note:codeTxt?('Remise'+codeTxt):undefined,cgv:p.cgv&&p.cgv.v?{v:txt(p.cgv.v,10),at:txt(p.cgv.at,30)}:paidC?{v:(S.vit&&S.vit.legal&&S.vit.legal.v)||'',at:new Date(x.created_at).toISOString(),via:'case obligatoire avant le paiement par carte'}:undefined};
  /* frais de livraison recalculés ici, jamais repris de la page */ try{const hh=o.lines.reduce((s2,l)=>s2+l.qty*l.pu,0),pv=noPort?0:typeof portOf==='function'?portOf(hh):0;if(pv>0){const pp=portProd();o.lines.push({pid:pp.id,qty:1,pu:pv})}}catch(e){}
  /* éco-participation DEEE : somme des produits, ligne à part (jamais incluse dans le prix) */ try{const ev=Math.round(o.lines.reduce((t,l)=>{const q=P(l.pid);return t+(q&&!q.svc&&+q.eco>0?(+q.eco)*l.qty:0)},0)*100)/100;if(ev>0&&typeof ecoProd==='function'){const ep=ecoProd();o.lines.push({pid:ep.id,qty:1,pu:ev})}}catch(e){}
  S.orders.push(o);n++;await sb.from('ao_inbox').update({handled:true}).eq('id',x.id)}
 if(nr)setTimeout(()=>toast(nr+' demande(s) de retour (Ventes → Retours)'),900);if(n)setTimeout(()=>toast(n+' commande(s) de la boutique à vérifier (Commandes)'),600);if(bad)setTimeout(()=>toast(bad+' commande(s) boutique illisible(s) ignorée(s)'),1400)}
async function loadPublic(){if(!sb)return;const r=await sb.from('ao_docs').select('data').eq('key','public_catalog').maybeSingle();if(!r.error&&r.data&&Array.isArray(r.data.data)){const all=dec(r.data.data),z=all.find(p=>p._vit);if(z){S.vit=z._vit;if(z._vit._soc&&!cloud.member)Object.assign(S.soc,z._vit._soc);if(z._vit._logo&&!S.soc.logo){S.soc.logo=z._vit._logo;S.soc.logoMark=z._vit._logoMark||'';try{lgFavicon()}catch(e){}}}if(!S.soc.logo){S.soc.logo='img/logo-avenir-origin.png';S.soc.logoMark='img/logo-symbole.png'}S.products=all.filter(p=>!p._vit);if(S.mode==='shop')renderShop()}}
async function loadProCatalog(){if(!sb||!window.AO_PRO())return;const r=await sb.from('ao_docs').select('data').eq('key','pro_catalog').maybeSingle();if(!r.error&&r.data&&Array.isArray(r.data.data)){const add=dec(r.data.data).filter(p=>!S.products.some(q=>q.id===p.id));if(add.length){if(proApplied){const k=1-proApplied/100;add.forEach(p=>p.price=Math.round(p.price*k*100)/100)}S.products.push(...add);if(S.mode==='shop')renderShop()}}}
window.AO_SYNCM=()=>syncMembers();
async function syncMembers(){if(!cloud.member||!sb||!rightOf('users'))return;for(const u of S.users){const m=cloud.members.find(x=>x.id===u.id);
  if(!m){const r=await sb.from('ao_members').insert({email:u.email.toLowerCase(),name:u.name,role:u.role,active:u.on}).select().single();if(!r.error){u.id=r.data.id;cloud.members.push(r.data)}else toast('Utilisateur non enregistré : '+r.error.message);continue}
  if(m.name!==u.name||m.role!==u.role||m.active!==u.on||m.email!==u.email){const r=await sb.from('ao_members').update({name:u.name,role:u.role,active:u.on,email:u.email.toLowerCase()}).eq('id',m.id).select().single();if(!r.error)Object.assign(m,r.data)}}}
const _renderAdm=renderAdm;renderAdm=function(){if(cloud.client){$('#side').hidden=true;$('#view').innerHTML='<div class="login lgbox"><span class="lgk">'+ico('efac')+'</span><h2>Espace réservé</h2><p class="sub">Votre compte client donne accès à la boutique et à vos commandes, pas à la gestion.</p><div class="row"><button class="pri" data-act="gohome">Retour à la boutique</button></div></div>';return}_renderAdm.apply(this,arguments);saveSoon();if(cloud.member&&S.tab==='users')syncMembers()};
const _renderShop=renderShop;renderShop=function(){_renderShop.apply(this,arguments);saveSoon()};
const CLIENT_ROLES=['Client','Client pro'];
async function afterSignIn(session){cloud.authMsg='';if(session&&S.space==='adm')loadMsg('Connexion…');if(!session){cloud.member=null;cloud.client=null;S.me=null;return render()}
 const c=await sb.rpc('ao_claim');const role=c.data;
 if(!role){cloud.authMsg='Ce compte ('+(session.user.email||'')+') est désactivé. Contactez Avenir Origin.';await sb.auth.signOut();cloud.member=null;cloud.client=null;S.me=null;render();return toast(cloud.authMsg)}
 if(CLIENT_ROLES.includes(role)){const r=await sb.from('ao_members').select('*').eq('user_id',session.user.id).maybeSingle();cloud.client=r.data||{email:session.user.email,role};cloud.member=null;S.me=null;applyPro();loadProCatalog();S.space='shop';S.mode='shop';close();render();renderAcct();cloud.mustChange=!!(session.user.user_metadata&&session.user.user_metadata.must_change);if(cloud.mustChange){setTimeout(mcDialog,300);return}return toast('Bienvenue'+(cloud.client.name?' '+cloud.client.name.split(' ')[0]:'')+(role==='Client pro'?' · prix pro appliqués':''))}
 if(!(await mfaGate(session)))return;
 try{await loadAll()}catch(e){cloud.authMsg='Lecture de la base impossible : '+(e.message||e);S.me=null;return render()}
 const m=cloud.members.find(x=>x.user_id===session.user.id);cloud.member=m;cloud.client=null;S.me=m.id;const u=me();u.last=new Date();
 S.cur={u:m.id,d:new Date(),f:new Date(),app:/Mobi|iPhone|Android/i.test(navigator.userAgent)?'Mobile':'Ordinateur',ecr:[]};S.log.push(S.cur);
 const toGestion=S.space==='adm'||S.mode!=='shop';S.space='adm';S.mode=toGestion?'adm':'shop';S.dd=null;lastAct=Date.now();close();render();renderAcct();setSaved('Enregistré');toast('Connecté : '+u.name+' ('+RL(u.role)+')');PKI=null;setTimeout(()=>pkOffer().catch(()=>{}),900)}
/* ---------- Anti-robot (Cloudflare Turnstile) : connexion, inscription, mot de passe oublié, Face ID. Clé publique du site ; la clé secrète est dans Supabase (Attack Protection) ---------- */
const ROB_KEY='0x4AAAAAAHN25-LtH9RZIbTO';
const robT={id:null,tok:'',wait:[],ld:null,box:null,bad:false};
const robGive=t=>{robT.tok=t;robT.wait.splice(0).forEach(f=>f())};
function robWarm(){if(!ROB_KEY||robT.id!=null||robT.ld)return robT.ld;robT.bad=false;
 robT.ld=new Promise((ok,ko)=>{if(window.turnstile)return ok();const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.async=true;s.onload=ok;s.onerror=ko;document.head.appendChild(s)}).then(()=>{
  if(!robT.box){robT.box=document.createElement('div');robT.box.id='capbox';robT.box.style.cssText='position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 14px);transform:translateX(-50%);z-index:2147483000';document.body.appendChild(robT.box)}
  robT.id=window.turnstile.render(robT.box,{sitekey:ROB_KEY,language:'fr',appearance:'interaction-only',callback:robGive,'expired-callback':()=>{robT.tok=''},'error-callback':()=>{robT.bad=true;robGive('')}})}).catch(()=>{robT.bad=true;robGive('')}).finally(()=>{robT.ld=null});return robT.ld}
async function robOpt(){if(!ROB_KEY)return{};if(robT.bad&&robT.id!=null){robT.bad=false;try{window.turnstile.reset(robT.id)}catch(e){}}await robWarm();
 if(!robT.tok&&!robT.bad)await new Promise(ok=>{robT.wait.push(ok);setTimeout(ok,60000)});
 const t=robT.tok;robT.tok='';if(t)setTimeout(()=>{try{window.turnstile.reset(robT.id)}catch(e){}},0);return t?{captchaToken:t}:{}}
const robMsg=e=>/captcha/i.test((e&&(e.code||''))+' '+(e&&e.message||''))?'Vérification anti-robot non passée : rechargez la page et réessayez (un bloqueur de publicité ou un VPN peut la gêner).':'';
/* ---------- Double authentification (code à 6 chiffres d'une appli d'authentification, Supabase MFA) ---------- */
async function mfaInfo(){try{const[f,a]=await Promise.all([sb.auth.mfa.listFactors(),sb.auth.mfa.getAuthenticatorAssuranceLevel()]);const tot=((f.data&&f.data.totp)||[]);return{ver:tot.filter(x=>x.status==='verified'),all:tot,aal:a.data&&a.data.currentLevel}}catch(e){return{ver:[],all:[],aal:'aal1',err:e}}}
async function mfaGate(session){const I=await mfaInfo();if(I.aal==='aal2')return true;
 try{const r=await sb.rpc('ao_mfa_state');if(r.data&&r.data.pk)return true}catch(e){}
 if(I.ver.length){mfaAsk(I.ver[0],session);return false}
 /* la base refuse la gestion sans le code : on lui demande si l'équipe doit l'activer */
 let req=false;try{const r=await sb.rpc('ao_mfa_state');req=!!(r.data&&r.data.req)}catch(e){}
 if(!req)return true;mfaEnroll(session,true);return false}
function mfaAsk(f,session,then){open(`<div class="lgdlg"><h2>🔐 Code de sécurité</h2><p>Ouvrez votre appli d'authentification (Google Authenticator, Microsoft Authenticator, ou « Mots de passe » de l'iPhone) et tapez le code à 6 chiffres affiché pour <b>Avenir Origin</b>.</p>
 <div class="fld"><label for="mfac">Code à 6 chiffres</label><input id="mfac" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" title="Code à 6 chiffres de votre appli d'authentification" style="font-size:24px;letter-spacing:6px;text-align:center"></div>
 <p class="est" id="mfam"></p><div class="row"><button class="pri" id="mfaok" title="Vérifie le code et ouvre la gestion">Valider</button><button id="mfaout" title="Annule la connexion">Annuler</button></div>
 <p class="est">Téléphone perdu ? Le dirigeant peut retirer la double authentification de votre compte (Supabase → Authentication → Users).</p></div>`);
 const go=async()=>{const c=($('#mfac').value||'').replace(/\D/g,'');if(c.length!==6)return $('#mfam').textContent='Tapez les 6 chiffres';$('#mfaok').disabled=true;$('#mfam').textContent='Vérification…';
  const r=await sb.auth.mfa.challengeAndVerify({factorId:f.id,code:c});if(r.error){$('#mfaok').disabled=false;$('#mfac').value='';$('#mfam').textContent='Code refusé : attendez le code suivant et réessayez';return}
  close();if(then)return then();const s2=(await sb.auth.getSession()).data.session;afterSignIn(s2||session)};
 $('#mfaok').onclick=go;$('#mfac').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go()}});$('#mfac').addEventListener('input',e=>{if(e.target.value.replace(/\D/g,'').length===6)go()});
 $('#mfaout').onclick=async()=>{close();await sb.auth.signOut();cloud.member=null;cloud.client=null;S.me=null;render()};setTimeout(()=>{const i=$('#mfac');i&&i.focus()},60)}
async function mfaEnroll(session,forced){const I=await mfaInfo();for(const f of I.all.filter(x=>x.status!=='verified')){try{await sb.auth.mfa.unenroll({factorId:f.id})}catch(e){}}
 const r=await sb.auth.mfa.enroll({factorType:'totp',friendlyName:'Avenir Origin '+new Date().toISOString().slice(0,10)});if(r.error)return toast('Activation impossible : '+r.error.message);
 const{id,totp}=r.data;open(`<div class="lgdlg"><h2>🔐 Activer la double authentification</h2>${forced?'<p><b>Votre entreprise l\'exige pour accéder à la gestion.</b></p>':''}
 <ol class="steps"><li>Installez une appli d'authentification si besoin (Google Authenticator, Microsoft Authenticator ; sur iPhone, « Mots de passe » sait aussi le faire).</li><li>Scannez ce QR code avec elle (sur le téléphone même : touchez « copier la clé » et collez-la dans l'appli).</li><li>Tapez le code à 6 chiffres qu'elle affiche.</li></ol>
 <div style="text-align:center;margin:8px 0"><img id="mfaqr" src="" alt="QR code de double authentification" width="190" height="190" style="background:#fff;padding:8px;border-radius:10px"></div>
 <p class="est" style="text-align:center;word-break:break-all">Clé : <code id="mfas">${esc(totp.secret)}</code> <button id="mfacp" title="Copie la clé pour la coller dans votre appli d'authentification">copier la clé</button></p>
 <div class="fld"><label for="mfac">Code à 6 chiffres</label><input id="mfac" inputmode="numeric" autocomplete="one-time-code" maxlength="6" title="Code affiché par votre appli d'authentification" style="font-size:24px;letter-spacing:6px;text-align:center"></div>
 <p class="est" id="mfam"></p><div class="row"><button class="pri" id="mfaok" title="Vérifie le code et active la double authentification">Activer</button><button id="mfax" title="${forced?'Annule la connexion':'Ferme sans activer'}">Annuler</button></div></div>`);
 $('#mfaqr').src=totp.qr_code;$('#mfacp').onclick=async()=>{try{await navigator.clipboard.writeText(totp.secret);toast('Clé copiée')}catch(e){toast('Copie impossible : recopiez la clé')}};
 $('#mfaok').onclick=async()=>{const c=($('#mfac').value||'').replace(/\D/g,'');if(c.length!==6)return $('#mfam').textContent='Tapez les 6 chiffres';$('#mfaok').disabled=true;
  const v=await sb.auth.mfa.challengeAndVerify({factorId:id,code:c});if(v.error){$('#mfaok').disabled=false;$('#mfam').textContent='Code refusé : vérifiez l\'heure du téléphone et réessayez';return}
  close();toast('Double authentification activée : un code sera demandé à chaque connexion');if(forced){const s2=(await sb.auth.getSession()).data.session;afterSignIn(s2||session)}else renderAdm()};
 $('#mfax').onclick=async()=>{close();try{await sb.auth.mfa.unenroll({factorId:id})}catch(e){}if(forced){await sb.auth.signOut();cloud.member=null;S.me=null;render()}}}
let MFAI=null;
function mfaBox(){if(!sb||!cloud.member)return'';if(!MFAI){mfaInfo().then(I=>{MFAI=I;if(S.tab==='soc')renderAdm()});return''}
 const on=MFAI.ver.length>0,boss=me()&&me().role==='Gérant';
 return`<div class="box" id="mfabox" style="margin:0 0 14px"><h3>🔐 Double authentification</h3><p class="est">Un code à 6 chiffres (appli d'authentification du téléphone) est demandé en plus du mot de passe. Même avec votre mot de passe, personne ne peut entrer sans votre téléphone. Avec Face ID ou l'empreinte, pas de code (réglage ci-dessous). Une fois connecté, le code n'est plus redemandé tant que vous ne vous déconnectez pas.</p>
 <p>Mon compte : <b style="color:${on?'var(--ok)':'var(--bad)'}">${on?'activée':'non activée'}</b></p><div class="row" style="flex-wrap:wrap">${on?'<button data-mfa="off" title="Retire la double authentification de votre compte (confirmation demandée)">Désactiver sur mon compte</button>':'<button class="pri" data-mfa="on" title="Affiche le QR code à scanner avec votre appli d\'authentification">Activer sur mon compte</button>'}</div>
 ${boss?`<label style="display:flex;gap:8px;align-items:flex-start;margin:12px 0 0"><input type="checkbox" data-mfa="req" ${S.soc.mfaReq?'checked':''} style="width:22px;height:22px;min-height:0;margin:0;flex:none" title="Chaque membre de l'équipe devra activer la double authentification à sa prochaine connexion"> Exiger la double authentification pour toute l'équipe (pas pour les clients de la boutique)</label><p class="est">Activez-la d'abord sur votre propre compte. Désactivée par défaut.</p><label style="display:flex;gap:8px;align-items:flex-start;margin:12px 0 0"><input type="checkbox" data-mfa="pk" ${S.soc.pkNoCode!==false?'checked':''} style="width:22px;height:22px;min-height:0;margin:0;flex:none" title="Coché : une connexion par Face ID ou empreinte ouvre la gestion sans code à 6 chiffres. Décoché : le code est demandé aussi après Face ID"> Face ID / empreinte dispense du code</label><p class="est">Coché par défaut : Face ID prouve déjà le téléphone et la personne. Le code reste demandé avec le mot de passe.</p>`:''}</div>`}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('button[data-mfa]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 if(b.dataset.mfa==='on'){MFAI=null;return mfaEnroll(null,false)}
 if(b.dataset.mfa==='off'){if(b.dataset.ok!=='1'){b.dataset.ok='1';b.textContent='Confirmer la désactivation';return}const I=await mfaInfo();if(I.aal!=='aal2')return toast('Reconnectez-vous avec votre code avant de désactiver');for(const f of I.ver){const r=await sb.auth.mfa.unenroll({factorId:f.id});if(r.error)return toast('Désactivation impossible : '+r.error.message)}MFAI=null;renderAdm();toast('Double authentification désactivée')}},true);
document.addEventListener('change',e=>{const t=e.target;if(!t||t.dataset.mfa!=='pk')return;S.soc.pkNoCode=t.checked;saveSoon();toast(t.checked?'Face ID / empreinte : plus de code à 6 chiffres':'Code à 6 chiffres demandé aussi après Face ID')},true);
document.addEventListener('change',e=>{const t=e.target;if(!t||t.dataset.mfa!=='req')return;if(t.checked&&!(MFAI&&MFAI.ver.length)){t.checked=false;return toast('Activez d\'abord la double authentification sur votre compte')}S.soc.mfaReq=t.checked;saveSoon();toast(t.checked?'Double authentification exigée pour l\'équipe dès la prochaine connexion':'Double authentification facultative')},true);
{const _socV=soc;soc=function(){const h=_socV.apply(this,arguments),i=h.indexOf('</h2>');return i<0?mfaBox()+h:h.slice(0,i+5)+mfaBox()+h.slice(i+5)}}
/* ---------- Face ID / empreinte (clé d'accès, Supabase passkeys, bêta) : le mot de passe reste toujours valable ---------- */
const pkLS={get(k){try{return localStorage.getItem('ao-pk-'+k)}catch(e){return null}},set(k,v){try{v==null?localStorage.removeItem('ao-pk-'+k):localStorage.setItem('ao-pk-'+k,v)}catch(e){}}};
/* la clé est liée au domaine avenir-origin.com : rien n'est proposé sur une autre adresse */
const pkCan=()=>!!(sb&&window.PublicKeyCredential&&window.isSecureContext&&typeof sb.auth.signInWithPasskey==='function'&&/(^|\.)avenir-origin\.com$/.test(location.hostname));
const pkAllowed=()=>{const u=cloud.member&&me();return !!(pkCan()&&u&&(u.role==='Gérant'||(S.soc&&S.soc.pkTeam)))};
const pkDevice=()=>{const u=navigator.userAgent;return /iPhone/.test(u)?'iPhone':/iPad/.test(u)?'iPad':/Android/.test(u)?(/SM-|Samsung/i.test(u)?'Samsung':'Téléphone Android'):/Mac/.test(u)?'Mac':/Windows/.test(u)?'PC Windows':'Ordinateur'};
function pkErr(e){if(robMsg(e))return robMsg(e);const t=((e&&(e.code||''))+' '+(e&&e.name||'')+' '+(e&&e.message||'')).toLowerCase(),s=e&&e.status;
 if(/previously_registered|invalidstate/.test(t))return'Cet appareil est déjà enregistré.';
 if(/notallowed|abort|ceremony|cancel/.test(t))return'Annulé, ou aucune clé enregistrée pour ce site sur cet appareil. Utilisez votre mot de passe.';
 if(/disabled|not_enabled|not enabled/.test(t)||s===404)return'Face ID / empreinte pas encore activé côté serveur. Utilisez votre mot de passe.';
 if(/challenge_expired|expired/.test(t))return'Délai dépassé : réessayez.';
 if(/credential_not_found|not found/.test(t))return'Cette clé n\'est plus enregistrée. Utilisez votre mot de passe.';
 return'Face ID / empreinte indisponible. Utilisez votre mot de passe.'}
let pkBusy=false;
async function pkSignIn(btn){if(pkBusy)return;pkBusy=true;const m=btn&&btn.closest('.login,.lgdlg').querySelector('#pkmsg');if(m)m.textContent='';if(btn)btn.disabled=true;
 try{const r=await sb.auth.signInWithPasskey({options:await robOpt()});if(r.error||!r.data||!r.data.session){if(m)m.textContent=pkErr(r.error);return}pkLS.set('on','1');await afterSignIn(r.data.session)}
 catch(e){if(m)m.textContent=pkErr(e)}finally{pkBusy=false;if(btn)btn.disabled=false}}
async function pkRegister(btn){if(pkBusy)return false;pkBusy=true;if(btn)btn.disabled=true;const bx=btn&&btn.closest('#pkask,#pkbox'),m=bx&&bx.querySelector('.pkm');if(m)m.textContent='';
 try{const r=await sb.auth.registerPasskey();if(r.error){const t=pkErr(r.error);if(/déjà enregistré/.test(t))pkLS.set('on','1');m?m.textContent=t:toast(t);return false}
  pkLS.set('on','1');pkLS.set('no',null);if(r.data&&r.data.id){pkLS.set('id',r.data.id);try{await sb.auth.passkey.update({passkeyId:r.data.id,friendlyName:pkDevice()+' · '+new Date().toLocaleDateString('fr-FR')})}catch(e){}}
  PKI=null;if(bx&&bx.id==='pkask')close();toast('Face ID / empreinte activé sur cet appareil');if(S.tab==='soc')renderAdm();return true}
 catch(e){const t=pkErr(e);m?m.textContent=t:toast(t);return false}finally{pkBusy=false;if(btn)btn.disabled=false}}
async function pkOffer(){if(!pkAllowed()||pkLS.get('on')||pkLS.get('no')||cloud.recovery)return;
 const r=await sb.auth.passkey.list();if(r.error||!cloud.member||$('#ov').classList.contains('on'))return;
 open(`<div class="lgdlg" id="pkask"><h2>Activer Face ID ou l'empreinte ?</h2><p>La prochaine fois, vous vous connecterez sur cet appareil avec votre visage ou votre doigt, sans taper le mot de passe. <b>Le mot de passe reste valable en secours.</b></p>
 <p class="est">Votre visage et votre empreinte ne quittent jamais l'appareil. À activer seulement sur un appareil à vous.</p><p class="est pkm" role="alert" style="color:var(--bad)"></p>
 <div class="row" style="flex-wrap:wrap"><button class="pri" data-pk="add" title="Enregistre cet appareil : Face ID, Touch ID ou empreinte vous est demandé une fois">Activer sur cet appareil</button><button data-pk="later" title="Ferme ; la question reviendra à la prochaine connexion">Plus tard</button><button data-pk="never" title="Ne plus poser la question sur cet appareil ; activable ensuite dans Réglages">Ne plus demander</button></div></div>`)}
let PKI=null;
function pkBox(){if(!pkAllowed())return'';if(PKI&&PKI.err&&Date.now()-PKI.t>10000)PKI=null;if(!PKI){sb.auth.passkey.list().then(r=>{PKI={t:Date.now(),err:r.error,list:Array.isArray(r.data)?r.data:[]};if(S.tab==='soc')renderAdm()}).catch(e=>{PKI={t:Date.now(),err:e,list:[]};if(S.tab==='soc')renderAdm()});return''}
 const boss=me().role==='Gérant',d=x=>x?new Date(x).toLocaleDateString('fr-FR'):'';
 return`<div class="box" id="pkbox" style="margin:0 0 14px"><h3>Face ID / empreinte</h3><p class="est">Connectez-vous avec votre visage ou votre doigt (iPhone, Android, Samsung, Mac). Le mot de passe reste valable en secours.</p>
 ${PKI.err?`<p style="color:var(--bad)">${esc(pkErr(PKI.err))}</p>`:`${PKI.list.length?'<ul style="list-style:none;padding:0;margin:0 0 10px">'+PKI.list.map(k=>`<li style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line,#ddd)"><span><b>${esc(k.friendly_name||'Appareil')}</b><br><span class="est">Ajouté le ${d(k.created_at)}${k.last_used_at?' · utilisé le '+d(k.last_used_at):''}</span></span><button data-pk="del" data-v="${esc(k.id)}" title="Cet appareil ne pourra plus se connecter avec Face ID ou l'empreinte (confirmation demandée)">Retirer</button></li>`).join('')+'</ul>':'<p>Aucun appareil enregistré.</p>'}
 <div class="row"><button class="pri" data-pk="add" title="Enregistre l'appareil que vous utilisez en ce moment">Activer sur cet appareil</button></div>`}<p class="est pkm" role="alert" style="color:var(--bad)"></p>
 ${boss?`<label style="display:flex;gap:8px;align-items:flex-start;margin:12px 0 0"><input type="checkbox" data-pk="team" ${S.soc.pkTeam?'checked':''} style="width:22px;height:22px;min-height:0;margin:0;flex:none" title="Propose Face ID / empreinte à chaque membre de l'équipe après sa connexion"> Proposer aussi à toute l'équipe</label><p class="est">Décoché : proposé au dirigeant seulement.</p>`:''}</div>`}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('button[data-pk]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();const a=b.dataset.pk;
 if(a==='in')return pkSignIn(b);if(a==='add')return pkRegister(b);if(a==='later')return close();if(a==='never'){pkLS.set('no','1');return close()}
 if(a==='del'){if(b.dataset.ok!=='1'){b.dataset.ok='1';b.textContent='Confirmer';return}b.disabled=true;const r=await sb.auth.passkey.delete({passkeyId:b.dataset.v});if(r.error){b.disabled=false;return toast('Retrait impossible : réessayez')}PKI=null;if(pkLS.get('id')===b.dataset.v){pkLS.set('on',null);pkLS.set('id',null)}renderAdm();toast('Appareil retiré. Supprimez aussi la clé dans les mots de passe du téléphone.')}},true);
document.addEventListener('change',e=>{const t=e.target;if(!t||t.dataset.pk!=='team')return;S.soc.pkTeam=t.checked;saveSoon();toast(t.checked?'Face ID / empreinte proposé à toute l\'équipe':'Face ID / empreinte proposé au dirigeant seulement')},true);
{const _socP=soc;soc=function(){const h=_socP.apply(this,arguments),i=h.indexOf('</h2>');return i<0?pkBox()+h:h.slice(0,i+5)+pkBox()+h.slice(i+5)}}
let proApplied=false;
function applyPro(){if(!cloud.client||cloud.client.role!=='Client pro'||proApplied)return;const r=Math.min(60,Math.max(0,parseFloat((S.soc&&S.soc.remisePro)||0)||0));if(!r)return;S.products.forEach(p=>p.price=Math.round(p.price*(1-r/100)*100)/100);proApplied=r}
function renderAcct(){const b=document.getElementById('acctBtn');if(!b)return;b.textContent=cloud.client?(cloud.client.name?cloud.client.name.split(' ')[0]:'Mon compte'):(cloud.member?'':'Se connecter');b.hidden=!!cloud.member}
function authDialog(mode){cloud.mode=mode||'login';open(loginView().replace('<div class="login lgbox">','<div class="lgdlg">'))}
async function acctView(tab){const c=cloud.client;if(!c)return authDialog('login');if(cloud.mustChange)return mcDialog();
 open(`<h2>Mon compte</h2><p class="sub">${[c.name,c.email].filter(Boolean).map(esc).join(' · ')} · ${c.role==='Client pro'?'Compte professionnel'+(proApplied?' (prix pro −'+proApplied+' %)':''):'Compte client'}</p>
 <div class="tools acctabs" role="tablist">${ACT.filter(([k])=>k!=='lst'||c.role==='Client pro').map(([k,l])=>`<button class="chip" role="tab" data-acct="${k}">${l}</button>`).join('')}</div><div id="acpane"><p class="est">Chargement…</p></div>`);
 $('#dlg').classList.add('wide');await loadAccount();await acctPrefill();{const sb2=$('#dlg .sub');if(sb2&&cloud.client.name&&!sb2.textContent.startsWith(cloud.client.name))sb2.innerHTML=esc(cloud.client.name)+' · '+sb2.innerHTML}if(MYAC&&MYAC.clients.length){const s=$('#dlg .sub');if(s)s.innerHTML+=' · '+MYAC.clients.map(x=>'<b>'+esc(x.name)+'</b>').join(', ')+(MYAC.me&&MYAC.me.fonction?' ('+esc(MYAC.me.fonction)+')':'')}acctTab(tab||'res')}
const ACT=[['res','Résumé'],['dev','Devis'],['cmd','Commandes'],['lst','Listes de chantier'],['fac','Factures'],['sav','SAV'],['coo','Coordonnées']];
let MYAC=null,acCur='res';
async function loadAccount(){const r=await sb.rpc('ao_my_account');MYAC=r.error?null:dec(r.data||{});
 if(MYAC){['clients','orders','avoirs','quotes','tickets','pending','vdocs'].forEach(k=>MYAC[k]=MYAC[k]||[]);MYAC.soc=MYAC.soc||{};INV=MYAC}}
const fd=d=>d?new Date(d).toLocaleDateString('fr-FR'):'';
function vCtx(fn){const b={soc:S.soc,vdocs:S.vdocs};S.soc={...S.soc,...((MYAC||INV||{}).soc||{})};S.vdocs=(MYAC||INV||{}).vdocs||[];try{return fn()}finally{S.soc=b.soc;S.vdocs=b.vdocs}}
const vCl=v=>{const A=MYAC||INV||{clients:[]};return A.clients.find(x=>x.id===v.client)||A.clients[0]||{name:cloud.client?cloud.client.name:''}};
const vCliStat=s=>({'Envoyé':['En attente de votre accord','#b7791f'],'Accepté':['Accepté','var(--ok)'],'Refusé':['Non retenu','var(--mute)'],'Expiré':['Expiré','var(--mute)'],'En cours':['En cours','#b7791f'],'Livrée':['Livrée','var(--ok)'],'Facturée':['Facturée','var(--ok)'],'Annulée':['Annulée','var(--mute)']})[s]||[s,'var(--mute)'];
const trackUrl=(car,n)=>{n=encodeURIComponent(n);car=String(car||'').toLowerCase();return/chrono/.test(car)?'https://www.chronopost.fr/tracking-no-cms/suivi-page?listeNumerosLT='+n:/dpd/.test(car)?'https://trace.dpd.fr/fr/trace/'+n:/gls/.test(car)?'https://gls-group.com/FR/fr/suivi-colis?match='+n:/ups/.test(car)?'https://www.ups.com/track?loc=fr_FR&tracknum='+n:/dhl/.test(car)?'https://www.dhl.com/fr-fr/home/suivi.html?tracking-id='+n:'https://www.laposte.fr/outils/suivre-vos-envois?code='+n};
function qDoc(q){const cl=(MYAC.clients[0]||{name:cloud.client.name||cloud.client.email});const disc=+q.disc||0;
 return{kind:'devis',type:0,num:q.ref||('D-'+(q.date?new Date(q.date).getFullYear():2026)+'-'+q.id),date:q.date?new Date(q.date):new Date(),due:q.date?plus(new Date(q.date),30):null,objet:q.title,disc,client:cl,
  lines:(q.lines||[]).map(l=>({name:l.name||'Article',ref:l.ref||'',qty:l.qty,pu:Math.round((+l.pu||0)*(1-disc)*100)/100,taux:l.taux??20})),orderRef:''}}
const qStat=q=>q.stage==='Signé'?['Accepté','var(--ok)']:q.stage==='Perdu'?['Non retenu','var(--mute)']:(q.date&&plus(new Date(q.date),30)<new Date()?['Expiré','var(--mute)']:['En attente de votre accord','#b7791f']);
function acctTab(k){acCur=k;document.querySelectorAll('[data-acct]').forEach(b=>b.classList.toggle('on',b.dataset.acct===k));const el=document.getElementById('acpane');if(!el)return;const c=cloud.client;
 if(k==='coo'){el.innerHTML=` <form id="acf"><div class="g2"><div class="fld"><label for="ac_n">Nom et prénom</label><input id="ac_n" value="${esc(c.name||'')}"></div><div class="fld"><label for="ac_c">Société (facultatif)</label><input id="ac_c" value="${esc(c.company||'')}"></div></div>
 <div class="fld"><label for="ac_a">Adresse de livraison</label><input id="ac_a" value="${esc(c.address||'')}"></div><div class="g2"><div class="fld"><label for="ac_p">Code postal</label><input id="ac_p" value="${esc(c.cp||'')}"></div><div class="fld"><label for="ac_v">Ville</label><input id="ac_v" value="${esc(c.city||'')}"></div></div>
 <div class="fld"><label for="ac_t">Téléphone</label><input id="ac_t" type="tel" value="${esc(c.phone||'')}"></div><div class="row"><button class="pri">Enregistrer</button><button type="button" data-act="logout">Se déconnecter</button></div></form>
 ${c.role==='Client'?'<p class="est" style="margin-top:12px">Vous êtes un professionnel ? Écrivez-nous à '+esc((S.soc&&S.soc.email)||'contact@avenir-origin.com')+' pour activer vos prix pro.</p>':''}`;return}
 if(k==='lst'){el.innerHTML='<div id="qolst"></div>';if(typeof qoLists==='function')qoLists($('#qolst'));return}
 if(!MYAC){el.innerHTML='<p class="est">Votre espace est momentanément indisponible. Réessayez dans un instant.</p>';return}
 const none=t=>`<p class="est">${t}${!MYAC.clients.length?' Si vous êtes déjà client chez nous, vérifiez que votre compte utilise l\'e-mail que nous connaissons, ou écrivez-nous à '+esc(MYAC.soc.email||'contact@avenir-origin.com')+'.':''}</p>`;
 if(k==='fac'){el.innerHTML='<div id="myinv"></div>';renderInvoices();return}
 if(k==='dev'){const Q=[...MYAC.quotes].sort((a,b)=>(b.date?+new Date(b.date):b.id)-(a.date?+new Date(a.date):a.id)),VQ2=MYAC.vdocs.filter(v=>v.t==='D').sort((a,b)=>new Date(b.date)-new Date(a.date));
  const vh=VQ2.map(v=>vCtx(()=>{const T=vTot(v),[st,col]=vCliStat(vStat(v));return`<div><span><b>Devis ${esc(v.num)}</b> · ${fd(v.date)}<br><small>${esc(v.objet||'')} · <b style="color:${col}">${st}</b>${vStat(v)==='Envoyé'?' · valable jusqu\'au '+fd(plus(new Date(v.date),+v.valid||30)):''}</small></span><span style="display:flex;gap:8px;align-items:center"><b class="num">${eur(T.ttc)}</b><button data-vdl="${v.id}" style="min-height:36px">PDF</button></span></div>`})).join('');
  el.innerHTML=Q.length||VQ2.length?`<div class="lines">${vh}${Q.map(q=>{const d=qDoc(q),t=docTot(d),[st,col]=qStat(q);return`<div><span><b>Devis ${esc(d.num)}</b>${q.date?' · '+fd(q.date):''}<br><small>${esc(q.title||'')} · <b style="color:${col}">${st}</b>${d.due&&q.stage!=='Signé'?' · valable jusqu\'au '+fd(d.due):''}</small></span><span style="display:flex;gap:8px;align-items:center"><b class="num">${eur(t.ttc)}</b><button data-qdl="${q.id}" style="min-height:36px">PDF</button></span></div>`}).join('')}</div><p class="est" style="margin-top:6px">Pour accepter un devis, répondez à notre e-mail ou appelez-nous : nous lançons la commande aussitôt.</p>`:none('Aucun devis pour l\'instant.');return}
 if(k==='cmd'){const tot=ls=>(ls||[]).reduce((s,l)=>s+l.qty*l.pu,0)*(1+TVA),nm=l=>l.name||((P(l.pid)||{}).name)||'Article';
  const rows=[...MYAC.pending.filter(o=>!(o.lines||[]).some(l=>l.ret)).map(o=>`<div><span><b>En cours de traitement</b> · ${fd(o.date)}<br><small>${(o.lines||[]).map(l=>l.qty+' × '+esc(nm(l))).join(', ')}</small></span><b class="num">${eur(tot(o.lines))}</b></div>`),
   ...MYAC.vdocs.filter(v=>v.t==='C').sort((a,b)=>new Date(b.date)-new Date(a.date)).map(v=>vCtx(()=>{const T=vTot(v),[st,col]=vCliStat(vStat(v));return`<div><span><b>Commande ${esc(v.num)}</b> · ${fd(v.date)} · <b style="color:${col}">${st}</b><br><small>${esc(v.objet||'')}${v.livr?' · livraison prévue le '+fd(v.livr):''}${v.carrier||v.track?` · 🚚 ${esc(v.carrier||'Expédiée')}${v.track?` <a href="${trackUrl(v.carrier,v.track)}" target="_blank" rel="noopener">suivre le colis ${esc(v.track)}</a>`:''}`:''}</small></span><span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end"><b class="num">${eur(T.ttc)}</b><button data-vdl="${v.id}" style="min-height:36px" title="Télécharger le PDF">PDF</button>${['Livrée','Facturée'].includes(vStat(v))?`<button data-rret="v:${v.id}" style="min-height:36px" title="Demander le retour d'un ou plusieurs produits">↩ Retour</button>`:''}</span></div>`})),
   ...[...MYAC.orders].sort((a,b)=>new Date(b.date)-new Date(a.date)).map(o=>`<div><span><b>Commande ${esc(o.cmd||o.id)}</b> · ${fd(o.date)} · <b>${esc(o.status==='À vérifier'?'Reçue, en cours de traitement':o.status||'')}</b><br><small>${(o.lines||[]).map(l=>l.qty+' × '+esc(nm(l))).join(', ')}${o.track?` · ${esc(o.carrier||'Colis')} <a href="${trackUrl(o.carrier,o.track)}" target="_blank" rel="noopener">suivre le colis ${esc(o.track)}</a>`:''}</small></span><span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end"><b class="num">${eur(tot(o.lines))}</b>${o.status&&!['À vérifier','Annulée'].includes(o.status)?`<button data-rret="o:${o.id}" style="min-height:36px" title="Demander le retour d'un ou plusieurs produits">↩ Retour</button>`:''}</span></div>`)];
  el.innerHTML=rows.length?`<div class="lines">${rows.join('')}</div>`:none('Aucune commande pour l\'instant.');return}
 if(k==='sav'){const T=[...MYAC.tickets].sort((a,b)=>new Date(b.date)-new Date(a.date)),PR=MYAC.pending.filter(o=>(o.lines||[]).some(l=>l.ret));
  el.innerHTML=(PR.length?`<div class="lines" style="margin-bottom:10px">${PR.map(o=>`<div><span><b>↩ Demande de retour envoyée</b> · ${fd(o.date)}<br><small>${(o.lines||[]).map(l=>l.qty+' × '+esc(l.name||'Article')).join(', ')} · en attente de réponse</small></span></div>`).join('')}</div>`:'')+(T.length?T.map(t=>`<details class="nsec"><summary><span>${t.ret?'↩ ':''}#${t.id} · ${esc(t.subject||'Demande')}</span><small>${esc(t.ret?({'Demandée':'En attente de réponse','Acceptée':'Accepté : renvoyez le colis','Refusée':'Non accepté','Reçue':'Colis reçu','Avoir émis':'Avoir émis','Close':'Terminé'})[t.ret.st]||t.ret.st:t.status||'')} · ${fd(t.date)}</small></summary><div class="in">${t.ret?`<p style="margin:0 0 8px"><b>Produits :</b> ${(t.ret.lines||[]).map(l=>l.qty+' × '+esc(l.name||'Article')).join(', ')} · <b>Motif :</b> ${esc(t.ret.motif||'')}</p>`:''}${(t.msgs||[]).map(m=>`<p style="margin:0 0 8px"><b>${m.me?esc(MYAC.soc.nom||'Avenir Origin'):'Vous'}</b> <small class="est">${fd(m.d)}</small><br>${esc(m.t||'')}</p>`).join('')||'<p class="est">Aucun message.</p>'}</div></details>`).join(''):none('Aucune demande au service client.'))+`<p class="est" style="margin-top:8px">Pour retourner un produit : onglet Commandes → « ↩ Retour » sur la commande (<a href="#page-livr">conditions de retour</a>). Une question ? Écrivez à ${esc(MYAC.soc.email||'contact@avenir-origin.com')}${MYAC.soc.tel?' ou appelez le '+esc(MYAC.soc.tel):''}.</p>`;return}
 // résumé
 const y=new Date().getFullYear(),L=invList().filter(x=>x.date.getFullYear()===y),fact=L.reduce((s,x)=>s+x.ttc,0),paye=L.filter(x=>x.paid===true).reduce((s,x)=>s+x.ttc,0),du=invList().filter(x=>x.paid===false).reduce((s,x)=>s+x.ttc,0);
 const lastO=[...MYAC.orders].sort((a,b)=>new Date(b.date)-new Date(a.date))[0],qa=MYAC.quotes.filter(q=>qStat(q)[0].startsWith('En attente'));
 el.innerHTML=`<div class="kpis" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr))"><div class="kpi"><span>Facturé en ${y}</span><b>${eur(fact)}</b><span>${L.length} document(s)</span></div><div class="kpi"><span>Déjà réglé</span><b style="color:var(--ok)">${eur(paye)}</b></div><div class="kpi"><span>Reste à régler</span><b style="color:${du>0?'var(--bad)':'var(--ok)'}">${eur(du)}</b></div><div class="kpi"><span>Devis en attente</span><b>${qa.length}</b></div></div>
 <div class="lines" style="margin-top:10px"><div><span>Dernière commande</span><b>${lastO?esc(String(lastO.cmd||lastO.id))+' · '+fd(lastO.date)+' · '+esc(lastO.status||''):'—'}</b></div>${MYAC.pending.length?`<div><span>Commandes en cours de traitement</span><b>${MYAC.pending.length}</b></div>`:''}${MYAC.tickets.filter(t=>!/clos|résolu|ferm/i.test(t.status||'')).length?`<div><span>Demandes SAV ouvertes</span><b>${MYAC.tickets.filter(t=>!/clos|résolu|ferm/i.test(t.status||'')).length}</b></div>`:''}</div>
 ${!MYAC.clients.length?none(''):''}`}
document.addEventListener('click',async e=>{const t=e.target.closest&&e.target.closest('[data-acct],[data-qdl],[data-vdl]');if(!t)return;e.stopImmediatePropagation();
 if(t.dataset.acct)return acctTab(t.dataset.acct);
 if(t.dataset.vdl){const v=MYAC&&MYAC.vdocs.find(x=>String(x.id)===t.dataset.vdl);if(!v)return;try{toast('Préparation du PDF…');const d=vCtx(()=>vDocOut(v,vCl(v)));const b=S.soc;S.soc={...S.soc,...MYAC.soc};let buf;try{buf=await docPDF(d)}finally{S.soc=b}await dlFn.save({filename:(v.t==='D'?'Devis ':'Commande ')+v.num+'.pdf',data:new Blob([buf],{type:'application/pdf'})})}catch(err){toast('Téléchargement impossible, réessayez')}return}
 const q=MYAC&&MYAC.quotes.find(x=>String(x.id)===t.dataset.qdl);if(!q)return;try{toast('Préparation du devis…');const d=qDoc(q);const b={soc:S.soc};S.soc={...S.soc,...MYAC.soc};let buf;try{buf=await docPDF(d)}finally{S.soc=b.soc}await dlFn.save({filename:'Devis '+d.num+'.pdf',data:new Blob([buf],{type:'application/pdf'})})}catch(err){toast('Téléchargement impossible, réessayez')}},true);

/* ---------- Demande de retour (client) : arrive dans Ventes → Retours via la file ao_inbox ---------- */
const RETM_C=['Je change d\'avis (rétractation)','Produit défectueux','Produit abîmé à la livraison','Erreur dans ma commande','Erreur de livraison (mauvais produit)','Autre'];
let RRET=null;
function rretItems(src){if(!MYAC)return null;if(src.startsWith('o:')){const o=MYAC.orders.find(x=>String(x.id)===src.slice(2));if(!o)return null;return{lab:'Commande '+(o.cmd||o.id),date:o.livAt||o.shipAt||o.date,L:(o.lines||[]).filter(l=>{const n=(l.name||((P(l.pid)||{}).name)||'');return!/frais de (port|livraison)|éco-participation/i.test(n)&&+l.pu>0}).map(l=>({pid:l.pid,qty:l.qty,name:l.name||((P(l.pid)||{}).name)||'Article'}))}}
 const v=MYAC.vdocs.find(x=>String(x.id)===src.slice(2));if(!v)return null;const V=vCtx(()=>vLines(v));return{lab:'Commande '+v.num,date:v.livAt||v.shipAt||v.livr||v.date,L:V.map((l,i)=>({i,qty:Math.abs(l.qty),name:l.name})).filter(l=>l.qty>0&&!/frais de (port|livraison)|éco-participation/i.test(l.name))}}
function rretDlg(src){const it=rretItems(src);if(!it||!it.L.length)return toast('Aucun produit à retourner sur cette commande');RRET={src,photo:''};const pro=(MYAC.clients[0]||{}).type==='Pro',dd=Math.floor((Date.now()-new Date(it.date))/864e5);
 open(`<h2>↩ Demander un retour</h2><p class="sub">${esc(it.lab)}</p><form id="rretf"><div class="lines">${it.L.map((l,k)=>`<div><label style="display:flex;gap:10px;align-items:center;flex:1;min-width:0"><input type="checkbox" data-rrc="${k}" style="width:22px;height:22px;flex:none" title="Cocher le produit à retourner"><span>${esc(l.name)}</span></label><input type="number" min="1" max="${l.qty}" value="${l.qty}" data-rrq="${k}" class="inl" aria-label="Quantité à retourner" title="Quantité à retourner (${l.qty} au plus)"></div>`).join('')}</div>
 <div class="fld" style="margin-top:10px"><label for="rr_m">Motif</label><select id="rr_m" title="Pourquoi retournez-vous ce produit ?">${RETM_C.filter(m=>!pro||!/rétractation/.test(m)).map(m=>`<option>${esc(m)}</option>`).join('')}</select></div>
 <div class="fld"><label for="rr_t">Précisions (facultatif)</label><textarea id="rr_t" rows="3" maxlength="1000" title="Décrivez le problème en quelques mots"></textarea></div>
 <div class="fld"><label class="tag" style="min-height:44px;display:inline-flex;align-items:center;cursor:pointer" title="Ajouter une photo du produit ou du colis (conseillé si le produit est abîmé)">📷 Ajouter une photo<input type="file" id="rr_p" accept="image/*" class="vh" title="Ajouter une photo"></label> <span id="rr_pv" class="est"></span></div>
 <p class="est">${pro?'Compte professionnel : le retour se fait avec notre accord ; nous vous répondons par e-mail.':`Changement d'avis : 14 jours après la réception${dd>14?` (votre commande date d'environ ${dd} jours : nous étudions votre demande)`:''}, frais de retour à votre charge ; les bandeaux et profilés coupés à mesure ne sont pas repris. Produit défectueux ou erreur de notre part : retour à nos frais.`} <a href="#page-livr">Conditions de retour</a></p>
 <div class="row"><button class="pri" title="Envoyer la demande de retour">Envoyer la demande</button><button type="button" data-rrback title="Revenir aux commandes">Retour</button></div></form>`)}
function rretPhoto(file){return new Promise((ok,ko)=>{const img=new Image(),u=URL.createObjectURL(file);img.onload=()=>{let w=img.naturalWidth,hh=img.naturalHeight,m=520,out='';for(let i=0;i<6;i++){const k=Math.min(1,m/Math.max(w,hh)),c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(hh*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);out=c.toDataURL('image/jpeg',0.55-i*0.06);if(out.length<14000)break;m=Math.round(m*0.8)}URL.revokeObjectURL(u);out.length<16000?ok(out):ko(new Error('photo trop lourde'))};img.onerror=()=>ko(new Error('photo illisible'));img.src=u})}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-rret],[data-rrback]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(b.dataset.rrback!=null)return acctView('cmd');rretDlg(b.dataset.rret)},true);
document.addEventListener('change',async e=>{const f=e.target;if(!f||f.id!=='rr_p'||!f.files||!f.files[0]||!RRET)return;const pv=$('#rr_pv');try{RRET.photo=await rretPhoto(f.files[0]);if(pv)pv.innerHTML=`<img src="${RRET.photo}" alt="Photo jointe" style="height:56px;vertical-align:middle;border-radius:6px"> photo jointe`}catch(x){RRET.photo='';if(pv)pv.textContent='Photo non jointe : '+x.message}});
document.addEventListener('submit',async e=>{const f=e.target;if(!f||f.id!=='rretf')return;e.preventDefault();e.stopImmediatePropagation();const it=rretItems(RRET.src);if(!it)return;
 const lines=it.L.map((l,k)=>{const c=f.querySelector(`[data-rrc="${k}"]`);if(!c||!c.checked)return null;const q=Math.max(1,Math.min(l.qty,parseInt(f.querySelector(`[data-rrq="${k}"]`).value)||1));return l.i!=null?{i:l.i,qty:q,ret:1,name:String(l.name).slice(0,120)}:{pid:l.pid,qty:q,ret:1,name:String(l.name).slice(0,120)}}).filter(Boolean);
 if(!lines.length)return toast('Cochez au moins un produit à retourner');const btn=f.querySelector('button.pri');btn.disabled=true;btn.textContent='Envoi…';
 const s=await sb.auth.getSession(),em=s.data&&s.data.session&&s.data.session.user&&s.data.session.user.email;
 const r=await sb.from('ao_inbox').insert({payload:{kind:'retour',email:(em||cloud.client.email||'').toLowerCase(),name:cloud.client.name||'',src:RRET.src,lines,motif:$('#rr_m').value,msg:$('#rr_t').value.trim().slice(0,1000),photo:RRET.photo||undefined}});
 if(r.error){btn.disabled=false;btn.textContent='Envoyer la demande';return toast('Demande non envoyée : '+(r.error.message||'réessayez'))}
 RRET=null;toast('Demande de retour envoyée : nous vous répondons par e-mail');acctView('sav')},true);

/* ---------- Mes factures (client) ---------- */
let INV=null;
function invCtx(fn){const b={soc:S.soc,clients:S.clients,orders:S.orders,avoirs:S.avoirs};S.soc={...S.soc,...INV.soc};S.clients=INV.clients;S.orders=INV.orders;S.avoirs=INV.avoirs;try{return fn()}finally{Object.assign(S,b)}}
function invList(){if(!INV)return[];const L=[];INV.orders.filter(o=>!/annul|vérifier/i.test(o.status||'')).forEach(o=>{const d=invCtx(()=>docOf(o)),t=docTot(d);L.push({k:'f',id:o.id,num:d.num,date:new Date(d.date),ttc:t.ttc,paid:o.paid})});
 INV.avoirs.forEach(a=>{const d=invCtx(()=>docOfAv(a)),t=docTot(d);L.push({k:'a',id:a.n,num:d.num,date:new Date(d.date),ttc:-t.ttc})});
 (INV.vdocs||[]).filter(v=>v.t==='F'&&v.num).forEach(v=>vCtx(()=>{const t=vTot(v),av=v.sub==='avoir';L.push({k:av?'a':'v',vid:v.id,id:v.id,lab:vLabel(v),num:v.num,date:new Date(v.date),ttc:av?-t.ttc:t.ttc,paid:av?undefined:vStat(v)==='Payée'})}));return L.sort((x,y)=>y.date-x.date)}
async function invDoc(k,id){const v=(INV.vdocs||[]).find(x=>x.id===id&&x.t==='F');if(v&&(k==='v'||v.sub==='avoir'))return vCtx(()=>vDocOut(v,vCl(v)));return invCtx(()=>{if(k==='f'){const o=INV.orders.find(x=>x.id===id);return docOf(o)}const a=INV.avoirs.find(x=>x.n===id);return docOfAv(a)})}
async function invBlob(k,id){const v=(INV.vdocs||[]).find(x=>x.id===id&&x.t==='F');if(v&&(k==='v'||v.sub==='avoir')){const d=await invDoc(k,id);const b=S.soc;S.soc={...S.soc,...INV.soc};try{return await fxPDF(d)}finally{S.soc=b}}const d=await invDoc(k,id);const b={soc:S.soc,clients:S.clients,orders:S.orders,avoirs:S.avoirs};S.soc={...S.soc,...INV.soc};S.clients=INV.clients;S.orders=INV.orders;S.avoirs=INV.avoirs;try{return await fxPDF(d)}finally{Object.assign(S,b)}}
async function loadInvoices(){const el=document.getElementById('myinv');if(!el)return;if(MYAC){INV=MYAC;return renderInvoices()}const r=await sb.rpc('ao_my_invoices');
 if(r.error){el.innerHTML='<p class="est">Factures indisponibles pour le moment.</p>';return}
 INV=dec(r.data||{});INV.orders=INV.orders||[];INV.avoirs=INV.avoirs||[];INV.clients=INV.clients||[];INV.soc=INV.soc||{};renderInvoices()}
function renderInvoices(y){const el=document.getElementById('myinv');if(!el)return;const L=invList();
 if(!L.length){el.innerHTML='<p class="est">Aucune facture pour l\'instant. Vos factures apparaîtront ici dès votre première commande facturée'+(INV&&!INV.clients.length?' (si vous êtes déjà client, créez votre compte avec l\'e-mail connu de nos services ou écrivez-nous)':'')+'.</p>';return}
 const years=[...new Set(L.map(x=>x.date.getFullYear()))].sort((a,b)=>b-a);y=y||years[0];const V=L.filter(x=>x.date.getFullYear()===+y);
 el.innerHTML=`<div class="row" style="margin:0 0 8px;align-items:center"><select id="invYear" aria-label="Année" style="width:auto">${years.map(v=>`<option ${v===+y?'selected':''}>${v}</option>`).join('')}</select><button data-invall="${y}">Tout télécharger (${V.length})</button></div>
 <div class="lines">${V.map(x=>`<div><span><b>${x.lab||(x.k==='a'?'Avoir':'Facture')} ${esc(x.num)}</b> · ${x.date.toLocaleDateString('fr-FR')}${x.paid===true?' · <small style="color:var(--ok);font-weight:600">Payée</small>':x.paid===false?' · <small style="color:var(--bad);font-weight:600">À régler</small>':''}</span><span style="display:flex;gap:8px;align-items:center"><b class="num">${eur(x.ttc)}</b><button data-invdl="${x.k}:${x.id}" style="min-height:36px">PDF</button></span></div>`).join('')}</div>
 <p class="est" style="margin-top:6px">PDF au format Factur-X : lisible par tous et directement importable dans un logiciel de comptabilité.</p>`}
document.addEventListener('change',e=>{if(e.target&&e.target.id==='invYear')renderInvoices(e.target.value)});
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-invdl],[data-invall]');if(!b||!INV)return;e.stopImmediatePropagation();
 try{if(b.dataset.invdl){const[k,id]=b.dataset.invdl.split(':');toast('Préparation du PDF…');const d=await invDoc(k,+id);const blob=await invBlob(k,+id);await dlFn.save({filename:d.num+'.pdf',data:blob});return}
  const y=+b.dataset.invall,V=invList().filter(x=>x.date.getFullYear()===y);toast('Préparation de '+V.length+' facture(s)…');
  if(!window.JSZip)await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');const z=new JSZip();
  for(const x of V)z.file(x.num.replace(/[^\w.-]+/g,'_')+'.pdf',await invBlob(x.k,x.id));
  await dlFn.save({filename:'Factures '+((INV.soc&&INV.soc.nom)||'Avenir Origin').replace(/[^\w -]+/g,'')+' '+y+'.zip',data:await z.generateAsync({type:'blob'})});toast('Archive prête')}
 catch(err){toast('Téléchargement impossible, réessayez')}},true);

document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#acctBtn');if(!b)return;e.stopImmediatePropagation();cloud.client?acctView():authDialog('login')},true);
document.addEventListener('submit',async e=>{if(e.target.id!=='acf')return;e.preventDefault();e.stopImmediatePropagation();const v=id=>$(id).value.trim();
 const r=await sb.rpc('ao_update_profile',{p_name:v('#ac_n'),p_company:v('#ac_c'),p_phone:v('#ac_t'),p_address:v('#ac_a'),p_cp:v('#ac_p'),p_city:v('#ac_v')});
 if(r.error)return toast('Non enregistré : '+r.error.message);Object.assign(cloud.client,{name:v('#ac_n'),company:v('#ac_c'),phone:v('#ac_t'),address:v('#ac_a'),cp:v('#ac_p'),city:v('#ac_v')});renderAcct();toast('Coordonnées enregistrées')},true);
const _cartView=cartView;cartView=function(){_cartView.apply(this,arguments);const c=cloud.client;if(!c)return;const f=(id,val)=>{const i=$(id);if(i&&!i.value&&val)i.value=val};f('#cn',c.company||c.name);f('#ce',c.email);f('#cv',c.city);const t=$('#ct');if(t&&c.role==='Client pro')t.value='Pro';const ce=$('#ce');if(ce)ce.readOnly=true};
function loginView(){setTimeout(robWarm,0);
 if(!sb)return`<div class="login lgbox"><span class="lgk">${ico('efac')}</span><h2>Connexion impossible</h2><p class="sub">La base de données ne répond pas (pas de connexion internet ?). Rechargez la page.</p></div>`;
 const msg=cloud.authMsg?`<p class="est" style="color:var(--bad)">${esc(cloud.authMsg)}</p>`:'';
 if(cloud.mode==='signup')return`<div class="login lgbox"><span class="lgk">${ico('efac')}</span><h2>Créer mon compte</h2><p class="sub">Pour commander et suivre vos commandes. Membres de l'équipe : utilisez l'e-mail enregistré par le dirigeant.</p>${msg}
  <form id="sgf"><div class="fld"><label for="lgn">Nom et prénom</label><input id="lgn" autocomplete="name"></div><div class="fld"><label for="lge">E-mail</label><input id="lge" type="email" required autocomplete="username"></div><div class="fld"><label for="lgp">Mot de passe</label><input id="lgp" type="password" required minlength="12" autocomplete="new-password"></div><div class="fld"><label for="lgp2">Confirmer</label><input id="lgp2" type="password" required autocomplete="new-password"></div><p class="est">12 caractères minimum, avec une majuscule, une minuscule, un chiffre et un caractère spécial (! # $ % …).</p><div class="row"><button class="pri" style="width:100%">Créer mon compte</button></div><p class="est" id="lgmsg" style="color:var(--bad)"></p></form>
  <p class="est" style="margin-top:12px"><a href="#gestion" data-act="authmode" data-v="login">J'ai déjà un compte : me connecter</a></p></div>`;
 if(cloud.mode==='forgot')return`<div class="login lgbox"><span class="lgk">${ico('efac')}</span><h2>Mot de passe oublié</h2><p class="sub">Vous recevez un e-mail avec un lien pour choisir un nouveau mot de passe.</p>${msg}
  <form id="fgf"><div class="fld"><label for="lge">E-mail</label><input id="lge" type="email" required autocomplete="username"></div><div class="row"><button class="pri" style="width:100%">Recevoir le lien</button></div><p class="est" id="lgmsg"></p></form>
  <p class="est" style="margin-top:12px"><a href="#gestion" data-act="authmode" data-v="login">Retour à la connexion</a></p></div>`;
 return`<div class="login lgbox"><span class="lgk">${ico('efac')}</span><h2>Connexion</h2><p class="sub">Clients et équipe Avenir Origin.</p>${msg}
  ${pkCan()&&(S.space==='adm'||pkLS.get('on'))?`<div class="row"><button type="button" data-pk="in" style="width:100%;min-height:48px" title="Connexion avec Face ID, Touch ID ou l'empreinte, si vous l'avez activé sur cet appareil">Face ID / empreinte</button></div><p class="est" id="pkmsg" role="alert" style="color:var(--bad)"></p><p class="est" style="text-align:center">ou avec votre mot de passe</p>`:''}
  <form id="lgf"><div class="fld"><label for="lge">E-mail</label><input id="lge" type="email" required autocomplete="username"></div><div class="fld"><label for="lgp">Mot de passe</label><input id="lgp" type="password" required autocomplete="current-password"></div><p class="est" style="margin:-4px 0 8px">Vous avez reçu un code provisoire ? Saisissez-le ici comme mot de passe.</p><div class="row"><button class="pri" style="width:100%">Se connecter</button></div><p class="est" id="lgmsg" style="color:var(--bad)"></p></form>
  <p class="est" style="margin-top:12px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><a href="#gestion" data-act="authmode" data-v="forgot">Mot de passe oublié</a><a href="#gestion" data-act="authmode" data-v="signup">Créer mon compte</a></p></div>`;
}
function tmpPwForm(id){const u=S.users.find(x=>x.id===id);if(!u)return;
 open(`<h2>Accès de ${esc(u.name)}</h2><p>${u.uid?'Cette personne a déjà créé son accès. Vous pouvez lui envoyer un e-mail pour qu\'elle choisisse un nouveau mot de passe.':'Accès enregistré pour <b>'+esc(u.email)+'</b>. Envoyez-lui l\'adresse de la boutique : elle clique « Se connecter », puis « Créer mon compte » avec cet e-mail. Elle aura directement les droits de son rôle.'}</p>
 <pre class="inv" id="invTxt" style="white-space:pre-wrap">${esc('Avenir Origin : '+location.origin+location.pathname+'\nIdentifiant : '+u.email+(u.uid?'':'\nPremière fois : « Se connecter » puis « Créer mon compte »'))}</pre>
 <div class="row"><button data-act="copyinv">Copier le message</button>${u.uid?`<button class="pri" data-act="sendreset" data-v="${u.id}">Envoyer le lien de mot de passe</button>`:''}</div>`)}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
 if(a==='authmode'){e.preventDefault();e.stopImmediatePropagation();cloud.mode=b.dataset.v;cloud.authMsg='';if(b.closest('#dlg'))return authDialog(b.dataset.v);return renderAdm()}
 if(a==='sendreset'){const u=S.users.find(x=>x.id===+b.dataset.v);const r=await sb.auth.resetPasswordForEmail(u.email,{redirectTo:location.origin+location.pathname+'#gestion',...(await robOpt())});return toast(r.error?'Envoi impossible : '+(robMsg(r.error)||r.error.message):'E-mail envoyé à '+u.email)}
 if(a==='logout'){e.stopImmediatePropagation();jrTouch();await saveNow();S.cur=null;close();const wasPro=proApplied;cloud.client=null;renderAcct();cloud.member=null;S.me=null;S.pwChange=false;cloud.mode='login';try{await sb.auth.signOut()}catch(x){}if(wasPro){location.reload();return}S.space=/^#gestion/.test(location.hash)?'adm':'shop';S.mode=S.space==='adm'?'adm':'shop';render();return toast('Déconnecté')}
},true);
document.addEventListener('submit',async e=>{const f=e.target;if(!['lgf','lgset','sgf','fgf','pwf','tpf'].includes(f.id))return;e.preventDefault();e.stopImmediatePropagation();
 const msg=$('#lgmsg')||$('#pwmsg'),say=(t,bad=true)=>{if(msg){msg.textContent=t;msg.style.color=bad?'var(--bad)':'var(--ok)'}};
 if(!sb)return say('Base de données injoignable');
 if(f.id==='lgf'){say('Connexion…',false);const r=await sb.auth.signInWithPassword({email:$('#lge').value.trim().toLowerCase(),password:$('#lgp').value,options:await robOpt()});if(r.error){if(robMsg(r.error))return say(robMsg(r.error));$('#lgp').value='';return say(/confirm/i.test(r.error.message)?'Adresse e-mail pas encore confirmée : cliquez le lien reçu par e-mail.':'E-mail ou mot de passe incorrect.')}return afterSignIn(r.data.session)}
 if(f.id==='sgf'){const p=$('#lgp').value;if(!pwRule(p))return say('Mot de passe trop faible : 12 caractères minimum, avec une majuscule, une minuscule, un chiffre et un caractère spécial (! # $ % …).');if(p!==$('#lgp2').value)return say('Les deux mots de passe ne sont pas identiques.');
  const r=await sb.auth.signUp({email:$('#lge').value.trim().toLowerCase(),password:p,options:{emailRedirectTo:location.origin+location.pathname,data:{name:($('#lgn')&&$('#lgn').value.trim())||''},...(await robOpt())}});if(r.error)return say(robMsg(r.error)||r.error.message);
  if(r.data.session)return afterSignIn(r.data.session);cloud.mode='login';cloud.authMsg='';if(document.querySelector('#dlg #sgf'))close();else renderAdm();return toast('Vérifiez vos e-mails : cliquez le lien de confirmation, puis connectez-vous.')}
 if(f.id==='fgf'){const r=await sb.auth.resetPasswordForEmail($('#lge').value.trim().toLowerCase(),{redirectTo:location.origin+location.pathname+'#gestion',...(await robOpt())});return say(r.error?(robMsg(r.error)||r.error.message):'Si cet e-mail a un accès, le lien vient de partir. Pensez aux courriers indésirables.',!!r.error)}
 if(f.id==='pwf'){const p=$('#pw1').value;if(!pwRule(p))return say('Mot de passe trop faible : 12 caractères minimum, avec une majuscule, une minuscule, un chiffre et un caractère spécial (! # $ % …).');if(p!==$('#pw2').value)return say('Les deux mots de passe ne sont pas identiques.');const ok=()=>{S.pwChange=false;cloud.recovery=false;renderAdm();toast('Mot de passe enregistré')};const r=await sb.auth.updateUser({password:p});if(!r.error)return ok();if(/aal/i.test((r.error.code||'')+' '+(r.error.message||''))){const I=await mfaInfo();if(I.ver.length){say('Tapez aussi votre code à 6 chiffres.');return mfaAsk(I.ver[0],null,async()=>{const r2=await sb.auth.updateUser({password:p});r2.error?say(r2.error.message):ok()})}}return say(r.error.message)}
},true);
setInterval(()=>{if(cloud.member&&Date.now()-lastAct>IDLE_MIN*6e4){saveNow();cloud.member=null;sb&&sb.auth.signOut();autoLogout('Déconnecté après '+IDLE_MIN+' minutes sans activité')}},20000);
window.addEventListener('beforeunload',()=>{if(cloud.member){jrTouch();saveNow()}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&cloud.member){jrTouch();saveNow()}});
if(!window.claude)dlFn={save:async({filename,data})=>{const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data]));const a=document.createElement('a');a.href=u;a.download=filename;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(u);a.remove()},1500)}};
async function cloudBoot(){if(!sb){render();return}
 sb.auth.onAuthStateChange((ev,session)=>{if(ev==='SIGNED_OUT'&&cloud.member){cloud.member=null;setTimeout(()=>autoLogout('Votre session a expiré : reconnectez-vous'),0);return}if(ev==='PASSWORD_RECOVERY'){cloud.recovery=true;S.space='adm';S.mode='adm';S.pwChange=true;afterSignIn(session)}});
 const {data:{session}}=await sb.auth.getSession();
 if(session&&(S.space==='adm'||/type=(recovery|signup)/.test(location.hash))){S.space='adm';return afterSignIn(session)}
 render();loadPublic()}
/* Paiement par carte (Stripe, fonction ao-pay) */
if(sb)window.AO_PAY={ready:null,async call(body){const {data,error}=await sb.functions.invoke('ao-pay',{body});if(error){let b=null;try{b=await error.context.json()}catch(x){}throw new Error((b&&b.error)||'paiement indisponible')}return data},
 async ping(){try{const r=await this.call({action:'ping'});this.ready=!!(r&&r.ok);this.mode=r&&r.mode}catch(e){this.ready=false}return this.ready}};
if(sb)setTimeout(()=>{window.AO_PAY.ping().catch(()=>{})},2500);
/* Signature électronique des devis (fonction ao-sign) et alertes de l'équipe (table ao_events) */
if(sb)window.AO_SIGN={async call(body){const {data,error}=await sb.functions.invoke('ao-sign',{body});if(error){let b=null;try{b=await error.context.json()}catch(x){}const e=new Error((b&&b.error)||'service de signature indisponible');e.data=b;throw e}return data},
 async list(){const {data,error}=await sb.from('ao_sign').select('token,doc_id,num,status,created_at,opened_at,signed_at,refused_at,signer_name,signer_role,refuse_reason,signed_path,client_email').order('created_at',{ascending:false}).limit(500);if(error)throw error;return data||[]},
 async events(){const {data,error}=await sb.from('ao_events').select('*').order('at',{ascending:false}).limit(60);if(error)throw error;return data||[]},
 async seen(ids){if(ids&&ids.length)await sb.from('ao_events').update({seen:true}).in('id',ids)},
 async url(path){const {data,error}=await sb.storage.from('ao-files').createSignedUrl(path,3600,{download:true});if(error)throw error;return data.signedUrl}};
/* Notes de la gestion : Équipe et Perso (table ao_notes, règles côté base) */
if(sb)window.AO_NOTES={async list(){const {data,error}=await sb.from('ao_notes').select('*').order('pinned',{ascending:false}).order('at',{ascending:false}).limit(500);if(error)throw error;return data||[]},
 async add(n){const {data:u}=await sb.auth.getUser();const {data,error}=await sb.from('ao_notes').insert({scope:n.scope,body:n.body,link:n.link||null,author_name:n.author||null,author_id:u&&u.user?u.user.id:undefined}).select().single();if(error)throw error;return data},
 async upd(id,patch){const {data,error}=await sb.from('ao_notes').update(patch).eq('id',id).select().single();if(error)throw error;return data},
 async del(id){const {error}=await sb.from('ao_notes').delete().eq('id',id);if(error)throw error},
 async me(){const {data}=await sb.auth.getUser();return data&&data.user?data.user.id:null}};
/* Tunnels de vente (fonction ao-tunnel, tables ao_tun_*) */
if(sb)window.AO_TUN={
 async stats(){const r=await sb.rpc('ao_tun_stats');if(r.error)throw r.error;return r.data||[]},
 async runs(t){const r=await sb.from('ao_tun_runs').select('id,email,name,entered_at,step,next_at,status,exit_reason,value,data').eq('tunnel',t).order('entered_at',{ascending:false}).limit(40);if(r.error)throw r.error;return r.data||[]},
 async exit(id){const r=await sb.from('ao_tun_runs').update({status:'sorti',exit_reason:'Sorti à la main',exited_at:new Date().toISOString()}).eq('id',id);if(r.error)throw r.error},
 async run(){const {data,error}=await sb.functions.invoke('ao-tunnel',{body:{}});if(error)throw new Error(error.message);return data},
 async cartSave(items,ht){try{await sb.rpc('ao_cart_save',{p_items:items,p_ht:ht})}catch(e){}},
 async cartGet(){const r=await sb.rpc('ao_cart_get');return r.error?[]:(r.data||[])},
 async watch(pid,on){const r=await sb.rpc('ao_stock_watch_set',{p_pid:pid,p_on:on});if(r.error)throw r.error;return r.data},
 async watching(){const r=await sb.from('ao_stock_watch').select('pid').is('done_at',null);return r.error?[]:(r.data||[]).map(x=>+x.pid)},
 async code(code,email){const r=await sb.from('ao_tun_codes').select('code,pct,min_ht,expires_at,used_at,used_ref,email').eq('code',code).maybeSingle();if(r.error||!r.data)return null;const c=r.data;return String(c.email).toLowerCase()===String(email||'').toLowerCase()?c:null},
 async useCode(code,ref){await sb.from('ao_tun_codes').update({used_at:new Date().toISOString(),used_ref:ref}).eq('code',code).is('used_at',null)}};
/* Prospection : contacts entrants et clé d'entrée des réseaux sociaux */
if(sb)window.AO_PRO_DATA={
 async leads(){const r=await sb.from('ao_leads').select('*').order('at',{ascending:true}).limit(3000);if(r.error)throw r.error;return r.data||[]},
 async newKey(){const s=await sb.auth.getSession();const t=s.data&&s.data.session&&s.data.session.access_token;const r=await fetch(SB_URL+'/functions/v1/ao-tunnel?a=newkey',{method:'POST',headers:{authorization:'Bearer '+t,'content-type':'application/json'},body:'{}'});const j=await r.json();if(!j.ok)throw new Error(j.error||'Impossible');return j}};
/* Notifications sur le téléphone (fonction ao-push) */
if(sb)window.AO_PUSH={async call(body){const {data,error}=await sb.functions.invoke('ao-push',{body});if(error){let b=null;try{b=await error.context.json()}catch(x){}throw new Error((b&&b.error)||'notifications indisponibles')}return data}};
/* Commande réservée aux comptes connectés (22/12/2026) : sans compte, le panier propose de se connecter ou de créer son compte */
{const _cv=cartView;cartView=function(){const r=_cv.apply(this,arguments);if(!sb||cloud.member||cloud.client||!S.cart.length)return r;const f=document.getElementById('co');
 if(f)f.outerHTML=`<div class="box" id="coLogin" style="margin-top:16px;text-align:center"><p style="margin:0 0 10px"><b>Pour commander, connectez-vous ou créez votre compte.</b><br><span class="est">Votre panier est gardé pendant la connexion.</span></p><div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap"><button class="pri" data-cauth="login" style="min-height:44px">Se connecter</button><button data-cauth="signup" style="min-height:44px">Créer mon compte</button></div></div>`;return r}}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-cauth]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();authDialog(b.dataset.cauth)},true);
const _checkout=checkout;checkout=function(e){if(sb&&!cloud.member&&!cloud.client){e.preventDefault();toast('Connectez-vous pour commander');authDialog('login');return}if(!cloud.member&&sb&&S.cart.length){const pay={name:$('#cn').value.trim(),email:$('#ce').value.trim().toLowerCase(),city:$('#cv').value.trim(),type:$('#ct').value,lines:S.cart.map(l=>({pid:l.pid,qty:l.qty,pu:P(l.pid).price})),code:(S.cartCode||'').trim().toUpperCase()||undefined,cgv:typeof lgCgv==='function'?lgCgv():undefined};sb.from('ao_inbox').insert({payload:pay}).then(r=>{if(r.error)console.warn(r.error)})}return _checkout(e)};

/* ---------- Listes de chantier des comptes pros (table ao_lists : chaque compte ne voit que ses listes) ---------- */
window.AO_LISTS=sb?{async list(){const r=await sb.from('ao_lists').select('id,name,lines,updated_at').order('updated_at',{ascending:false}).limit(200);if(r.error)throw r.error;return r.data||[]},
 async save(name,lines,id){const row={name:String(name).slice(0,80),lines:(lines||[]).slice(0,300),updated_at:new Date().toISOString()};const r=id?await sb.from('ao_lists').update(row).eq('id',id).select('id').single():await sb.from('ao_lists').insert(row).select('id').single();if(r.error)throw r.error;return r.data.id},
 async del(id){const r=await sb.from('ao_lists').delete().eq('id',id);if(r.error)throw r.error}}:null;
/* ---------- Fichiers : stockage privé Supabase (bucket ao-files, équipe seulement) ---------- */
if(sb)window.AO_VPUT=async(bl,nom)=>{if(!cloud.member)throw new Error('connexion requise');const path='boutique/'+String(nom||'photo').replace(/[^\w-]+/g,'_')+'-'+Date.now()+'.jpg';const {error}=await sb.storage.from('ao-photos').upload(path,bl,{contentType:'image/jpeg',cacheControl:'31536000'});if(error)throw error;return sb.storage.from('ao-photos').getPublicUrl(path).data.publicUrl};
/* Fiches techniques, notices… des produits : hébergées chez OVH, en lecture libre, https://avenir-origin.com/docs/m/<fichier>.
   Dépôt et suppression par la page www/api/docs.php (équipe connectée seulement). Les anciens fichiers « p/… » restent lus dans Supabase « ao-docs ». */
const AO_DOCS_BASE='https://avenir-origin.com/docs/';
/* --- SUPER PDP (relais OVH : identifiants gardés côté serveur, jamais dans la page) --- */
const aoPdpApi=()=>(/(^|\.)avenir-origin\.com$/.test(location.hostname)?'':'https://www.avenir-origin.com')+'/api/superpdp.php';
window.AO_PDP={async call(a,q,body,raw){if(!sb)throw new Error('connexion requise');const s=await sb.auth.getSession(),t=s.data&&s.data.session&&s.data.session.access_token;if(!t)throw new Error('connexion requise');
 let r;try{r=await fetch(aoPdpApi()+'?a='+a+(q||''),{method:'POST',headers:{Authorization:'Bearer '+t,'X-AO-Auth':t,'Content-Type':'application/json'},body:body?JSON.stringify(body):''})}catch(e){throw new Error('hébergement OVH injoignable')}
 if(raw&&r.ok&&!/json/.test(r.headers.get('content-type')||''))return{blob:await r.blob(),type:r.headers.get('content-type')||''};
 let j=null;try{j=await r.json()}catch(e){}if(!r.ok||!j||j.ok===false)throw new Error((j&&j.error)||('erreur '+r.status));return j}};
const aoDocsApi=()=>(/(^|\.)avenir-origin\.com$/.test(location.hostname)?'':'https://www.avenir-origin.com')+'/api/docs.php';
async function aoDocsCall(a,name,body,extra){if(!sb)throw new Error('connexion requise');const s=await sb.auth.getSession(),t=s.data&&s.data.session&&s.data.session.access_token;if(!t)throw new Error('connexion requise');
 let r;try{r=await fetch(aoDocsApi()+'?a='+a+'&name='+encodeURIComponent(name)+(extra||''),{method:'POST',headers:{Authorization:'Bearer '+t,'X-AO-Auth':t,'Content-Type':'application/octet-stream'},body:body||''})}catch(e){throw new Error('hébergement OVH injoignable')}
 let j={};try{j=await r.json()}catch(e){}if(!r.ok||!j.ok)throw new Error(j.error||('erreur '+r.status));return j}
window.AO_DOCS={
 base:AO_DOCS_BASE,
 async put(f,pid){const nm=(f.name||'document.pdf').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w.-]+/g,'_').replace(/^[._-]+/,'').slice(-80);
  const ext=(nm.match(/\.(pdf|ldt|ies|zip)$/i)||[])[1];if(!ext)throw new Error('formats acceptés : PDF, LDT, IES ou ZIP');
  if(f.size>25e6)throw new Error('fichier trop lourd (25 Mo au plus)');
  const name=`p${pid}-${Date.now()}-${nm}`;const j=await aoDocsCall('put',name,f);return j.path||('m/'+name)},
 url(path,sec,dl){path=String(path||'');if(/^m\//.test(path))return Promise.resolve(AO_DOCS_BASE+'m/'+encodeURIComponent(path.slice(2)));
  if(!sb)return Promise.reject(new Error('connexion requise'));return sb.storage.from('ao-docs').createSignedUrl(path,sec||600,dl?{download:dl}:undefined).then(({data,error})=>{if(error)throw new Error(/not found|Object not found/i.test(error.message)?'fichier introuvable':error.message);return data.signedUrl})},
 async del(path){path=String(path||'');if(/^m\//.test(path)){try{await aoDocsCall('del',path.slice(2))}catch(e){}return}if(sb)await sb.storage.from('ao-docs').remove([path])}
};
window.AO_FILES={
 async put(f,k){const nm=(f.name||'document').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^\w.-]+/g,'_').slice(-80);
  const path=`${k||'doc'}/${Date.now()}-${nm}`;const {error}=await sb.storage.from('ao-files').upload(path,f,{contentType:f.type||'application/pdf',upsert:false});
  if(error)throw new Error(error.message==='new row violates row-level security policy'?'accès réservé à l\'équipe connectée':error.message);setTimeout(saveNow,300);return path},
 async url(path,sec,dl){const {data,error}=await sb.storage.from('ao-files').createSignedUrl(path,sec||600,dl?{download:dl}:undefined);if(error)throw error;return data.signedUrl},
 async del(path){await sb.storage.from('ao-files').remove([path])}
};

/* ---------- Code provisoire : changement obligatoire à la première connexion ---------- */
function mcDialog(){open(`<h2>Choisissez votre mot de passe</h2><p class="sub">Vous vous êtes connecté avec un code provisoire. Choisissez maintenant votre propre mot de passe : le code provisoire ne fonctionnera plus.</p>
 <form id="mcf"><div class="fld"><label for="mc1">Nouveau mot de passe</label><input id="mc1" type="password" required minlength="12" autocomplete="new-password"></div><div class="fld"><label for="mc2">Confirmer</label><input id="mc2" type="password" required autocomplete="new-password"></div><p class="est">12 caractères minimum, avec une majuscule, une minuscule, un chiffre et un caractère spécial (! # $ % …).</p><div class="row"><button class="pri" style="width:100%">Enregistrer mon mot de passe</button></div><p class="est" id="mcmsg" style="color:var(--bad)"></p></form>`);
 const x=$('#dlg .x');if(x)x.remove()}
document.addEventListener('submit',async e=>{if(e.target.id!=='mcf')return;e.preventDefault();e.stopImmediatePropagation();const p=$('#mc1').value,m=$('#mcmsg');
 if(!pwRule(p))return m.textContent='Mot de passe trop faible : 12 caractères minimum, avec une majuscule, une minuscule, un chiffre et un caractère spécial (! # $ % …).';if(p!==$('#mc2').value)return m.textContent='Les deux mots de passe ne sont pas identiques.';
 const r=await sb.auth.updateUser({password:p,data:{must_change:false}});if(r.error)return m.textContent=r.error.message;cloud.mustChange=false;close();toast('Mot de passe enregistré : bienvenue dans votre espace');acctView()},true);
document.addEventListener('click',e=>{if(cloud.mustChange&&e.target&&e.target.id==='ov'){e.stopImmediatePropagation();e.preventDefault()}},true);

/* ---------- Invitation d'un client avec code provisoire (fonction serveur ao-invite) ---------- */
if(sb)window.AO_INVITE=async o=>{const {data,error}=await sb.functions.invoke('ao-invite',{body:o});
 if(error){let b=null;try{b=await error.context.json()}catch(x){}const er=new Error((b&&b.error)||error.message||'Invitation impossible');er.active=!!(b&&b.active);throw er}
 try{await loadMembers();syncFiches();await loadAccStatus()}catch(x){}return data};

/* ---------- Coordonnées du compte complétées depuis la fiche entreprise / contact ---------- */
async function acctPrefill(){const c=cloud.client;if(!c||!MYAC||!MYAC.clients.length)return;const f=MYAC.clients[0],me=MYAC.me||{};
 const co=(f.type==='Pro'||f.siren)?f:null,ad=String(f.adresse||''),street=f.cp&&ad.includes(f.cp)?ad.split(',').filter(t=>!t.includes(f.cp)).join(',').trim():ad;
 const want={name:c.name||[me.prenom,me.nom].filter(Boolean).join(' '),company:c.company||(co?co.name:''),phone:c.phone||me.mobile||me.tel||f.tel||'',address:c.address||street,cp:c.cp||f.cp||'',city:c.city||f.city||''};
 if(['name','company','phone','address','cp','city'].every(k=>(c[k]||'')===(want[k]||'')))return;
 const r=await sb.rpc('ao_update_profile',{p_name:want.name,p_company:want.company,p_phone:want.phone,p_address:want.address,p_cp:want.cp,p_city:want.city});
 if(!r.error){Object.assign(cloud.client,want);renderAcct()}}

/* ---------- Lecture automatique en ligne via l'API Claude (fonction serveur ao-read, clé côté serveur) ---------- */
const b64=blob=>new Promise((ok,ko)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.onerror=ko;r.readAsDataURL(blob)});
async function readInvoke(body){let r=await sb.functions.invoke('ao-read',{body});
 if(r.error&&r.error.context&&r.error.context.status===401){let ok=false;try{const x=await sb.auth.refreshSession();ok=!x.error&&!!(x.data&&x.data.session)}catch(x){}if(!ok&&cloud.member){cloud.member=null;setTimeout(()=>autoLogout('Votre session a expiré : reconnectez-vous, puis relancez la lecture'),0)}else r=await sb.functions.invoke('ao-read',{body})}
 if(r.error){let b=null;try{b=await r.error.context.json()}catch(x){}const st=r.error.context&&r.error.context.status;const er=new Error(st===401?'Votre connexion a expiré : déconnectez-vous puis reconnectez-vous, et relancez la lecture':((b&&b.error)||r.error.message||'Lecture impossible'));er.code=(b&&b.code)||'';throw er}
 return r.data}
async function apiSample(prompt,opt){opt=opt||{};const images=[];for(const im of (opt.images||[]).slice(0,4)){images.push({data:await b64(im),mime:im.type||'image/jpeg'})}
 const data=await readInvoke({prompt,images,model:/high|sonnet/.test(opt.modelTier||'')?'sonnet':'haiku'});
 return{text:(data&&data.text)||''}}
window.AO_ENREAD=()=>enableApiRead();
async function driveInvoke(body){let r=await sb.functions.invoke('ao-drive',{body});if(r.error&&r.error.context&&r.error.context.status===401){try{await sb.auth.refreshSession()}catch(x){}r=await sb.functions.invoke('ao-drive',{body})}
 if(r.error){let b=null;try{b=await r.error.context.json()}catch(x){}throw new Error((b&&b.error)||r.error.message||'Google Drive indisponible')}return r.data}
if(sb)window.AO_DRIVE={ping:()=>driveInvoke({a:'ping'}),list:()=>driveInvoke({a:'list'}),get:id=>driveInvoke({a:'get',id}),done:(id,month)=>driveInvoke({a:'done',id,month})};
async function enableApiRead(){if(window.claude||!sb||!cloud.member)return;try{const data=await readInvoke({ping:true});if(data&&data.ok){sampleFn=apiSample;canImg=true;cloud.apiRead=true;window.AO_READERR='';if(S.mode==='adm')renderAdm()}else{cloud.apiRead=false;window.AO_READERR=(data&&data.error)||''}}catch(e){cloud.apiRead=false;window.AO_READERR=(e&&e.message)||''}}

/* ---- Page de désinscription (lien « Se désinscrire » des e-mails) ---- */
(function(){const t=new URLSearchParams(location.search).get('desinscription');if(!t||!/^[0-9a-f-]{36}$/i.test(t))return;
 const F='https://zbubfzdisxzfiqvowrss.supabase.co/functions/v1/ao-mail?a=u&t='+t;
 const RS=['Trop d\'e-mails','Le contenu ne m\'intéresse pas','Je ne me suis jamais inscrit','Je n\'ai plus besoin de ces produits','Autre raison'];
 const TP=[['nouveautes','Nouveautés produits'],['offres','Offres et promotions'],['lettre','Lettre mensuelle']];
 const done=(h)=>{$('#dlg').innerHTML='<button class="x" data-act="close" aria-label="Fermer">✕</button>'+h;history.replaceState(null,'',location.pathname)};
 const show=async()=>{let j={};try{const r=await fetch(F);j=await r.json();if(!r.ok)throw new Error(j.error||'Lien invalide')}catch(e){open('<h2>Lien de désinscription</h2><p>'+esc(e.message||'Lien invalide ou expiré')+'</p><p class="est">Écrivez-nous à '+esc(S.soc.email||'contact@avenir-origin.com')+' : nous vous retirons de la liste.</p>');return}
  const em=j.email,opts=(j.opts&&j.opts.length?j.opts:[3,6,12]);
  if(j.mode==='stop'){open(`<h2>Vous êtes déjà désinscrit</h2><p>L'adresse <b>${esc(em)}</b> ne reçoit plus nos e-mails d'information. Vous recevez toujours vos factures et confirmations de commande.</p>`);return}
  open(`<h2>Gérer mes e-mails</h2><p>Adresse : <b>${esc(em)}</b>${j.mode==='pause'&&j.until?' · en pause jusqu\'au '+new Date(j.until).toLocaleDateString('fr-FR'):''}</p>
  <fieldset class="unsf" style="border:0;padding:0;margin:0 0 12px"><legend style="font-weight:700;margin-bottom:6px">Que souhaitez-vous ?</legend>
  ${opts.map((m,i)=>`<label class="unso"><input type="radio" name="unsm" value="p${m}" ${i===0?'checked':''}> Faire une pause de ${m} mois, puis recevoir à nouveau nos e-mails</label>`).join('')}
  <label class="unso"><input type="radio" name="unsm" value="stop"> Ne plus jamais recevoir vos e-mails d'information</label></fieldset>
  <div class="fld"><label for="unsr">Pourquoi ? (facultatif)</label><select id="unsr"><option value="">—</option>${RS.map(x=>`<option>${esc(x)}</option>`).join('')}</select></div>
  <details style="margin:0 0 12px"><summary>Choisir les sujets qui m'intéressent pour plus tard</summary>${TP.map(([k,l])=>`<label class="unso"><input type="checkbox" data-unst="${k}" checked> ${l}</label>`).join('')}</details>
  <div class="row"><button class="pri" id="unsubgo" title="Enregistrer votre choix">Valider mon choix</button><button data-act="close" title="Fermer sans rien changer">Annuler</button></div><p class="est" id="unsubmsg">Vous recevrez toujours vos devis, factures et confirmations de commande.</p>`);
  $('#unsubgo').onclick=async()=>{const b=$('#unsubgo'),v=(document.querySelector('input[name=unsm]:checked')||{}).value||'stop',pause=v!=='stop',months=pause?+v.slice(1):0,topics=[...document.querySelectorAll('[data-unst]:checked')].map(x=>x.dataset.unst);b.disabled=true;
   try{const r=await fetch(F,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mode:pause?'pause':'stop',months,reason:$('#unsr').value,topics})});const k=await r.json();if(!r.ok)throw new Error(k.error||'Erreur');
    if(k.mode==='pause')done('<h2>C\'est noté</h2><p>Nous ne vous écrirons plus jusqu\'au <b>'+new Date(k.until).toLocaleDateString('fr-FR')+'</b>. Ensuite, vous recevrez à nouveau nos nouveautés. Vous pouvez à tout moment vous désinscrire définitivement par le lien en bas de nos e-mails.</p>');
    else done('<h2>C\'est fait</h2><p>L\'adresse <b>'+esc(k.email)+'</b> ne recevra plus nos e-mails d\'information. Vous recevrez toujours vos factures et confirmations de commande. Pour revenir un jour : « Recevoir nos nouveautés » en bas de la boutique.</p>')}
   catch(e){$('#unsubmsg').textContent='Impossible : '+(e.message||e);b.disabled=false}}};
 if(document.readyState==='complete')setTimeout(show,300);else window.addEventListener('load',()=>setTimeout(show,300))})();
(function(){const t=new URLSearchParams(location.search).get('inscription');if(!t||!/^[0-9a-f-]{36}$/i.test(t))return;
 const go=async()=>{try{const r=await fetch('https://zbubfzdisxzfiqvowrss.supabase.co/functions/v1/ao-mail?a=sc&t='+t);const j=await r.json();if(!r.ok)throw new Error(j.error||'Lien invalide');open('<h2>Inscription confirmée</h2><p>L\'adresse <b>'+esc(j.email)+'</b> recevra nos nouveautés. Vous pourrez vous désinscrire à tout moment par le lien en bas de chaque e-mail.</p>')}catch(e){open('<h2>Confirmation impossible</h2><p>'+esc(e.message||'Lien invalide ou expiré')+'</p><p class="est">Refaites la demande depuis « Recevoir nos nouveautés » en bas de la boutique.</p>')}history.replaceState(null,'',location.pathname)};
 if(document.readyState==='complete')setTimeout(go,300);else window.addEventListener('load',()=>setTimeout(go,300))})();
