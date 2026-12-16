# Guide « S&C ElectricByFranck » : installation et utilisation

*Version de l'app décrite : **v64** (la version installée s'affiche dans Réglages › À propos).*

## Ce que fait l'app, et ce qui sort du téléphone

L'app sert à **gérer ton quart** (tâches, Work Orders, checklist, rapport), à **retrouver vite la bonne page de tes
manuels**, et à garder tes **quarts passés** dans le Carnet.
Elle fonctionne **entièrement hors ligne** ; rien ne quitte le téléphone (sauf si tu actives l'agent IA, voir ci-dessous).

- **Sur le téléphone** : tes quarts, tâches, photos, manuels PDF et leur texte, ton carnet, **My Place** (chiffré),
  signets, favoris et réglages.
- **Agent IA (optionnel, désactivé par défaut)** : si tu l'actives, ta question et les quelques pages de manuels trouvées
  partent vers **ton** service d'IA (avec ta clé). **Ton carnet, tes quarts, tâches, photos et My Place ne sont jamais
  envoyés.**
- **Verrou intégré** : l'app ne peut se connecter à rien d'autre que ces services (Content Security Policy).

---

## 1. Installer sur l'iPhone

1. Ouvre l'adresse de l'app dans **Safari** (`https://<ton-nom>.github.io/manuels-st/`).
2. Touche **Partager** (carré avec flèche) › **Sur l'écran d'accueil** › **Ajouter**.
3. Ouvre toujours l'app **depuis l'icône** : c'est cet espace qui garde tes données.

⚠ Ne change jamais le nom du dépôt GitHub ni ton nom d'utilisateur : tes données sont rattachées à cette adresse.

## 2. Ajouter des manuels (depuis le téléphone, sans ordinateur)

**📚 Manuels › ＋ Ajouter des manuels** :

1. **Trouver le PDF** : tape la marque et le modèle de l'équipement › **🔎 Chercher le PDF sur le web** (Safari s'ouvre).
2. **L'enregistrer** : ouvre le PDF trouvé › **Partager** › **Enregistrer dans Fichiers** (iCloud Drive, OneDrive…).
3. **L'importer** : reviens dans l'app › colle le **lien d'origine** du PDF (facultatif, utile pour ton registre) ›
   **📂 Choisir dans Fichiers** (plusieurs à la fois possible).

L'app :
- **refuse les doublons** (même nom, ou même fichier sous un autre nom) ;
- **écarte les documents qui ne sont ni en français ni en anglais** ;
- un PDF **scanné** n'a pas de texte cherchable : passe-le d'abord dans un OCR si tu veux pouvoir y chercher.

Donne des noms clairs (`Fabricant_Modele_Type.pdf`) : ils s'affichent dans la liste et les résultats.

**Manuels préparés sur l'ordinateur** : chaque lot de nouveaux manuels est rangé dans un dossier daté
(`manuels-pdf/AAAA-MM-JJ`) avec ses PDF, l'**index de recherche** à jour (`index-sens.json`) et le **registre des sources**
(Excel + PDF). Copie ce dossier sur le téléphone (iCloud Drive, OneDrive…) et importe les PDF comme ci-dessus.
La **recherche par mot clé** dans les manuels est prête dès l'import des PDF (rien d'autre à faire). L'index ne sert
qu'à l'**agent IA** (recherche par le sens) : l'app le calcule elle-même, mais importer `index-sens.json` (**Réglages ›
Agent IA › Recherche par le sens › Importer l'index de recherche**) est bien plus rapide.

## 3. (Optionnel) Activer l'agent IA

**Réglages › Agent IA › Activer l'agent IA**, puis colle ta clé :
- **Gratuite** : Google Gemini sur [aistudio.google.com/apikey](https://aistudio.google.com/apikey) (palier gratuit :
  Google peut utiliser les échanges pour améliorer ses modèles).
- **Payante** (meilleurs résultats) : OpenAI, Anthropic (Claude), Mistral, OpenRouter, Groq. Le service est reconnu tout seul ;
  choisis ensuite le **modèle**.
