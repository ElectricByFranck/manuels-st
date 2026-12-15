# App iPhone « S&C ElectricByFranck » : installation et utilisation

## Confidentialité : 100 % local

Tout est stocké et traité **sur ton iPhone** : les manuels (y compris les documents de l'entreprise), le journal, l'agenda et les rapports, ainsi que l'agent IA.

- **Aucun serveur, aucun compte, aucune IA en ligne.** L'app n'envoie aucun document, aucune note et aucune question sur Internet.
- **Verrou intégré** : l'app interdit au navigateur toute connexion sortante, sauf deux cas : le chargement de l'app elle-même, et le **téléchargement unique du modèle d'IA** (fichiers publics Hugging Face et GitHub). Ce téléchargement ne fait que recevoir le modèle, il n'envoie rien.
- **Seule sortie possible** : quand **tu** touches « Partager » sur un rapport (mail, Teams…). C'est toi qui choisis le destinataire.

Une fois l'app installée et le modèle téléchargé, tout marche **en mode avion**. Avec un réseau faible (tunnel, local technique), l'app s'ouvre quand même rapidement à partir de la copie enregistrée sur le téléphone.

---

## 1. Mettre l'app en ligne une fois pour l'installer (gratuit)

iOS n'installe une web app qu'à partir d'une adresse `https://`. On utilise **GitHub Pages**, qui héberge gratuitement des fichiers. Il n'y aura que le **code** de l'app (aucun manuel, aucune donnée), et le même code public sert à tout le monde.

1. Crée un compte sur https://github.com (gratuit).
2. **Active la double authentification** (Settings > Password and authentication > Two-factor authentication). Le code présent sur GitHub est celui qui tourne sur ton téléphone, verrou de confidentialité compris : protège ce compte comme une boîte mail.
3. Clique **+ > New repository**. Nom : `manuels-st`. Visibilité : **Public** (obligatoire pour Pages gratuit). Clique **Create repository**.
4. Clique **uploading an existing file**, puis glisse **tout le contenu du dossier `app-iphone/www/`** : `index.html`, `style.css`, `sw.js`, `manifest.webmanifest`, les icônes, et les dossiers `js/` et `vendor/`. Clique **Commit changes**.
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
2. Dans l'app : **Plus › Réglages › Agent IA**, colle la clé, **Enregistrer la clé**. Tu dois voir « ✓ Agent en ligne prêt · Google Gemini ».
3. Ce qui part chez Google : ta question, les quelques passages de manuels trouvés, le fil de la conversation et tes interventions passées liées à la question. Les PDF, le reste du journal et les notes restent sur le téléphone. ⚠ Sur le palier gratuit, **Google peut utiliser ces échanges pour améliorer ses modèles** : n'écris pas de mot de passe ni d'info confidentielle dans tes questions.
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
1. Mets tous tes PDF dans `Downloadsmanuels-pdf`.
2. Dans Git Bash :
   ```
   cd ~/Downloads/manuels-st-outils
   node preparer-index.mjs
   ```
   Ça crée `manuels-pdfindex-sens.json`. La première fois, ça prend du temps (gros manuels) ; ensuite, seuls les manuels nouveaux ou modifiés sont recalculés.
3. Copie `index-sens.json` avec tes PDF (iCloud Drive / OneDrive).

**Sur l'iPhone :**
1. **Plus › Réglages › Recherche par le sens › Activer** (Wi-Fi, ≈ 140 Mo, une seule fois).
2. **Manuels › Importer l'index de recherche** → choisis `index-sens.json`.

Un PDF importé plus tard sans passer par le PC est indexé sur le téléphone (plus lent). Si l'iPhone manque de mémoire, l'app coupe toute seule la recherche par le sens et revient à la recherche par mots : rien ne plante.

## 5. (Facultatif) Couper le site après l'installation

Une fois l'app installée, elle n'a plus besoin du site : elle s'ouvre à partir de sa copie hors ligne. Tu peux donc dépublier le site et rendre le dépôt privé. Tant que le site est coupé, personne ne peut voir le code ni envoyer une mise à jour vers ton téléphone, même en cas de piratage de ton compte GitHub.

⚠ **Deux règles absolues :**
- **Ne change jamais le nom du dépôt ni ton nom d'utilisateur GitHub.** Tes données (journal, agenda, manuels) sont rattachées à l'adresse `https://<ton-nom>.github.io/manuels-st/`. À une autre adresse, tu obtiendrais une app vide, et tes données resteraient coincées dans l'ancienne.
- **Ne coupe le site qu'après avoir réussi le test en mode avion** (étape 4 ci-dessous).

**Procédure, dans cet ordre :**
1. Vérifie que GitHub contient la dernière version de l'app (avec `sw.js` en `VERSION = "v10"` ou plus).
2. Sur l'iPhone, avec du réseau : ouvre l'app **depuis l'icône**, ferme-la complètement (glisse-la vers le haut dans le sélecteur d'apps), puis rouvre-la. Ça garantit que la dernière version est bien installée.
3. Fais une **sauvegarde journal + agenda** (Plus › Réglages).
4. **Test en mode avion** : active le mode avion, ouvre l'app, pose une question, ouvre une référence (page de manuel) et l'onglet Agenda. Si tout marche, la copie hors ligne est complète. Sinon, ne coupe pas : refais l'étape 2.
5. Sur GitHub, **Settings > Pages > Unpublish site**.
6. Puis **Settings > General**, tout en bas : **Change visibility > Private**.

