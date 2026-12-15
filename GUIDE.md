# App iPhone « S&C ElectricByFranck » : installation et utilisation

## À quoi sert l'app, et ce qui sort du téléphone

L'app ne fait qu'une chose : **t'aider sur tes équipements à partir de tes manuels** (RAG), et retenir ce qui a réglé tes problèmes. Le journal, l'agenda et les notes personnelles ont été retirés : rien de personnel n'a besoin de passer par Internet.

- **Sur le téléphone** : tes manuels PDF, l'index de recherche, tes conversations et ta Mémoire (problèmes, résolutions, rapports).
- **Ce qui part chez Google (Gemini)** quand tu poses une question : ta question, les quelques passages de manuels trouvés, le fil de la conversation, et une résolution de ta Mémoire si elle correspond. **Jamais** le n° de work order, les PDF complets ni le reste de la Mémoire.
- ⚠ Sur le palier gratuit, Google peut utiliser ces échanges pour améliorer ses modèles : **n'écris ni nom, ni mot de passe, ni info confidentielle** dans tes questions et tes résolutions.
- **Verrou intégré** : l'app interdit au navigateur toute autre connexion sortante (seulement l'app elle-même, le modèle de recherche par le sens, et le service d'IA de ta clé).
- **Sans réseau** : l'app s'ouvre et cherche dans tes manuels ; l'agent répond dès que tu captes.

---

## 1. Mettre l'app en ligne une fois pour l'installer (gratuit)

iOS n'installe une web app qu'à partir d'une adresse `https://`. On utilise **GitHub Pages**, qui héberge gratuitement des fichiers. Il n'y aura que le **code** de l'app (aucun manuel, aucune donnée), et le même code public sert à tout le monde.

1. Crée un compte sur https://github.com (gratuit).
2. **Active la double authentification** (Settings > Password and authentication > Two-factor authentication). Le code présent sur GitHub est celui qui tourne sur ton téléphone, verrou de confidentialité compris : protège ce compte comme une boîte mail.
3. Clique **+ > New repository**. Nom : `manuels-st`. Visibilité : **Public** (obligatoire pour Pages gratuit). Clique **Create repository**.
4. Clique **uploading an existing file**, puis glisse **tout le contenu du dossier de l'app** : `index.html`, `style.css`, `sw.js`, `manifest.webmanifest`, les icônes, les dossiers `js/` et `vendor/`, et `README.md`, `LICENSE.md`, `THIRD-PARTY-NOTICES.md`. Clique **Commit changes**.
5. Va dans **Settings > Pages**. Sous « Branch », choisis `main` et `/ (root)`, puis **Save**.
6. Une ou deux minutes plus tard, l'adresse apparaît : `https://<ton-nom>.github.io/manuels-st/`

## 2. Installer sur l'iPhone

1. Mets l'iPhone à jour (version d'iOS récente).
2. Ouvre l'adresse dans **Safari**.
3. Touche **Partager** (carré avec flèche), puis **Sur l'écran d'accueil**, puis **Ajouter**.
4. Ouvre toujours l'app **depuis l'icône** « S&C ElectricByFranck ». C'est cet espace qui garde tes données.

## 3. Activer l'agent IA (gratuit, en ligne)