- **Recherche par le sens** (≈ 140 Mo, Wi-Fi) : aide l'agent à trouver les bons passages. Une fois activée, l'app
  **indexe toute seule** tes manuels (ceux déjà là, puis chaque nouveau PDF ajouté) ; garde l'app ouverte pendant ce temps.
  **Importer l'index de recherche** (préparé sur l'ordinateur) est un raccourci plus rapide ; les manuels qui n'y sont pas
  sont ensuite indexés automatiquement. S'il en reste, le bouton « Indexer les … manuel(s) » apparaît.

L'onglet **Agent IA** et tes conversations apparaissent alors dans le menu ☰. ⚠ La clé est personnelle : ne la partage pas.

---

## Utilisation

### Se déplacer
- **Menu ☰** (en haut à gauche, ou glisse le doigt depuis le bord gauche) : Quart, Manuels, Carnet, My Place, Agent IA (si activé), Réglages.
- Une fenêtre (lecteur, tâche, entrée du carnet…) se ferme en glissant vers la droite, sauf si tu y as modifié quelque chose.
- **Appui long** sur un élément (tâche, photo, manuel, quart passé, message…) : ses actions.
- **＋** ajoute partout (tâche, note, WO, référence, photo, collègue…) ; **✕** retire un élément d'une liste.
- **Annuler** (dans chaque fenêtre ou formulaire qui enregistre quelque chose) : abandonne sans rien enregistrer.

