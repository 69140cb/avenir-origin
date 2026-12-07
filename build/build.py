import re,shutil,os
SRC='/home/claude/suite/index.html';OUT='/home/claude/avenir-origin/index.html'
h=open(SRC).read()
def rep(o,n,c=1):
    global h
    assert o in h,o[:60]
    h=h.replace(o,n,c)
# 1. head
rep('<title>Avenir Origin Suite</title>','''<title>Avenir Origin · Éclairage pro</title>
<meta name="theme-color" content="#FAF6EF">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="icon" href="favicon-32.png" sizes="32x32">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Avenir Origin">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js"></script>''')
# 2. no client data in code
h,n=re.subn(r'\(function loadTiers\(\)\{const D=\{.*?\};\n','(function loadTiers(){const D={"cl":[],"su":[]};\n',h,count=1,flags=re.S);assert n==1
# 3. cloud module + boot
cloud=open('/home/claude/avenir-origin/build/cloud.js').read()
rep("render();if(/^#(produit|categorie)-/.test(location.hash))route();",cloud+"\ncloudBoot().then(()=>{if(/^#(produit|categorie)-/.test(location.hash))route()});\nif('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});")
# 4b. account button + client roles
rep('<button class="cartb" id="cartBtn" data-act="cart">','<button class="acctb" id="acctBtn" type="button">Se connecter</button>\n  <button class="cartb" id="cartBtn" data-act="cart">')
rep("<td>${u.id===1?'<b>Gérant</b>':`<select data-act=\"urole\" data-v=\"${u.id}\" style=\"max-width:170px\">${roles.map(","<td>${u.id===1?'<b>Gérant</b>':`<select data-act=\"urole\" data-v=\"${u.id}\" style=\"max-width:170px\">${[...roles,'Client','Client pro'].map(")
# 4. css
rep('</head>','<style>.savebadge{font-size:12px;color:var(--ok);font-weight:550;white-space:nowrap;padding:0 6px}.savebadge.bad{color:var(--bad)}.acctb{min-height:40px;border-radius:99px;padding:0 14px}.acctb[hidden]{display:none}.lgdlg h2{font-size:24px}.lgdlg .lgk{margin-bottom:6px}body:not(.space-adm) .savebadge{display:none}@media(max-width:600px){.savebadge{display:none}}</style>\n</head>')
# 5. help texts
h=re.sub(r"<details><summary>La connexion est-elle vraiment sécurisée \?</summary><p>.*?</p></details>","<details><summary>La connexion est-elle sécurisée ?</summary><p>Oui : les comptes et les mots de passe sont gérés par Supabase (mots de passe chiffrés, jamais visibles, même par le gérant), la connexion est chiffrée (HTTPS), et la base refuse toute lecture à une personne qui n'est pas invitée dans l'équipe. Seul le catalogue (sans prix d'achat) est lisible par la boutique publique.</p></details><details><summary>Où sont enregistrées mes données ?</summary><p>Dans la base Supabase d'Avenir Origin (projet séparé de l'appli foot), à chaque modification, après une seconde environ. En haut de l'écran, « Enregistré » le confirme ; en rouge, la connexion a échoué et l'appli réessaie à la modification suivante. Si deux personnes modifient la même rubrique au même moment, la dernière enregistrée l'emporte.</p></details>",h,count=1,flags=re.S)
h=h.replace("J'ai oublié mon mot de passe, que faire ?</summary><p>Le gérant ouvre Utilisateurs & droits et clique « Réinitialiser » : il vous donne un mot de passe provisoire, à remplacer à la connexion. Cela débloque aussi un compte bloqué après 5 erreurs.</p>","J'ai oublié mon mot de passe, que faire ?</summary><p>Sur l'écran de connexion, cliquez « Mot de passe oublié » : un e-mail arrive avec un lien pour en choisir un nouveau. Le gérant peut aussi l'envoyer depuis Utilisateurs & droits.</p>")
open(OUT,'w').write(h)
os.makedirs('/home/claude/avenir-origin/img',exist_ok=True)
for f in os.listdir('/home/claude/suite/img'): shutil.copy('/home/claude/suite/img/'+f,'/home/claude/avenir-origin/img/'+f)
print('ok',len(h))
