# S&C ElectricByFranck

**Outil de terrain pour techniciens et professionnels de la maintenance** (électricité, mécanique, instrumentation, télécoms, ferroviaire…).
Une application web installable (PWA), **100 % hors ligne**, pour retrouver en quelques secondes la bonne page de
**tes propres manuels techniques**, gérer ton **quart** (tâches, Work Orders, checklist, rapport) et garder un **carnet** (quarts passés, notes de dépannage).
Un **agent IA optionnel** peut rédiger des réponses à partir des manuels, avec ta propre clé (gratuite ou payante).

> 🇬🇧 *English summary at the [end of this page](#english-summary).* · Interface : **français / English**.

![Plateforme](https://img.shields.io/badge/plateforme-iPhone%20%7C%20Android%20%7C%20PC-blue)
![Hors ligne](https://img.shields.io/badge/hors%20ligne-oui-green)
![Langues](https://img.shields.io/badge/langues-FR%20%7C%20EN-informational)
![Licence](https://img.shields.io/badge/licence-PolyForm%20Noncommercial%201.0.0-orange)

---

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Installation](#installation)
- [Ajouter des manuels depuis le téléphone](#ajouter-des-manuels-depuis-le-téléphone)
- [Utilisation](#utilisation)
- [Agent IA (optionnel)](#agent-ia-optionnel)
- [Confidentialité](#confidentialité)
- [Mises à jour et sauvegarde](#mises-à-jour-et-sauvegarde)
- [Structure du projet](#structure-du-projet)
- [Limites connues](#limites-connues)
- [Licence](#licence)

---

## Fonctionnalités

**📋 Quart (écran d'accueil)** : ▶ Commencer → page du quart → 🏁 Terminer
- **Commencer un quart** : choisir la **checklist** du quart parmi les éléments prédéfinis (cochée à la fin, pas avant).
- **Page du quart** (une seule page) : **tâches** ajoutées à tout moment (＋ flottant), chacune avec ses détails, ses
  photos et un **Work Order** associé si besoin ; **notes spéciales**, **photos du quart**, **personnes impliquées** ;
  checklist et **note du quart** (bien / pas bien) dans des listes repliées.
- **Alarmes des WO en retard** : son, notification, bandeau ; acquitter ≠ fermer ; rappel **Calendrier (.ics)** quand l'app est fermée.
- **Terminer le quart** : avertissement s'il reste des **tâches en attente**, checklist à cocher, **rapport optionnel**
  généré automatiquement, modifiable, à **approuver** avant l'envoi (texte + photos). Le quart est rangé dans le **Carnet**.

**📚 Manuels**
- Onglets **Tous · Manuels · Favoris · Signets · Notes surlignées · Historique**, affichage **grille ou liste**.
- **Un seul champ** : tape un **mot clé** (« FSR alarm », « défaut flamme ») ou un **nom de manuel**. Pendant la frappe, l'app
  cherche le mot **dans le contenu de tous tes manuels** (accents et majuscules ignorés) : résultats par manuel et par page.
- **Lecteur intégré** : mots trouvés **surlignés**, ▲ ▼ entre les résultats, aller directement à une page, glisser pour tourner,
  zoom, **signets ⭐**, sommaire du PDF, reprise à la dernière page lue.
- **Ajout depuis le téléphone** (sans ordinateur) : parcours guidé, **doublons refusés**, documents en **français ou anglais**
  seulement, **lien d'origine** gardé (registre des sources exportable en CSV).
- **Appui long** sur un manuel : ouvrir, favori ⭐, lien d'origine, partager, sélectionner, supprimer.
  Sélection multiple : favoris, partage et suppression groupés.

**📓 Carnet : ce que tu gardes** (le travail du jour se fait dans **Quart**)
- **🗂 Quarts passés** : chaque quart terminé est rangé ici, avec son rapport ou son résumé (lecture, partage).
- **🔧 Notes de dépannage**, favoris, historique des recherches, grille ou liste, recherche par mot clé.
- Appui long : modifier, partager, dupliquer pour aujourd'hui, supprimer. Export / import des notes et quarts passés.
- **Reste sur le téléphone** : jamais envoyé à l'IA ni ailleurs.

**⚙️ Réglages** (présentés comme dans l'app Claude)
- Langue (français / English), apparence (thèmes dont *Plein soleil* et *Vision de nuit*, couleur, police, taille, fond).
- Données : exporter / importer le carnet, exporter la liste des sources.

**💬 Agent IA (optionnel, désactivé par défaut)**
- Réponses rédigées à partir de tes manuels, avec les pages citées, en français ou en anglais.
- Comme l'app Claude : ■ Stop, réponses mises en forme, appui long (sélectionner, 💾 copier dans le carnet, partager,
  réessayer, modifier).
- **Ta clé** : Google Gemini (gratuit) ou une clé **payante** OpenAI, Anthropic (Claude), Mistral, OpenRouter, Groq —
  avec **choix du modèle** pour de meilleurs résultats.

---

## Installation

L'app est une **PWA** : elle s'installe depuis le navigateur, sans App Store.

- **iPhone / iPad** : ouvre l'adresse de l'app dans **Safari** › **Partager** › **Sur l'écran d'accueil**.
  Ouvre toujours l'app **depuis son icône** (c'est cet espace qui garde tes données).
- **Android / ordinateur** : **Chrome** ou **Edge** › menu ⋮ › **Installer l'application**. *(Conçue d'abord pour iPhone.)*
- **Héberger ta copie** (gratuit) : dépôt GitHub public › **Settings › Pages** (branche `main`, `/ (root)`).

> ⚠ Ne change jamais le nom du dépôt ni ton nom d'utilisateur après l'installation : les données de l'app sont rattachées
> à l'adresse. Une autre adresse = une app vide.

Pas-à-pas détaillé : [`GUIDE.md`](GUIDE.md).

---

## Ajouter des manuels depuis le téléphone

**📚 Manuels › ＋ Ajouter des manuels**, puis :

1. **Trouver le PDF** : tape la marque et le modèle de l'équipement › **Chercher le PDF sur le web** (Safari s'ouvre).
2. **L'enregistrer** : ouvre le PDF trouvé › **Partager** › **Enregistrer dans Fichiers**.
3. **L'importer** : reviens dans l'app › colle le **lien d'origine** (facultatif) › **Choisir dans Fichiers**.

L'app lit le texte de chaque page (pour la recherche), **refuse les doublons** (même nom, ou même fichier renommé) et
**écarte les documents qui ne sont ni en français ni en anglais**. « Pages sans texte » = PDF scanné (à passer dans un OCR).

---

## Utilisation

| Je veux… | Comment |
|---|---|
| Trouver une info dans mes manuels | **Manuels** › tape un mot clé (« flame rod ») › touche un résultat |
| Aller à une page précise | Dans le lecteur, touche **« p. 12 / 56 »** et tape le numéro |
| Marquer une page | ☆ dans le lecteur ; tous tes signets sont dans **Manuels** |
| Noter les tâches du superviseur | **Quart › 📋 Tâches › ＋** |
| Commencer mon quart | **Quart › ▶ Commencer un quart** › choisir la checklist |
| Terminer mon quart (rapport) | **Quart › 🏁 Terminer le quart** › cocher, noter, rapport (optionnel) |
| Relire un ancien quart | **Carnet › 🗂 Quarts passés** |
| Retrouver une ancienne note | **Carnet** › tape un mot clé |
| Supprimer / partager un manuel | **Appui long** sur le manuel |
| Changer la langue | **Réglages › Langue** |

Toujours **vérifier la page** avant d'appliquer une valeur technique.

---

## Agent IA (optionnel)

**Réglages › Agent IA › Activer**, puis colle ta clé (le service est reconnu tout seul) et choisis le modèle.
L'onglet **Agent IA** apparaît alors dans le menu ☰. Sans clé ou sans réseau, tout le reste de l'app fonctionne.

- **Gratuit** : clé Google Gemini sur [aistudio.google.com/apikey](https://aistudio.google.com/apikey)
  (palier gratuit : Google peut utiliser les échanges pour améliorer ses modèles).
- **Payant** (meilleurs résultats) : clé OpenAI, Anthropic (Claude), Mistral, OpenRouter ou Groq, facturée par le fournisseur.
- **Recherche par le sens** (≈ 140 Mo) : aide l'agent à trouver les bons passages.

---

## Confidentialité

| Reste sur le téléphone | Part vers ton service d'IA (seulement si tu actives l'agent) |
|---|---|
| Tes PDF et leur texte | Ta question |
| **Ton carnet** (jamais envoyé) | Les pages de manuels trouvées pour la question |
| Tes signets, favoris, historique de recherche | Le fil récent de la conversation |
| Ta clé (stockée localement) | |

- **Verrou intégré** (Content Security Policy) : l'app ne peut se connecter qu'à elle-même et, si l'agent est activé,
  aux services d'IA reconnus et au modèle de recherche par le sens.
- Aucune publicité, aucun traceur, aucun compte à créer dans l'app.

---

## Mises à jour et sauvegarde

L'app se met à jour toute seule à la prochaine ouverture avec du réseau (ferme-la et rouvre-la, au besoin deux fois),
**sans toucher à tes données**. Pour publier : `git add -A`, `git commit -m "…"`, `git push`, et augmente `VERSION` dans `sw.js`.

**Sauvegarde** : **Réglages › Données › Exporter le carnet** de temps en temps, et garde une copie de tes PDF.
Si l'icône de l'app est supprimée, iOS efface tout ce qu'elle contient.

---

## Structure du projet

```
├── index.html            Écrans : Quart, Manuels, Carnet, Agent IA (optionnel), Réglages, lecteur, feuilles
├── style.css · sw.js · manifest.webmanifest
├── js/
│   ├── app.js            Démarrage et navigation (menu ☰, gestes)
│   ├── taches.js         Tâches et Work Orders : formulaire, photos, références, collègues, rappel .ics
│   ├── alarmes.js        Alarmes des WO en retard (son, notification, bandeau, acquittement)
│   ├── quart.js          Commencer / terminer un quart, checklist choisie, notes spéciales, note du quart
│   ├── quart-details.js  Personnes impliquées dans le quart
│   ├── priorites.js      Priorités des WO (réponse, rectification) et échéance calculée
│   ├── myplace.js        🔒 My Place : procédures (étapes, notes, photos) et mots de passe, verrouillage
│   ├── coffre-crypto.js  Chiffrement de My Place (AES-GCM 256, PBKDF2 600 000 itérations, Web Crypto)
│   ├── sauvegarde.js     Sauvegarde complète / restauration, rappel, stockage protégé
│   ├── rapport.js        Fin du quart : tâches en attente, rapport (génération, approbation, envoi)
│   ├── manuels.js        Ajout guidé, doublons, langue, recherche dans tous les manuels, favoris, sélection
│   ├── lecteur.js        Lecteur PDF : recherche surlignée, pages, signets, sommaire, reprise
│   ├── carnet.js         Carnet personnel (tâches, rapports, notes), recherche, export / import
│   ├── reglages.js       Réglages façon app Claude (langue, apparence, agent IA, données)
│   ├── interface.js      Outils communs (appui long, messages, recherche insensible aux accents, historique)
│   ├── i18n.js · langues/fr.js · langues/en.js   Traduction de l'interface (une clé par texte)
│   ├── db.js             Stockage local (IndexedDB)
│   ├── agent-ui.js · agent-local.js · agent-cloud.js · rag.js · recherche.js · sens.js   Agent IA (optionnel)
│   └── lecteur-pdf.js · apparence.js · theme.js · conversations.js · passages.js · glossaire.js
└── vendor/               Bibliothèques tierces (PDF.js, Transformers.js, ONNX Runtime)
```

**Technologies** : JavaScript (modules ES, sans framework), IndexedDB, Service Worker, PDF.js, Intl ;
agent optionnel : API compatible OpenAI, Transformers.js + ONNX Runtime Web (`multilingual-e5-small`).

---

## Limites connues

- Les PDF scannés sans texte doivent passer par un OCR avant l'import (sinon : lisibles, mais pas cherchables).
- iOS ne permet pas à une app web de sonner quand elle est **fermée** : utilise le rappel Calendrier d'un WO.
- L'agent IA a besoin de réseau et d'une clé ; la recherche dans les manuels, elle, fonctionne partout.
- **Vérifie toujours la page** avant d'appliquer une valeur technique.

---

## Licence

Copyright © 2026 **ElectricByFranck**. Tous droits réservés sauf ceux accordés par la licence ci-dessous.

Ce projet est sous licence **[PolyForm Noncommercial 1.0.0](LICENSE.md)** :
- ✅ utilisation, copie et modification autorisées pour un usage **personnel ou non commercial** ;
- ❌ **toute utilisation commerciale est interdite** sans l'accord écrit de l'auteur ;
- toute copie doit conserver la mention de l'auteur (« Required Notice »).

Pour un usage commercial, contacte l'auteur via son profil GitHub. Les bibliothèques du dossier `vendor/` restent sous
leur propre licence (Apache 2.0, MIT) : voir [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).

---

## English summary

**S&C ElectricByFranck** is an installable, **fully offline** web app (PWA) for field technicians and maintenance professionals in any trade.
Type a **keyword** to search **all your technical manuals** at once and jump to the exact page, keyword highlighted.
Add manuals **straight from the phone** (guided flow, duplicates refused, French/English documents only, source link kept).
Keep a **personal notebook** (supervisor's tasks, end-of-shift reports, troubleshooting notes) — keyword-searchable and
**never sent anywhere**. Interface in **French or English**. An **optional AI agent** can write answers from your manuals with
your own key (free Gemini, or paid OpenAI, Anthropic, Mistral, OpenRouter, Groq — model selectable).

- **Install**: Safari › Share › *Add to Home Screen* (or Chrome › *Install app*).
- **Licence**: [PolyForm Noncommercial 1.0.0](LICENSE.md) — free for personal and non-commercial use;
  **commercial use requires the author's written permission**. Third-party components: [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
