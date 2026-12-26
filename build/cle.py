"""Face ID / empreinte : version de la bibliothèque Supabase, notice, FAQ. Appelé par build.py ; relançable sans risque.
   python3 build/cle.py index.html"""
import re,sys
LIB='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js'
def fig(n,f,t):return f'<figure class="vg-f"><img src="img/notice/{f}" alt="{t}" loading="lazy" width="390" height="760"><figcaption><b>{n}.</b> {t}</figcaption></figure>'
AIDE=''' <!--CLE-AIDE--><h2 id="h-cle">Face ID / empreinte</h2>
 <p>Connectez-vous à la gestion avec votre visage ou votre doigt : Face ID ou Touch ID (iPhone, Mac), empreinte ou visage (Android, Samsung). <b>Le mot de passe reste toujours valable en secours.</b></p>
 <ol class="steps">
  <li>Sur l'iPhone, installez d'abord l'appli : Safari → <span class="kbd">Partager</span> → <span class="kbd">Sur l'écran d'accueil</span>.</li>
  <li>Ouvrez <b>www.avenir-origin.com</b> et connectez-vous une fois avec votre mot de passe.</li>
  <li>L'appli propose « Activer Face ID ou l'empreinte ? » : touchez <span class="kbd">Activer sur cet appareil</span>, puis montrez votre visage ou posez votre doigt.</li>
  <li>Les fois suivantes, touchez <span class="kbd">Face ID / empreinte</span>. Si la double authentification est activée, le code à 6 chiffres reste demandé ensuite.</li>
  <li>Pour ajouter ou retirer un appareil : <span class="kbd">Pilotage</span> → <span class="kbd">Réglages</span> → encadré « Face ID / empreinte ».</li>
  <li>Dirigeant : cochez <b>Proposer aussi à toute l'équipe</b> quand vous êtes prêt. Décoché, c'est proposé au dirigeant seulement.</li>
 </ol>
 <div class="vg-row">'''+fig(1,'cle-1.jpg','Après le mot de passe : « Activer sur cet appareil »')+fig(2,'cle-2.jpg','Ensuite : « Face ID / empreinte »')+fig(3,'cle-3.jpg','Réglages : vos appareils, « Retirer »')+'''</div><!--/CLE-AIDE-->
'''
FAQ=''' <!--CLE-FAQ--><details><summary>Mon visage ou mon empreinte sont-ils enregistrés sur le site ?</summary><p>Non. Ils ne quittent jamais votre appareil. Le site ne garde qu'une clé de vérification, inutilisable seule.</p></details>
 <details><summary>Face ID ou l'empreinte ne marche pas, que faire ?</summary><p>Connectez-vous avec votre mot de passe : il reste toujours valable. Vérifiez que vous êtes bien sur www.avenir-origin.com (la clé ne marche à aucune autre adresse) et que le verrouillage par visage, empreinte ou code est activé sur l'appareil. Cette fonction est encore en version bêta chez Supabase, qui gère les comptes.</p></details>
 <details><summary>J'ai perdu mon téléphone, quelqu'un peut-il entrer avec Face ID ?</summary><p>Il lui faudrait votre visage, votre empreinte ou le code de votre téléphone. Par sécurité, connectez-vous depuis un autre appareil avec votre mot de passe, puis Réglages → « Face ID / empreinte » → <b>Retirer</b>.</p></details>
 <details><summary>Faut-il l'activer sur chaque appareil ?</summary><p>En général une fois par famille d'appareils : une clé créée sur l'iPhone peut être partagée avec votre Mac par le trousseau iCloud, et une clé Android par votre compte Google. Sinon, activez-la aussi sur l'autre appareil.</p></details><!--/CLE-FAQ-->
'''
def apply(h):
    h=re.sub(r'https://cdn\.jsdelivr\.net/npm/@supabase/supabase-js@[\d.]+/dist/umd/supabase(\.min)?\.js',LIB,h)
    for t in('AIDE','FAQ'):h=re.sub(r' ?<!--CLE-%s-->.*?<!--/CLE-%s-->\n'%(t,t),'',h,flags=re.S)
    a=' <h2 id="h-2fa">';assert h.count(a)==1;h=h.replace(a,AIDE+a)
    if '#h-cle"' not in h:h=h.replace('<a href="#h-2fa">','<a href="#h-cle">Face ID / empreinte</a><a href="#h-2fa">',1)
    a=' <details><summary>Comment activer la double authentification ?';assert h.count(a)==1;h=h.replace(a,FAQ+a)
    return h
if __name__=='__main__':
    s=open(sys.argv[1]).read();open(sys.argv[1],'w').write(apply(s))
