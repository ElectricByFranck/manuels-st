# Guide « S&C ElectricByFranck » : installation et utilisation

## Ce que fait l'app, et ce qui sort du téléphone

L'app sert à **retrouver vite la bonne page de tes manuels** et à tenir ton **carnet de quart**.
Elle fonctionne **entièrement hors ligne** ; rien ne quitte le téléphone.

- **Sur le téléphone** : tes manuels PDF et leur texte, ton carnet, tes signets, favoris et réglages.
- **Agent IA (optionnel, désactivé par défaut)** : si tu l'actives, ta question et les quelques pages de manuels trouvées
  partent vers **ton** service d'IA (avec ta clé). **Ton carnet n'est jamais envoyé.**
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
- signale les **pages sans texte** (PDF scanné : passe-le d'abord dans un OCR pour pouvoir y chercher).

Donne des noms clairs (`Fabricant_Modele_Type.pdf`) : ils s'affichent dans la liste et les résultats.

## 3. (Optionnel) Activer l'agent IA

**Réglages › Agent IA › Activer l'agent IA**, puis colle ta clé :
- **Gratuite** : Google Gemini sur [aistudio.google.com/apikey](https://aistudio.google.com/apikey) (palier gratuit :
  Google peut utiliser les échanges pour améliorer ses modèles).
- **Payante** (meilleurs résultats) : OpenAI, Anthropic (Claude), Mistral, OpenRouter, Groq. Le service est reconnu tout seul ;
  choisis ensuite le **modèle**.
- **Recherche par le sens** (≈ 140 Mo, Wi-Fi) : aide l'agent à trouver les bons passages.

L'onglet **Agent IA** et tes conversations apparaissent alors dans le menu ☰. ⚠ La clé est personnelle : ne la partage pas.

---

## Utilisation

### Se déplacer
- **Menu ☰** (en haut à gauche, ou glisse le doigt depuis le bord gauche) : Quart, Manuels, Carnet, Agent IA (si activé), Réglages.
- Une fenêtre (lecteur, entrée du carnet…) se ferme en glissant vers la droite, sauf si tu y as modifié quelque chose.
- **Appui long** sur un élément (manuel, entrée du carnet, message, conversation) : ses actions.

### 📋 Quart (écran d'accueil)
- **📋 Tâches** : **＋** crée une tâche du superviseur ou un **Work Order** (une à la fois) : titre, description, date et heure
  (remplies toutes seules, modifiables), catégorie (🛠 préventive, 🔧 corrective, 🔍 inspection, 📐 projet, 🩺 dépannage,
  🧾 WO, 📌 autre), provenance (assignée / WO reçu / WO d'un autre quart), statut, échéance, action requise, collègues,
  références (manuel + page, plan, lien), **photos** (appareil ou photothèque) et notes.
- **Suivi du WO** : échéance, prolongation demandée (date), nouveau n° de WO, échéance révisée, commentaires.
- **WO en retard** : alarme sonore, notification (si activée dans Réglages) et **bandeau rouge**. **Acquitter** coupe le
  son, mais le WO reste en retard jusqu'à sa **fermeture**. Une prolongation ou un nouveau n° relance la surveillance.
  ⚠ iOS ne laisse pas une app web sonner **quand elle est fermée** : appui long sur la tâche › **📅 Rappel dans le Calendrier**.
- **Appui long sur une tâche** : ✎ Modifier · ✅ Fermer le WO / Terminer · ▶ Commencer · ↺ Rouvrir · 📅 Calendrier ·
  📤 Partager · 🗑 Supprimer. **Appui long sur une photo** : description, remplacer, supprimer.
- **☑ Checklist** : ta liste personnelle, remise à zéro à chaque nouveau quart (appui long : modifier, monter, descendre,
  supprimer ; **＋** pour ajouter).
- **📄 Rapport** : observations du quart, **note de 1 à 10** et ce que tu as aimé / pas aimé, puis **⚙ Générer le rapport**
  (titres, activités dans l'ordre, WO reçus / fermés / ouverts, collègues, références, observations). Tu le relis, le
  modifies, l'**approuves**, puis l'**envoies** (avec les photos si tu veux). **🌅 Nouveau quart** garde l'ancien dans l'historique.

### 📚 Manuels
- **Onglets** : Tous · 📚 Manuels · ⭐ Favoris · 🔖 Signets · 🖍 Notes surlignées · 🕘 Historique.
  **⊞ / ☰** : grille ou liste (mémorisé). **＋** : ajouter des manuels. **✕** vide le champ de recherche.
- **Un seul champ** : tape un **mot clé** ou un **nom de manuel**. Les noms se filtrent tout de suite ; après une petite
  pause (3 lettres et plus), le mot est cherché **dans le contenu de tous tes manuels** (accents et majuscules ignorés).
  Touche un résultat : la page s'ouvre, mots **surlignés**.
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

### 📓 Carnet (reste sur le téléphone)
- **＋ Nouvelle entrée** : choisis le type — **📋 Tâches du superviseur**, **🌙 Rapport de fin de quart**,
  **🔧 Note de dépannage** — la date, puis écris. **Insérer le modèle** prépare la liste de tâches ou le rapport
  (travaux réalisés, problèmes rencontrés, à suivre).
- **Chercher** : tape un mot clé (pendant la frappe) ; onglets **Tous / Tâches / Rapports / Notes / ⭐ Favoris / 🕘 Historique** ; **⊞ / ☰** grille ou liste.
- **Appui long sur une entrée** : ✎ Modifier · ⭐ Favori · 📤 Partager · ⧉ Dupliquer pour aujourd'hui · 🗑 Supprimer.
- Tes anciennes résolutions de la Mémoire y sont devenues des **notes de dépannage**.

### 💬 Agent IA (si activé)
- Écris ou dicte ta question ; l'agent répond à partir de tes manuels, avec les **Sources** (touche-les pour ouvrir la page).
- Pendant une réponse, le bouton devient **■ Stop**. **Appui long** sur une réponse : 🔤 Sélectionner le texte,
  💾 **Sauvegarder dans le carnet**, 📤 Partager, ↻ Réessayer ; sur ta question : ✎ Modifier.
- « Traduis en anglais », « explique plus simplement », « mets ça en commentaire de WO : … » fonctionnent aussi.

### ⚙️ Réglages
- **Langue** : français ou English (toute l'interface).
- **Collègues** : la liste proposée dans chaque tâche. **Notifications des WO en retard** : touche pour les activer.
- **Confidentialité** : ce qui reste sur le téléphone.
- **Apparence** : thème (Nuit, Clair, Plein soleil, Vision de nuit…), couleur d'accent, police, taille du texte, fond.
- **Données** : exporter / importer le carnet, **exporter la liste des sources** (CSV pour Excel).

---

## À savoir

- **Sauvegarde** : exporte ton carnet de temps en temps (**Réglages › Données › Exporter le carnet**) et garde une copie de
  tes PDF. Si tu supprimes l'icône de l'app, iOS efface tout ce qu'elle contient.
- **Mises à jour** : l'app se met à jour à la prochaine ouverture avec du réseau (ouvre-la deux fois), sans toucher à tes données.
- **Ne mets jamais dans le dépôt GitHub** un manuel, une sauvegarde du carnet ou une clé : seuls les fichiers de l'app.
- Vérifie toujours la page du manuel avant d'appliquer une valeur technique.
