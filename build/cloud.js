/* ================= VERSION EN LIGNE : SUPABASE (base de données + connexion) ================= */
const SB_URL='https://zbubfzdisxzfiqvowrss.supabase.co',SB_KEY='sb_publishable_QohWzFNg329pLlsg7W3txg_jRgd6wQW';
const sb=window.supabase?window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'ao-auth'}}):null;
const KEYS=['products','clients','suppliers','orders','purchases','ecr','rec','mvts','opps','campaigns','tickets','leaves','staff','mos','boms','avoirs','charges','soc','sdocs','log','efStat','erSent','refMap','roles','misc'];
const cloud={ready:false,member:null,last:{},timer:null,saving:false,dirty:false,members:[],authMsg:'',mode:'login'};
const enc=v=>JSON.parse(JSON.stringify(v,function(k,x){const o=this[k];if(o instanceof Date)return{__d:o.getTime()};if((k==='url'||k==='logo')&&typeof o==='string'&&o.startsWith('blob:'))return null;return x}));
const dec=v=>JSON.parse(JSON.stringify(v),(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===1&&typeof x.__d==='number'?new Date(x.__d):x);
const getKey=k=>k==='misc'?{cash:S.cash,auto:S.auto,lockDate:S.lockDate,seo:SEO}:S[k];
function setKey(k,v){if(k==='misc'){if(v){if(v.cash!=null)S.cash=v.cash;S.auto=!!v.auto;S.lockDate=v.lockDate||null;if(v.seo)Object.assign(SEO,v.seo)}return}if(k==='roles'){Object.keys(v||{}).forEach(r=>{if(S.roles[r])S.roles[r]=v[r]});return}S[k]=v}
function publicCatalog(){return S.products.map(p=>({id:p.id,ref:p.ref,ean:p.ean,name:p.name,cat:p.cat,price:p.price,stock:p.stock>0?Math.min(p.stock,99):0,min:0,cost:0,sup:'',img:p.img,src:p.src,url:p.url,mt:p.mt,md:p.md,kw:p.kw,alt:p.alt,desc:p.desc}))}
function saveSoon(){if(!cloud.member)return;clearTimeout(cloud.timer);cloud.timer=setTimeout(saveNow,1200)}
async function saveNow(){if(!cloud.member||!sb)return;if(cloud.saving){cloud.dirty=true;return}cloud.saving=true;
 try{const rows=[];for(const k of KEYS){if(k==='roles'&&!(me()&&me().role==='Gérant'))continue;const d=enc(getKey(k)),s=JSON.stringify(d);if(cloud.last[k]!==s){rows.push({key:k,data:d,updated_at:new Date().toISOString()});cloud.last[k]=s}}
  const pc=enc(publicCatalog()),ps=JSON.stringify(pc);if(cloud.last.public_catalog!==ps){rows.push({key:'public_catalog',data:pc,updated_at:new Date().toISOString()});cloud.last.public_catalog=ps}
  if(rows.length){const r=await sb.from('ao_docs').upsert(rows,{onConflict:'key'});if(r.error){rows.forEach(x=>delete cloud.last[x.key]);throw r.error}setSaved('Enregistré')}}
 catch(e){setSaved('Non enregistré : '+(e.message||'réseau'),true)}
 cloud.saving=false;if(cloud.dirty){cloud.dirty=false;saveSoon()}}
function setSaved(t,bad){let b=document.getElementById('saveBadge');if(!b){b=document.createElement('span');b.id='saveBadge';b.className='savebadge';const top=document.querySelector('.top');top&&top.insertBefore(b,document.getElementById('uTile'))}b.textContent=t;b.classList.toggle('bad',!!bad);b.title=bad?'Vérifiez la connexion internet ; l\'appli réessaie à la prochaine modification':'Toutes les modifications sont enregistrées dans la base Avenir Origin'}
async function loadAll(){const r=await sb.from('ao_docs').select('key,data');if(r.error)throw r.error;const got={};(r.data||[]).forEach(x=>got[x.key]=x.data);
 KEYS.forEach(k=>{if(got[k]!==undefined){setKey(k,dec(got[k]));cloud.last[k]=JSON.stringify(got[k])}});
 if(got.public_catalog)cloud.last.public_catalog=JSON.stringify(got.public_catalog);
 await loadMembers();await mergeInbox();saveSoon()}
async function loadMembers(){const r=await sb.from('ao_members').select('*').order('id');if(r.error)throw r.error;cloud.members=r.data||[];
 S.users=cloud.members.map(m=>({id:m.id,name:m.name||m.email,email:m.email,role:m.role,on:m.active,last:null,uid:m.user_id,pw:!!m.user_id,ext:m.role==='Comptable'}))}
async function mergeInbox(){const r=await sb.from('ao_inbox').select('*').eq('handled',false).order('id');if(r.error||!r.data||!r.data.length)return;let n=0;
 for(const x of r.data){const p=x.payload||{};let c=S.clients.find(y=>y.email&&y.email===p.email);
  if(!c){c={id:Math.max(0,...S.clients.map(y=>y.id))+1,name:p.name||p.email,type:p.type||'Particulier',email:p.email,city:p.city||'',stage:'Client',notes:['Créé par une commande en ligne'],follow:''};S.clients.push(c)}
  const o={id:Math.max(1000,...S.orders.map(y=>y.id))+1,client:c.id,date:new Date(x.created_at),status:'Payée',paid:true,carrier:'',track:'',lines:(p.lines||[]).filter(l=>P(l.pid)).map(l=>({pid:l.pid,qty:l.qty,pu:l.pu}))};
  if(!o.lines.length)continue;o.lines.forEach(l=>P(l.pid).stock-=l.qty);S.orders.push(o);n++;
  await sb.from('ao_inbox').update({handled:true}).eq('id',x.id)}
 if(n)setTimeout(()=>toast(n+' commande(s) de la boutique en ligne ajoutée(s)'),600)}
async function loadPublic(){if(!sb)return;const r=await sb.from('ao_docs').select('data').eq('key','public_catalog').maybeSingle();if(!r.error&&r.data&&Array.isArray(r.data.data)&&r.data.data.length){S.products=dec(r.data.data);if(S.mode==='shop')renderShop()}}
async function syncMembers(){if(!cloud.member||!sb||!rightOf('users'))return;for(const u of S.users){const m=cloud.members.find(x=>x.id===u.id);
  if(!m){const r=await sb.from('ao_members').insert({email:u.email.toLowerCase(),name:u.name,role:u.role,active:u.on}).select().single();if(!r.error){u.id=r.data.id;cloud.members.push(r.data)}else toast('Utilisateur non enregistré : '+r.error.message);continue}
  if(m.name!==u.name||m.role!==u.role||m.active!==u.on||m.email!==u.email){const r=await sb.from('ao_members').update({name:u.name,role:u.role,active:u.on,email:u.email.toLowerCase()}).eq('id',m.id).select().single();if(!r.error)Object.assign(m,r.data)}}}
const _renderAdm=renderAdm;renderAdm=function(){_renderAdm.apply(this,arguments);saveSoon();if(cloud.member&&S.tab==='users')syncMembers()};
const _renderShop=renderShop;renderShop=function(){_renderShop.apply(this,arguments);saveSoon()};
async function afterSignIn(session){cloud.authMsg='';if(!session){cloud.member=null;S.me=null;return render()}
 const c=await sb.rpc('ao_claim');const role=c.data;
 if(!role){cloud.authMsg='Ce compte ('+(session.user.email||'')+') n\'est pas invité dans l\'équipe Avenir Origin, ou il est désactivé. Demandez au gérant de vous ajouter dans Utilisateurs & droits avec cet e-mail.';await sb.auth.signOut();cloud.member=null;S.me=null;S.mode='adm';return render()}
 try{await loadAll()}catch(e){cloud.authMsg='Lecture de la base impossible : '+(e.message||e);S.me=null;return render()}
 const m=cloud.members.find(x=>x.user_id===session.user.id);cloud.member=m;S.me=m.id;const u=me();u.last=new Date();
 S.cur={u:m.id,d:new Date(),f:new Date(),app:/Mobi|iPhone|Android/i.test(navigator.userAgent)?'Mobile':'Ordinateur',ecr:[]};S.log.push(S.cur);
 S.space='adm';S.mode='adm';S.dd=null;lastAct=Date.now();render();setSaved('Enregistré');toast('Connecté : '+u.name+' ('+u.role+')')}
function loginView(){
 if(!sb)return`<div class="login lgbox"><span class="lgk">${ico('efac')}</span><h2>Connexion impossible</h2><p class="sub">La base de données ne répond pas (pas de connexion internet ?). Rechargez la page.</p></div>`;
 const msg=cloud.authMsg?`<p class="est" style="color:var(--bad)">${esc(cloud.authMsg)}</p>`:'';
 if(cloud.mode==='signup')return`<div class="login lgbox"><span class="lgk">${ico('efac')}</span><h2>Créer mon accès</h2><p class="sub">Pour les personnes invitées par le gérant : utilisez l'e-mail qu'il a enregistré.</p>${msg}
  <form id="sgf"><div class="fld"><label for="lge">E-mail</label><input id="lge" type="email" required autocomplete="username"></div><div class="fld"><label for="lgp">Mot de passe</label><input id="lgp" type="password" required minlength="10" autocomplete="new-password"></div><div class="fld"><label for="lgp2">Confirmer</label><input id="lgp2" type="password" required autocomplete="new-password"></div><p class="est">10 caractères minimum, avec au moins une lettre et un chiffre.</p><div class="row"><button class="pri" style="width:100%">Créer mon accès</button></div><p class="est" id="lgmsg" style="color:var(--bad)"></p></form>
  <p class="est" style="margin-top:12px"><a href="#gestion" data-act="authmode" data-v="login">J'ai déjà un accès : me connecter</a></p></div>`;
 if(cloud.mode==='forgot')return`<div class="login lgbox"><span class="lgk">${ico('efac')}</span><h2>Mot de passe oublié</h2><p class="sub">Vous recevez un e-mail avec un lien pour choisir un nouveau mot de passe.</p>${msg}
  <form id="fgf"><div class="fld"><label for="lge">E-mail</label><input id="lge" type="email" required autocomplete="username"></div><div class="row"><button class="pri" style="width:100%">Recevoir le lien</button></div><p class="est" id="lgmsg"></p></form>
  <p class="est" style="margin-top:12px"><a href="#gestion" data-act="authmode" data-v="login">Retour à la connexion</a></p></div>`;
 return`<div class="login lgbox"><span class="lgk">${ico('efac')}</span><h2>Gestion Avenir Origin</h2><p class="sub">Espace réservé à l'équipe.</p>${msg}
  <form id="lgf"><div class="fld"><label for="lge">E-mail</label><input id="lge" type="email" required autocomplete="username"></div><div class="fld"><label for="lgp">Mot de passe</label><input id="lgp" type="password" required autocomplete="current-password"></div><div class="row"><button class="pri" style="width:100%">Se connecter</button></div><p class="est" id="lgmsg" style="color:var(--bad)"></p></form>
  <p class="est" style="margin-top:12px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><a href="#gestion" data-act="authmode" data-v="forgot">Mot de passe oublié</a><a href="#gestion" data-act="authmode" data-v="signup">Première fois : créer mon accès</a></p></div>`;
}
function tmpPwForm(id){const u=S.users.find(x=>x.id===id);if(!u)return;
 open(`<h2>Accès de ${esc(u.name)}</h2><p>${u.uid?'Cette personne a déjà créé son accès. Vous pouvez lui envoyer un e-mail pour qu\'elle choisisse un nouveau mot de passe.':'Invitation enregistrée pour <b>'+esc(u.email)+'</b>. Envoyez-lui l\'adresse de la gestion : elle clique « Première fois : créer mon accès » et choisit son mot de passe avec cet e-mail.'}</p>
 <pre class="inv" id="invTxt" style="white-space:pre-wrap">${esc('Gestion Avenir Origin : '+location.origin+location.pathname+'#gestion\nIdentifiant : '+u.email+(u.uid?'':'\nPremière connexion : « Première fois : créer mon accès »'))}</pre>
 <div class="row"><button data-act="copyinv">Copier le message</button>${u.uid?`<button class="pri" data-act="sendreset" data-v="${u.id}">Envoyer le lien de mot de passe</button>`:''}</div>`)}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
 if(a==='authmode'){e.preventDefault();e.stopImmediatePropagation();cloud.mode=b.dataset.v;cloud.authMsg='';return renderAdm()}
 if(a==='sendreset'){const u=S.users.find(x=>x.id===+b.dataset.v);const r=await sb.auth.resetPasswordForEmail(u.email,{redirectTo:location.origin+location.pathname+'#gestion'});return toast(r.error?'Envoi impossible : '+r.error.message:'E-mail envoyé à '+u.email)}
 if(a==='logout'){e.stopImmediatePropagation();jrTouch();await saveNow();S.cur=null;close();cloud.member=null;S.me=null;S.pwChange=false;cloud.mode='login';try{await sb.auth.signOut()}catch(x){}S.mode='adm';render();return toast('Déconnecté')}
},true);
document.addEventListener('submit',async e=>{const f=e.target;if(!['lgf','lgset','sgf','fgf','pwf','tpf'].includes(f.id))return;e.preventDefault();e.stopImmediatePropagation();
 const msg=$('#lgmsg')||$('#pwmsg'),say=(t,bad=true)=>{if(msg){msg.textContent=t;msg.style.color=bad?'var(--bad)':'var(--ok)'}};
 if(!sb)return say('Base de données injoignable');
 if(f.id==='lgf'){say('Connexion…',false);const r=await sb.auth.signInWithPassword({email:$('#lge').value.trim().toLowerCase(),password:$('#lgp').value});if(r.error){$('#lgp').value='';return say(/confirm/i.test(r.error.message)?'Adresse e-mail pas encore confirmée : cliquez le lien reçu par e-mail.':'E-mail ou mot de passe incorrect.')}return afterSignIn(r.data.session)}
 if(f.id==='sgf'){const p=$('#lgp').value;if(!pwRule(p))return say('Mot de passe trop faible : 10 caractères, une lettre et un chiffre au minimum.');if(p!==$('#lgp2').value)return say('Les deux mots de passe ne sont pas identiques.');
  const r=await sb.auth.signUp({email:$('#lge').value.trim().toLowerCase(),password:p,options:{emailRedirectTo:location.origin+location.pathname+'#gestion'}});if(r.error)return say(r.error.message);
  if(r.data.session)return afterSignIn(r.data.session);cloud.mode='login';cloud.authMsg='';renderAdm();return toast('Vérifiez vos e-mails : cliquez le lien de confirmation, puis connectez-vous.')}
 if(f.id==='fgf'){const r=await sb.auth.resetPasswordForEmail($('#lge').value.trim().toLowerCase(),{redirectTo:location.origin+location.pathname+'#gestion'});return say(r.error?r.error.message:'Si cet e-mail a un accès, le lien vient de partir. Pensez aux courriers indésirables.',!!r.error)}
 if(f.id==='pwf'){const p=$('#pw1').value;if(!pwRule(p))return say('Mot de passe trop faible : 10 caractères, une lettre et un chiffre au minimum.');if(p!==$('#pw2').value)return say('Les deux mots de passe ne sont pas identiques.');const r=await sb.auth.updateUser({password:p});if(r.error)return say(r.error.message);S.pwChange=false;cloud.recovery=false;renderAdm();return toast('Mot de passe enregistré')}
},true);
setInterval(()=>{if(cloud.member&&Date.now()-lastAct>IDLE_MIN*6e4){saveNow();cloud.member=null;sb&&sb.auth.signOut();autoLogout('Déconnecté après '+IDLE_MIN+' minutes sans activité')}},20000);
window.addEventListener('beforeunload',()=>{if(cloud.member){jrTouch();saveNow()}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&cloud.member){jrTouch();saveNow()}});
if(!window.claude)dlFn={save:async({filename,data})=>{const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data]));const a=document.createElement('a');a.href=u;a.download=filename;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(u);a.remove()},1500)}};
async function cloudBoot(){if(!sb){render();return}
 sb.auth.onAuthStateChange((ev,session)=>{if(ev==='PASSWORD_RECOVERY'){cloud.recovery=true;S.space='adm';S.mode='adm';S.pwChange=true;afterSignIn(session)}});
 const {data:{session}}=await sb.auth.getSession();
 if(session&&(S.space==='adm'||/type=(recovery|signup)/.test(location.hash))){S.space='adm';return afterSignIn(session)}
 render();loadPublic()}
const _checkout=checkout;checkout=function(e){if(!cloud.member&&sb&&S.cart.length){const pay={name:$('#cn').value.trim(),email:$('#ce').value.trim().toLowerCase(),city:$('#cv').value.trim(),type:$('#ct').value,lines:S.cart.map(l=>({pid:l.pid,qty:l.qty,pu:P(l.pid).price}))};sb.from('ao_inbox').insert({payload:pay}).then(r=>{if(r.error)console.warn(r.error)})}return _checkout(e)};