L'agent tourne en ligne, gratuitement, chez Google (Gemini) : rapide, bien meilleur qu'un modèle dans le téléphone, et **aucun plantage**.
1. Va sur [aistudio.google.com/apikey](https://aistudio.google.com/apikey) avec ton compte Google, accepte les conditions, puis **Create API key**. Copie la clé (elle commence par `AIza` ou `AQ.`). Colle-la **seulement dans l'app**, nulle part ailleurs.
2. Dans l'app : **Réglages › Agent IA**, colle la clé, **Enregistrer la clé**. Tu dois voir « ✓ Agent en ligne prêt · Google Gemini ».
3. Ce qui part chez Google : ta question, les quelques passages de manuels trouvés, le fil de la conversation et, si elle correspond, une de tes résolutions (sans le n° de work order). Les PDF et le reste de ta Mémoire restent sur le téléphone. ⚠ Sur le palier gratuit, **Google peut utiliser ces échanges pour améliorer ses modèles** : n'écris ni nom, ni mot de passe, ni info confidentielle.
4. **Sans réseau**, l'app cherche dans tes manuels (hors ligne) ; l'agent répond dès que tu captes.
5. Gratuit avec des limites par minute et par jour (de l'ordre de quelques centaines de questions par jour ; le compte exact est dans AI Studio). Si le grand modèle atteint sa limite, l'app passe d'elle-même au modèle rapide pendant une heure.
6. ⚠ La clé est personnelle : ne la partage pas. Pour la retirer : **Retirer la clé**.
7. Autres services acceptés si besoin (la clé est reconnue toute seule) : Mistral, OpenRouter, Groq.

L'ancien agent qui tournait dans l'iPhone a été retiré (il faisait planter l'app) : son modèle (≈ 1 Go) est effacé automatiquement à la première ouverture de cette version.

Pour les valeurs techniques, l'agent ne répond qu'à partir de tes manuels : vérifie toujours la page citée avant d'appliquer une valeur.

## 4. Importer tes manuels

Onglet **Manuels**, puis **＋ Importer des PDF**. Tu peux en choisir plusieurs à la fois depuis **Fichiers**, iCloud Drive ou OneDrive.
- Une pièce jointe reçue par mail : enregistre-la d'abord dans Fichiers, puis importe-la.
- Un PDF du même nom remplace l'ancienne version.
- ⚠ « pages sans texte » veut dire que le PDF est un scan. Il faut d'abord le passer dans un OCR.
- Donne des noms clairs, par exemple `Siemens_S700K_Maintenance_v3.pdf` : ce nom apparaît dans les références.

## 4 bis. Recherche par le sens (recommandé)

Sans elle, l'agent cherche dans tes manuels **par les mots** : si tu dis « ça clignote rouge » et que le manuel dit « red LED flashing », il peut passer à côté. Avec elle, il comprend **le sens** de ta question, en français comme en anglais.

**Sur le PC (une fois, puis à chaque ajout de manuels) :**
1. Mets tous tes PDF dans `Downloads/manuels-pdf`.
2. Dans Git Bash :
   ```
   cd ~/Downloads/manuels-st-outils
   node preparer-index.mjs
   ```
   Ça crée `manuels-pdf/index-sens.json`. La première fois, ça prend du temps (gros manuels) ; ensuite, seuls les manuels nouveaux ou modifiés sont recalculés.
3. Copie `index-sens.json` avec tes PDF (iCloud Drive / OneDrive).

**Sur l'iPhone :**
1. **Réglages › Recherche par le sens › Activer** (Wi-Fi, ≈ 140 Mo, une seule fois).
2. **Manuels › Importer l'index de recherche** → choisis `index-sens.json`.

Un PDF importé plus tard sans passer par le PC est indexé sur le téléphone (plus lent). Si l'iPhone manque de mémoire, l'app coupe toute seule la recherche par le sens et revient à la recherche par mots : rien ne plante.

## 5. (Facultatif) Couper le site après l'installation

Une fois l'app installée, elle n'a plus besoin du site : elle s'ouvre à partir de sa copie hors ligne. Tu peux donc dépublier le site et rendre le dépôt privé. Tant que le site est coupé, personne ne peut voir le code ni envoyer une mise à jour vers ton téléphone, même en cas de piratage de ton compte GitHub.

⚠ **Deux règles absolues :**
- **Ne change jamais le nom du dépôt ni ton nom d'utilisateur GitHub.** Tes données (manuels, Mémoire) sont rattachées à l'adresse `https://<ton-nom>.github.io/manuels-st/`. À une autre adresse, tu obtiendrais une app vide, et tes données resteraient coincées dans l'ancienne.
- **Ne coupe le site qu'après avoir réussi le test en mode avion** (étape 4 ci-dessous).

**Procédure, dans cet ordre :**
1. Vérifie que GitHub contient la dernière version de l'app (avec `sw.js` en `VERSION = "v24"` ou plus).
2. Sur l'iPhone, avec du réseau : ouvre l'app **depuis l'icône**, ferme-la complètement (glisse-la vers le haut dans le sélecteur d'apps), puis rouvre-la. Ça garantit que la dernière version est bien installée.
3. Exporte ta **Mémoire** (onglet Mémoire › Exporter).
4. **Test en mode avion** : active le mode avion, ouvre l'app, pose une question, ouvre une page de manuel et l'onglet Mémoire. Si tout marche, la copie hors ligne est complète. Sinon, ne coupe pas : refais l'étape 2.
5. Sur GitHub, **Settings > Pages > Unpublish site**.
6. Puis **Settings > General**, tout en bas : **Change visibility > Private**.

**Pour une mise à jour ou une réinstallation (nouveau téléphone, app supprimée) :**
1. Repasse le dépôt en **Public** (Settings > General > Change visibility). Sur un compte gratuit, un dépôt privé ne peut pas avoir de site.
2. Republie le site (Settings > Pages : branche `main`, `/ (root)`, **Save**), puis attends que l'adresse réponde. Ce doit être **la même adresse** qu'avant.
3. Envoie les nouveaux fichiers s'il y en a, puis refais les étapes 2 à 6 ci-dessus.

Si iOS manque de stockage, il peut effacer la copie hors ligne de l'app : elle ne s'ouvre alors plus tant que le site n'est pas republié. D'où l'importance d'exporter régulièrement ta Mémoire.

---

## Utilisation

### Se déplacer
- **Menu ☰** (en haut à gauche, ou glisse le doigt depuis le bord gauche) : Nouvelle conversation, Agent, Mémoire, Manuels, Réglages et tes conversations récentes. Le crayon ✎ en haut à droite ouvre une nouvelle conversation.
- Une fenêtre ouverte (fiche, liste des conversations…) se ferme en glissant vers la droite, **sauf si tu y as modifié quelque chose** : utilise alors Enregistrer ou Annuler.
- Touche l'onglet où tu es déjà pour remonter en haut de la page.

### 💬 Agent
Tape ou dicte (🎤 du clavier). L'agent **rédige sa réponse avec ses propres mots** (étapes numérotées pour une procédure), à partir de tes manuels et de tes résolutions. Les petits numéros (¹ ²) renvoient aux sources : touche **Sources** pour ouvrir **la page exacte** du manuel, ou **⭐ Ta résolution**.
- **Il pose des questions pour préciser** : si plusieurs équipements correspondent, il demande lequel. Pour une panne, il donne les vérifications les plus probables puis demande ce que tu observes.
- **« Ça a réglé le problème ? »** sous chaque réponse technique :
  - **✅ Oui** → il te demande le **n° de work order** (ou « aucun »), l'**équipement** s'il ne le sait pas, la **cause** et **ce qui a réglé le problème**, puis l'enregistre dans ta Mémoire (« 📌 Enregistré sous WO 458213 »). La fois suivante, il s'en sert en premier.
  - **❌ Pas encore** → dis-lui ce que tu observes et on continue.
  - Pour abandonner les questions, pose simplement une nouvelle question (finie par « ? »).
- **Conversations** : dans le menu ☰ (reprendre une conversation) et le crayon en haut à droite (nouvelle). L'agent se souvient de toute la conversation ouverte et comprend si ton message est une suite, un nouveau sujet ou une demande sur sa dernière réponse (« traduis en anglais », « explique plus simplement »).
- **Comme l'app Claude** : pendant une réponse, le bouton d'envoi devient **■ Stop** (tu peux écrire, mais tu envoies après la fin ou après Stop). **Appui long sur un message** (clic droit sur ordinateur) : sur une réponse, **🔤 Sélectionner le texte** (puis Copier avec la sélection d'iOS), **📤 Partager** et, pour la dernière, **↻ Réessayer** ; sur ta question, **Sélectionner le texte** et, pour la dernière, **✎ Modifier**. La flèche **↓** ramène en bas du fil.
- **Réponses complètes** : pour « tous les voyants… » ou une procédure, l'agent lit les pages entières trouvées et donne la liste complète (en tableau) ; si la réponse est longue, la suite se charge automatiquement.
- **Rédaction** : « reformule mon texte : … » ou « mets ça en commentaire de WO : … » → ton texte réécrit proprement (style rapport de maintenance pour un WO), sans rien inventer. ⚠ Ce texte part chez Google : n'y mets rien de confidentiel.

### 🕘 Mémoire
- **Historique** de tes problèmes, avec **date et heure** d'ouverture et de résolution, et la **conversation** complète. Référence : le n° de **work order**, sinon un identifiant automatique (`ID-20261214-205634`).
- **En cours** : les problèmes pas encore réglés (14 derniers jours). **Mes résolutions** : ceux qui sont réglés.
- Touche une fiche pour la relire, la **corriger** (WO, équipement, cause, solution), **rouvrir la conversation** ou la supprimer. Remplir « Ce qui a réglé le problème » la passe en résolue.
- **Ne garder que l'important** : **Sélectionner**, coche les fiches inutiles, puis **Supprimer (n)**. **Effacer les « en cours »** enlève d'un coup tous les problèmes jamais résolus (même les anciens, masqués après 14 jours) ; tes résolutions ✅ sont gardées. ⚠ C'est définitif : exporte d'abord si tu as un doute.
- **📄 Rapport du jour** : les problèmes d'un jour (au choix), avec heures, cause et solution. **Partager** (mail, Teams…) ou **Copier**.
- **Exporter / Importer** : sauvegarde de toute la Mémoire (dates, heures, conversations) dans un fichier, pour un nouveau téléphone. Range-le dans Fichiers.

### 📚 Manuels
Importer des PDF (une barre de progression, puis un résumé), l'index de recherche du PC, rechercher un manuel, ouvrir une page. **Sélectionner** pour cocher et supprimer plusieurs manuels, ou **Tout supprimer** (tes résolutions de la Mémoire sont gardées).
- **🔎 Chercher un mot dans tous les manuels** (hors ligne) : résultats par manuel et par page ; touche un résultat pour ouvrir la page, mots surlignés.
- **⭐ Tes signets** : la liste de toutes tes pages marquées, en un appui.
- **Recherches récentes** : touche le champ de recherche (vide) pour retrouver tes 15 dernières recherches ; « Effacer l'historique » pour les retirer.

### 📖 Lecteur de manuel
- **◀ ▶** ou **glisse le doigt** sur la page (sans zoom) pour tourner ; **－ ＋** pour zoomer.
- **Touche « p. 12 / 56 »** pour taper directement un numéro de page.
- **🔍** : chercher des mots clés dans ce manuel (tous les mots sur la page, majuscules et accents ignorés) ; liste des pages avec extrait, **▲ ▼** pour passer d'un résultat à l'autre, mots **surlignés en jaune**.
- **☆ / ⭐** : marquer la page en signet. **☰** : tes signets de ce manuel et le sommaire du PDF (s'il en a un).
- Un manuel ouvert depuis la liste **reprend à la dernière page lue**.
- Un PDF scanné (sans texte) ne peut pas être cherché par mots.

### ⚙️ Réglages
- **Agent IA** : ta clé Gemini. **Recherche par le sens** : activer / désactiver.
- **🎨 Apparence** : thème (Nuit, Clair, Plein soleil, Vision de nuit…), couleur d'accent, police, taille du texte, fond (photo comprise). Tout reste sur le téléphone.
- **Conversations** : tout effacer.

## À savoir

- **Exporte ta Mémoire de temps en temps** (onglet Mémoire › Exporter) : c'est ton savoir de terrain. Si tu supprimes l'icône de l'app, iOS efface tout ce qu'elle contient.
- **Garde une copie de tes PDF** et de `index-sens.json` (iCloud Drive / OneDrive).
- **Mises à jour de l'app** : envoie les fichiers sur GitHub (Git Bash : `git add -A`, `git commit -m "…"`, `git push`). L'app se met à jour à la prochaine ouverture avec du réseau (ouvre-la deux fois), sans toucher à tes données. Si tu as coupé le site (section 5), republie-le d'abord.
- **Ne mets jamais dans le dépôt GitHub** un manuel PDF, une sauvegarde de la Mémoire, un rapport ou ta clé : seuls les fichiers de l'app doivent y être.
