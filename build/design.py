"""Ajoute le design de la boutique (boutique.css + boutique.js + aide) à une page de l'appli.
Utilisé par build.py (site en ligne) et pour la version Claude :  python3 build/design.py entree.html sortie.html
Peut être relancé sans risque : l'ancienne version du bloc est retirée puis remise."""
import re,sys,os
D=os.path.dirname(os.path.abspath(__file__))
A,Z='/*BOUTIQUE-DEBUT*/','/*BOUTIQUE-FIN*/'
AIDE=''' <!--BOUTIQUE-AIDE--><h2 id="h-design">Changer les photos et les textes de la boutique</h2>
 <p>Tout se passe dans <span class="kbd">Réglages</span> → <span class="kbd">Modifier l'apparence</span>. Rien n'est visible des clients avant « Mettre en ligne », sauf les photos des produits, enregistrées tout de suite.</p>
 <div class="flow">
  <div class="st"><b>Ouvrir</b><span>Réglages (en haut à droite) → « Modifier l'apparence »</span></div>
  <div class="st"><b>Choisir</b><span>Page d'accueil, Lieux à éclairer, Catégories ou Photos des produits</span></div>
  <div class="st"><b>Changer la photo</b><span>L'appli cadre toute seule ; glissez et zoomez pour ajuster, puis « Valider »</span></div>
  <div class="st"><b>Aperçu</b><span>Vous voyez la boutique avec vos changements, sans la mettre en ligne</span></div>
  <div class="st auto"><b>Mettre en ligne</b><span>La boutique est à jour pour tous les visiteurs</span></div>
 </div>
 <div style="display:flex;flex-wrap:wrap;gap:22px;align-items:flex-start;margin:16px 0">
  <svg viewBox="0 0 220 400" width="200" role="img" aria-label="Écran de téléphone : apparence de la boutique"><rect x="2" y="2" width="216" height="396" rx="26" fill="#FFFDF8" stroke="#2B2118" stroke-width="3"/><g font-family="Inter,sans-serif" fill="#2B2118"><text x="18" y="42" font-size="14" font-weight="700">Apparence de la boutique</text><g font-size="11"><rect x="16" y="58" width="188" height="34" rx="8" fill="#F3EBDD"/><text x="26" y="79">Page d'accueil</text><rect x="16" y="98" width="188" height="150" rx="8" fill="none" stroke="#E8DCC8"/><text x="26" y="118" font-weight="700">Lieux à éclairer</text><rect x="26" y="128" width="76" height="50" rx="5" fill="#4B423E"/><circle cx="64" cy="150" r="10" fill="#F2D59B"/><rect x="110" y="138" width="86" height="28" rx="7" fill="none" stroke="#2B2118"/><text x="116" y="156" font-size="9.5">Changer la photo</text><text x="26" y="200" font-size="10">Façade et entrée</text><rect x="26" y="208" width="168" height="26" rx="6" fill="none" stroke="#CDBFA9"/><text x="34" y="225" font-size="9.5">applique exter, hublot</text><rect x="16" y="256" width="188" height="34" rx="8" fill="#F3EBDD"/><text x="26" y="277">Catégories</text><rect x="16" y="296" width="188" height="34" rx="8" fill="#F3EBDD"/><text x="26" y="317">Photos des produits</text><rect x="16" y="344" width="80" height="34" rx="8" fill="none" stroke="#2B2118"/><text x="38" y="365">Aperçu</text><rect x="102" y="344" width="102" height="34" rx="8" fill="#2B2118"/><text x="114" y="365" fill="#FFFDF8">Mettre en ligne</text></g></g></svg>
  <svg viewBox="0 0 220 400" width="200" role="img" aria-label="Écran de téléphone : recadrage d'une photo"><rect x="2" y="2" width="216" height="396" rx="26" fill="#1E1711" stroke="#2B2118" stroke-width="3"/><g font-family="Inter,sans-serif" fill="#fff" font-size="11"><text x="110" y="50" text-anchor="middle">Glissez la photo,</text><text x="110" y="66" text-anchor="middle">puis réglez le zoom</text><rect x="20" y="86" width="180" height="180" rx="6" fill="#fff"/><path d="M70 160h80l12 38H58z" fill="#3A3630"/><path d="M58 198h104v7H58z" fill="#F2D59B"/><path d="M110 118v-14m-6 6 6-6 6 6M110 232v14m-6-6 6 6 6-6" stroke="#B8893B" stroke-width="2.5" fill="none"/><path d="M30 292h160" stroke="#8D7B66" stroke-width="4" stroke-linecap="round"/><circle cx="82" cy="292" r="9" fill="#E2B45E"/><rect x="20" y="318" width="180" height="28" rx="7" fill="none" stroke="#fff"/><text x="110" y="336" text-anchor="middle">Recadrer automatiquement</text><rect x="20" y="354" width="84" height="28" rx="7" fill="none" stroke="#fff"/><text x="62" y="372" text-anchor="middle">Annuler</text><rect x="116" y="354" width="84" height="28" rx="7" fill="#E2B45E"/><text x="158" y="372" text-anchor="middle" fill="#2B2118" font-weight="700">Valider</text></g></svg>
 </div>
 <p class="est">Tailles idéales : accueil 1920 × 1080, lieu 1200 × 900, produit 1200 × 1200. En dessous, l'appli prévient que la photo risque d'être floue. N'utilisez que des photos à vous ou dont le propriétaire a donné son accord.</p><!--/BOUTIQUE-AIDE-->
'''
FAQ=''' <!--BOUTIQUE-FAQ--><details><summary>Comment un produit arrive-t-il dans « Bureau » ou « Façade et entrée » ?</summary><p>Par les mots de sa désignation et de ses catégories. Dans Réglages → Modifier l'apparence → Lieux à éclairer, la ligne « Mots qui rattachent les produits » se règle lieu par lieu : la virgule veut dire « ou », l'espace veut dire « et ». Le nombre de produits rattachés s'affiche dessous.</p></details>
 <details><summary>D'où viennent les filtres Lumière, Étanchéité, Culot et Pose ?</summary><p>L'appli les lit dans la désignation du produit : « 3000 K », « IP65 », « GU10 », « encastré »… Si l'information manque dans la désignation, le produit n'apparaît pas quand on utilise ce filtre : complétez sa désignation dans Dolibarr ou dans Produits & stock.</p></details>
 <details><summary>Les images de façade, bureau, commerce et jardin sont-elles à moi ?</summary><p>Ce sont des images 3D créées pour la boutique : vous pouvez les garder. Elles montrent une ambiance, pas vos produits. Remplacez-les par vos chantiers quand vous avez des photos.</p></details><!--/BOUTIQUE-FAQ-->
'''
TPS=''' <!--BOUTIQUE-TEMPS--><tr><td>Changer la photo d'accueil, d'un lieu ou d'une catégorie</td><td>1 min</td><td>10 à 20 min (module PrestaShop, recadrage à part)</td></tr><!--/BOUTIQUE-TEMPS-->
'''
def apply(h):
    h=re.sub(r'<style>/\*BOUTIQUE-DEBUT\*/.*?/\*BOUTIQUE-FIN\*/</style>\n?','',h,flags=re.S)
    h=re.sub(r'\n/\*BOUTIQUE-DEBUT\*/.*?/\*BOUTIQUE-FIN\*/\n','',h,flags=re.S)
    for t in('AIDE','FAQ','TEMPS'):h=re.sub(r' ?<!--BOUTIQUE-%s-->.*?<!--/BOUTIQUE-%s-->\n'%(t,t),'',h,flags=re.S)
    css=open(D+'/boutique.css').read();js=open(D+'/boutique.js').read()
    m=re.search(r"\n/\* =+ VERSION EN LIGNE : SUPABASE",h);i=m.start() if m else h.rindex("render();if(/^#(produit|categorie)-/")
    h=h[:i]+'\n'+A+'\n'+js+Z+'\n'+h[i:]
    j=h.index('<section id="help">');h=h[:j]+'<style>'+A+'\n'+css+Z+'</style>\n'+h[j:]
    if 'h-envente' in h:h=h.replace(' <h2 id="h-envente">',AIDE+' <h2 id="h-envente">',1)
    if '#h-design' not in h:h=h.replace('<a href="#h-banque">Banque</a>','<a href="#h-design">Photos de la boutique</a><a href="#h-banque">Banque</a>',1)
    h=h.replace(' <h2 id="h-faq">FAQ</h2>\n',' <h2 id="h-faq">FAQ</h2>\n'+FAQ,1)
    k=h.index('<h3>Temps par opération</h3>');k=h.index('<tbody>\n',k)+8;h=h[:k]+TPS+h[k:]
    # photos supplémentaires gardées à la ré-importation Dolibarr
    h=h.replace("'dly','imgPath'];","'dly','imgPath','imgs'];")
    # délai de 48 h retiré (22/12, demande de Boubou)
    for o,n in[("L'éclairage pro, livré en 48 h","L'éclairage pro"),(', livraison 48 h partout en France.',', livraison partout en France.'),(' et livraison 48 h.','.'),('(livraison 48 h, stock)','(stock, prix pro ; ne jamais promettre de délai de livraison)'),('<dd>48 h en France métropolitaine</dd>','<dd>France métropolitaine</dd>')]:h=h.replace(o,n)
    # bulles d'aide : « adm » sur <body> entrait en conflit avec la mise en page .adm de la gestion (en-tête écrasé)
    h=h.replace("document.body.classList.toggle('adm',","document.body.classList.toggle('bulles-adm',").replace('body.adm ','body.bulles-adm ').replace('body.adm.','body.bulles-adm.')
    return h
if __name__=='__main__':
    out=apply(open(sys.argv[1]).read());open(sys.argv[2],'w').write(out);print('ok',len(out))