**Pour une mise à jour ou une réinstallation (nouveau téléphone, app supprimée) :**
1. Repasse le dépôt en **Public** (Settings > General > Change visibility). Sur un compte gratuit, un dépôt privé ne peut pas avoir de site.
2. Republie le site (Settings > Pages : branche `main`, `/ (root)`, **Save**), puis attends que l'adresse réponde. Ce doit être **la même adresse** qu'avant.
3. Envoie les nouveaux fichiers s'il y en a, puis refais les étapes 2 à 6 ci-dessus.

Si iOS manque de stockage, il peut effacer la copie hors ligne de l'app : elle ne s'ouvre alors plus tant que le site n'est pas republié. D'où l'importance de sauvegarder régulièrement le journal et l'agenda.

---

## Utilisation

### Se déplacer
- **Barre d'onglets en bas** : Agent, Journal, Agenda, Manuels, **Plus** (Notes, Réglages).
- **Glisse le doigt** à gauche ou à droite pour passer à l'onglet suivant ou précédent. Dans Notes ou Réglages, glisse vers la droite pour revenir à Plus.
- Dans le calendrier, glisser change de mois.
- Une fenêtre ouverte (fiche, note, liste des conversations…) se ferme en glissant vers la droite, **sauf si tu y as modifié quelque chose** : utilise alors Enregistrer ou Annuler.
- Touche l'onglet où tu es déjà pour remonter en haut de la page.

### 💬 Agent
Tape ou dicte (🎤 du clavier), ou touche un exemple de question. L'agent **rédige sa réponse avec ses propres mots** (étapes numérotées pour une procédure), à partir de tes manuels uniquement. Les petits numéros (¹ ²) renvoient à la page utilisée : touche **Sources** sous la réponse pour ouvrir **la page exacte** du manuel (◀ ▶ pour tourner les pages, ＋ － pour zoomer).
- **Il pose des questions pour préciser** : si plusieurs équipements correspondent, il demande lequel (touche le bon bouton ou réponds en quelques mots). Pour une panne, il donne les vérifications les plus probables puis demande ce que tu observes.
- Tes notes d'interventions passées sur le même problème s'affichent en haut.
- **Conversations** : en haut à droite, la liste (pour reprendre une ancienne conversation) et le crayon (nouvelle conversation). L'agent se souvient de tout ce qui a été dit dans la conversation ouverte.

### 📓 Journal (ta journée)
- La **feuille du jour** s’ouvre directement (avant 7 h : la nuit de la veille). ◀ ▶ pour changer de jour, touche la date pour revenir à aujourd’hui.
- **Quart** : Jour, Soir ou Nuit.
- **✅ Routine** : touche la case pour cocher (l’heure est notée). Touche le **nom** de la tâche pour les détails : heure, ✅ RAS / ⚠️ Anomalie, observations, ou **＋ Work order lié**. « Modifier » pour changer la liste des tâches.
- **🔧 Work orders** du jour : **＋ Work order** (n° WO, requête, site, équipement, problème, solution, statut, ⭐ évaluation).
- **📝 Notes du quart** : enregistrées automatiquement.
- Les **jours passés** se modifient de la même façon.
- **📄 Rapport** : routine, work orders et notes du quart, à partager ou enregistrer en PDF. **📊 Bilan** : mi-année / fin d’année.
- **🗂️ Historique** : recherche par WO, équipement, site, code défaut.