### 📋 Quart (écran d'accueil)
Un quart se déroule en trois temps : **▶ Commencer → la page du quart → 🏁 Terminer**.
- **▶ Commencer un quart** : le quart démarre tout de suite.
- **La page du quart** : chaque partie est **repliée** ; touche son titre pour l'ouvrir. Fermée, elle montre un résumé
  (nombre de tâches, de notes, les noms, « 10 / 12 applicable(s) », « 8/10 »…). Dans chaque partie, **＋** ajoute un élément ;
  les éléments existants s'affichent au-dessus, avec leurs options (toucher = ouvrir / modifier, appui long = autres actions).
  - **📋 Tâches** : chaque tâche a ses détails : titre, description, **date et heure** (remplies toutes seules),
    **type** (préventive, corrective, inspection, projet, dépannage, autre) — pour **préventive** et **inspection**, la
    **fréquence** est demandée (quotidienne → annuelle) —, statut, **provenance** (une fois choisie, le **nom** est obligatoire),
    notes (description et notes s'agrandissent quand tu écris). Toute la tâche tient sur un écran : catégorie et
    statut, provenance et date sont côte à côte. **🧾 Work Order**, **Collègues impliqués**, **Références** et **Photos** sont repliés :
    touche le titre, puis **＋** (ou les éléments déjà là : ✎ modifier, ✕ retirer).
    **WO** : n°, **priorité** (format réponse/rectification, ex. **P0 · Immédiate/30 min**, **P1 · 2 h/8 h**),
    **échéance** (calculée depuis la priorité si tu n'en saisis pas ; une échéance saisie à la main n'est jamais
    remplacée), prolongation (date, nouveau n°, échéance révisée), commentaires, « Retirer le WO ».
    Seules les tâches avec un WO ont une échéance et une alarme de retard.
  - **📝 Notes spéciales du quart** (type au choix : note, complication, sécurité, à l'attention du prochain quart…).
    Touche une note pour la modifier ; appui long pour la supprimer. Le texte s'agrandit quand tu écris.
  - **👥 Personnes impliquées** : les personnes retenues avec **✕** ; **＋** propose tes collègues (gérés dans Réglages › Collègues).
    Même principe pour les **collègues d'une tâche**.
  - **☑ Checklist du quart** (petites puces) : seuls les éléments **applicables à ce quart** restent affichés ; **✕** enlève un élément,
    **＋** montre les éléments enlevés pour les remettre (ton choix est gardé pour le quart suivant). Ils se cochent à la
    fin du quart. Les éléments eux-mêmes se gèrent dans **Réglages › ☑ Checklist du quart**.
  - **⭐ Noter le quart** : 1 à 10, ce qui était bien / pas bien.
- **WO en retard** : alarme sonore, notification (si activée dans Réglages) et **bandeau rouge**. **Acquitter** coupe le
  son, mais le WO reste en retard jusqu'à sa **fermeture**. Une prolongation ou un nouveau n° relance la surveillance.
  ⚠ iOS ne laisse pas une app web sonner **quand elle est fermée** : appui long sur la tâche › **📅 Rappel dans le Calendrier**.
- **Appui long sur une tâche** : ✎ Modifier · ✅ Fermer le WO / Terminer · ▶ Commencer · ↺ Rouvrir · 📅 Calendrier ·
  📤 Partager · 🗑 Supprimer. **Appui long sur une photo d'une tâche** : description, remplacer, supprimer.
- **🏁 Terminer le quart** (en bas de la page) :
  1. s'il reste des **tâches en attente**, elles sont listées en rouge (et l'app te le redemande avant de terminer) ;
  2. tu **coches la checklist** ;
  3. **rapport optionnel** : coche « Rédiger un rapport », il est généré tout seul (tâches, notes spéciales, photos,
     personnes, checklist, note du quart) ; tu le relis, le modifies, l'**approuves** et l'**envoies** (photos des tâches
     jointes si tu veux).
  Le quart est alors rangé dans **Carnet › 🗂 Quarts passés**, avec son rapport et ses photos. Les tâches en attente
  restent visibles au quart suivant.

### 📚 Manuels
- **Onglets** : Tous · 📚 Manuels · ⭐ Favoris · 🔖 Signets · 🖍 Notes surlignées · 🕘 Historique.
  **⊞ / ☰** : grille ou liste (mémorisé). **＋** : ajouter des manuels. **✕** vide le champ de recherche.
- **Un seul champ** : tape un **mot clé** ou un **nom de manuel**. Les noms se filtrent tout de suite ; après une petite
  pause (3 lettres et plus), le mot est cherché **dans le contenu de tous tes manuels** (accents et majuscules ignorés).
  Touche un résultat : la page s'ouvre, mots **surlignés**.
  Les résultats sont **classés par pertinence** (expression exacte d'abord, puis mots entiers), le manuel le plus pertinent
  en premier. Un mot très court (« e », « 5 », « A ») est rattaché au mot d'avant : « micrologic e » trouve
  « MicroLogic E » et « MicroLogic 5.2 E », pas toutes les pages qui contiennent la lettre e. Même chose dans le lecteur (🔍).
- **🕘 Historique** : tes recherches ; touche pour relancer, appui long pour oublier.
- **Appui long sur un manuel** : 📖 Ouvrir · ⭐ Favori (en haut de la liste) · 🔗 Lien d'origine · 📤 Partager ·
  ☑ Sélectionner · 🗑 Supprimer.
- **☑ Sélectionner** : coche d'autres manuels ; dès 2 cochés : ⭐ Favoris, 📤 Partager, 🗑 Supprimer pour tous.
  **Tout sélectionner** puis **Supprimer** vide la liste.
- **🔖 Signets** et **🖍 Notes surlignées** : toutes les pages marquées ou annotées dans le lecteur.

### 📖 Lecteur
- **◀ ▶** ou **glisse le doigt** (sans zoom) pour tourner ; **－ ＋** pour zoomer.
- Touche **« p. 12 / 56 »** pour taper un numéro de page.
- **🔍** : chercher dans ce manuel (liste des pages, **▲ ▼**, mots surlignés).
- **☆ / ⭐** : signet sur la page. **🖍** : note sur la page (passage à retenir + ta note). **☰** : signets et sommaire du PDF.
- Un manuel rouvert depuis la liste **reprend à la dernière page lue**.

### 📓 Carnet : ce que tu gardes (reste sur le téléphone)
**Quart = ta journée en cours. Carnet = ce que tu gardes pour plus tard.**
- **🗂 Quarts passés** (onglet ouvert par défaut) : chaque fois que tu termines un quart, il est rangé
  ici avec son rapport (ou, sans rapport, le résumé de ses tâches, notes spéciales, checklist et note). Touche-le pour
  le relire (avec les photos de ses tâches) ; **📤 Partager** pour le renvoyer. Appui long : 📖 Ouvrir · ⭐ Favori · 📤 Partager.
- **🔧 Notes** (seulement si l'**agent IA** est activé) : les réponses de l'agent IA que tu sauvegardes (💾 sur une
  réponse). Sans IA, le Carnet montre seulement les quarts passés. On n'ajoute pas de note à la main.
  Appui long : ✎ Modifier · ⭐ Favori · 📤 Partager · 🗑 Supprimer.
- **🔎 Chercher** (c'est ici que se fait la recherche, pas dans le Quart) : un mot clé ou un **n° de WO** retrouve le
  quart passé où il apparaît (rapport, tâches, descriptions, notes, collègues) — et tes notes si l'agent IA est activé.
- **⭐ Favoris** et **🕘 Historique** des recherches ; **⊞ / ☰** grille ou liste.
- Tes anciennes entrées « Tâches » et « Rapport » (avant l'écran Quart) sont gardées dans **Quarts passés** (archive).
- Tes anciennes résolutions de la Mémoire y sont devenues des **notes** (visibles quand l'agent IA est activé).

### 🔒 My Place (espace privé, chiffré)
- **D'abord, dans Réglages › 🔒 My Place** : crée ton **mot de passe maître** (12 caractères ou plus ; une phrase facile
  à retenir est idéale), puis **choisis toi-même deux questions de sécurité** dans la liste (14 questions ; aucune n'est
  choisie d'avance) et réponds-y. **👁** à côté d'un mot de passe ou d'une réponse : voir ou masquer ce que tu tapes
  (les réponses sont visibles par défaut, les mots de passe masqués). **Annuler** : rien n'est créé.
  Les réponses sont reconnues sans tenir compte des accents, des majuscules, des espaces ni de la ponctuation
  (« L’Assomption. » = « l assomption ») ; iOS ne les corrige pas pendant que tu tapes.
- **Ouvrir** : menu ☰ › **My Place** › mot de passe maître (**Annuler** : retour au quart). Il se **verrouille tout seul** quand tu le quittes, quand l'app
  passe en arrière-plan, et après le délai choisi sans toucher l'écran (Réglages › My Place › Verrouillage automatique).
- **📋 Procédures** : **＋** › nom, description, puis les **étapes** : pour chaque étape, ce qu'il faut faire, une **note**
  (précautions, valeurs, outils) et des **photos** (**＋**). ⬆ ⬇ pour réordonner, ✕ pour retirer une étape ; appui long
  sur une photo pour la supprimer.
- **🔑 Mots de passe** : système, identifiant, mot de passe (👁 afficher, ⧉ copier), adresse, notes. Appui long sur un
  élément : copier l'identifiant ou le mot de passe, supprimer.
- **🔎** chercher dans My Place (jamais dans les mots de passe eux-mêmes).
- **Sécurité** : tout est **chiffré sur le téléphone (AES-256)** ; la clé est protégée par ton mot de passe et par tes
  réponses, qui ne sont jamais enregistrés. Rien n'est envoyé (ni à l'IA, ni ailleurs). Après 5 erreurs, l'attente
  augmente. **Mot de passe oublié** : Réglages › My Place › 🆘 (tes réponses permettent d'en choisir un nouveau, le contenu
  est gardé). **Mot de passe ET réponses oubliés** : le contenu est perdu — personne ne peut l'ouvrir, même pas le
  créateur de l'app ; « Tout effacer » permet alors de recommencer.
- ⚠ Si quelqu'un a ton téléphone **déverrouillé avec My Place ouvert**, il voit ce qui est affiché : verrouille (🔒) avant
  de prêter ton téléphone.

### 💬 Agent IA (si activé)
- Écris ou dicte ta question ; l'agent répond à partir de tes manuels, avec les **Sources** (touche-les pour ouvrir la page).
- Pendant une réponse, le bouton devient **■ Stop**. **Appui long** sur une réponse : 🔤 Sélectionner le texte,
  💾 **Sauvegarder dans le carnet**, 📤 Partager, ↻ Réessayer ; sur ta question : ✎ Modifier.
- « Traduis en anglais », « explique plus simplement », « mets ça en commentaire de WO : … » fonctionnent aussi.

### ⚙️ Réglages
- **Langue** : français ou English (toute l'interface).
- **🔒 My Place** : créer ou changer le mot de passe maître, questions de sécurité, verrouillage automatique (1 à 30 min),
  🆘 mot de passe oublié (avec tes réponses), tout effacer.
- **🤖 Agent IA** : activer l'agent, ta clé (Enregistrer / Annuler), le modèle, la recherche par le sens et son index.
- **⏱ Priorités des WO** : délais réponse/rectification (toucher = modifier, ＋ = ajouter, appui long = supprimer).
- **☑ Checklist du quart** : les éléments proposés dans chaque quart, présentés comme les collègues (appui long =
  modifier, déplacer ou supprimer ; ＋ = ajouter).
- **👥 Collègues** : la liste proposée dans les tâches et dans « Personnes impliquées » (appui long = renommer ou
  supprimer, ＋ = ajouter).
- **🔔 Notifications des WO en retard** : touche pour les activer.
- **Confidentialité** : ce qui reste sur le téléphone.
- **Apparence** : thème (Nuit, Clair, Plein soleil, Vision de nuit…), couleur d'accent, police, taille du texte, fond.
- **💡 Feedback de l'app** : note les améliorations que tu remarques en utilisant l'app (**＋**). Toucher = modifier ;
  appui long = marquer réglée ou supprimer ; **📤 Partager la liste** pour l'envoyer à qui tu veux. Tout reste sur le téléphone.
- **Données** : **💾 Sauvegarder tout**, **📥 Restaurer une sauvegarde**, **🔔 Rappel de sauvegarde** (chaque heure, après chaque
  quart, chaque jour ou chaque semaine), **🛡 Stockage protégé** (Oui = iOS ne vide pas les données faute d'espace),
  **exporter la liste des sources** (CSV pour Excel).

---

## À savoir

- **Sauvegarde** : si tu supprimes l'icône de l'app, **iOS efface tout ce qu'elle contient** (une app web ne peut pas
  l'empêcher). L'app prépare donc une **sauvegarde complète** : quarts, tâches et photos, carnet, **My Place (toujours
  chiffré : il faut ton mot de passe maître pour le rouvrir)** et tes réglages (collègues, checklist, priorités, feedback).
  Après chaque quart terminé (ou selon le rappel choisi, jusqu'à chaque heure), un bandeau **💾 Sauvegarder** apparaît sur la page du quart :
  **un toucher** › **Enregistrer dans Fichiers** (iCloud Drive ou OneDrive ; iOS retient le dossier). iOS ne permet pas
  d'écrire ce fichier sans ce toucher. Sur un nouveau téléphone ou après une réinstallation : **Réglages › Données ›
  📥 Restaurer une sauvegarde**. Les clés de l'agent IA ne sont jamais dans la sauvegarde ; les **manuels** non plus
  (garde tes PDF et réimporte-les).
- **Mises à jour** : l'app se met à jour à la prochaine ouverture avec du réseau (ouvre-la deux fois), sans toucher à tes données.
- **Ne mets jamais dans le dépôt GitHub** (il est public) un manuel, une sauvegarde de l'app ou une clé : seuls les
  fichiers de l'app y vont.
- Vérifie toujours la page du manuel avant d'appliquer une valeur technique.