### 📌 Notes (onglet Plus)
- **Notes** : infos utiles au quotidien (contacts, procédures, rappels).
- **🔒 Notes protégées** (mots de passe) : touche la ligne « Notes protégées » pour l’ouvrir. Elles sont chiffrées avec un code que tu choisis. À la création, choisis aussi **2 questions de sécurité**. **Code oublié ?** → réponds aux 2 questions → nouveau code. Elles se reverrouillent dès que tu quittes la section ou l’app. ⚠ Choisis des réponses que personne d’autre ne connaît.

### 📅 Agenda
- **📅 Mois** (par défaut) : un vrai calendrier. Chaque jour affiche ses événements en couleur (🦺 travail, 🎓 école, ⭐ RDV) avec leur heure, et aujourd'hui est mis en évidence. Touche un jour pour voir son détail en dessous. ◀ ▶ pour changer de mois, touche le titre pour revenir à aujourd'hui.
- **🗓️ Semaine** : la liste jour par jour de la semaine.
- **＋ Travail** (postes, gardes), **＋ École** (cours, formations), **＋ RDV** (rendez-vous importants). En vue Mois, l'événement est ajouté au jour sélectionné.
- **Chaque semaine** pour ton horaire fixe. « Annuler seulement ce jour-là » gère un congé ou un cours annulé.
- Le résumé de la semaine affiche les heures de travail, d'école et les rendez-vous. Ces heures alimentent le bilan d'évaluation.
- **📲 Ajouter au Calendrier iPhone** crée l'événement avec son **rappel** dans le Calendrier d'Apple. C'est lui qui te notifie, en local.

### ⚙️ Réglages (onglet Plus)
- **Agent IA** en premier, puis **Sauvegarde**, **Apparence** et **Conversations**.
- **🎨 Apparence** : les changements s'appliquent tout de suite et restent enregistrés.
  - **Thème** : Nuit, Clair, Plein soleil (contraste maximal, pour l'extérieur), Vision de nuit (rouge, pour ne pas s'éblouir en poste de nuit), Ardoise, Bleu marine.
  - **Couleur d'accent** : la couleur des boutons et des titres.
  - **Police** : Système, Arrondie, Avenir Next, Futura, Serif, Machine à écrire. Ce sont les polices de l'iPhone, rien n'est téléchargé.
  - **Taille du texte** : de Petit à Très grand.
  - **Fond** : couleur unie, dégradé, ou **ta propre photo**, avec un réglage pour l'assombrir et garder le texte lisible. La photo reste sur le téléphone.
- Agent IA local, **sauvegarde et restauration du journal et de l'agenda**, effacement de l'historique.

## À savoir

- **Sauvegarde régulièrement** (journal, journées, routine, notes, agenda) (Plus › Réglages, puis **Sauvegarder**, à ranger dans Fichiers). Un seul fichier `sauvegarde-manuels-st-<date>.json` contient tes interventions, ton agenda (horaires répétés et jours annulés compris) et ton nom de technicien. Les anciennes sauvegardes du journal seul se restaurent toujours.
- **Garde une copie de tes PDF** (et de `index-sens.json`) : ils ne sont pas dans la sauvegarde. Si tu supprimes l'icône de l'app, iOS efface tout ce qu'elle contient.
- **Mises à jour de l'app** : remplace les fichiers sur GitHub. L'app se met à jour à la prochaine ouverture avec du réseau, sans toucher à tes données. Si tu as coupé le site (section 5), republie-le d'abord.
- **Ne mets jamais dans le dépôt GitHub** un manuel PDF, un fichier de sauvegarde ou un rapport : seuls les fichiers de l'app doivent y être.
- **Pour les développeurs** : `app-iphone/package.json` contient `npm run build`, qui régénère `www/vendor/` (WebLLM et pdf.js). **Après un `npm run build`, augmente `VERSION` dans `sw.js`** (`v10`, puis `v11`…). Sinon, les téléphones gardent les anciennes bibliothèques. Pour les changements du code de l'app (`index.html`, `style.css`, `js/`), ce n'est pas nécessaire.
