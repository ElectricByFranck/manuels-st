# S&C ElectricByFranck

**Assistant de terrain pour techniciens signalisation et télécommunications ferroviaires.**
Une application web installable (PWA) qui répond à tes questions à partir de **tes propres manuels techniques**,
comme un collègue expérimenté : en français ou en anglais, avec la page exacte du manuel comme source.

> 🇬🇧 *English summary at the [end of this page](#english-summary).*

![Plateforme](https://img.shields.io/badge/plateforme-iPhone%20%7C%20Android%20%7C%20PC-blue)
![Hors ligne](https://img.shields.io/badge/hors%20ligne-oui-green)
![Licence](https://img.shields.io/badge/licence-PolyForm%20Noncommercial%201.0.0-orange)

---

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Comment ça marche](#comment-ça-marche)
- [Installation](#installation)
- [Configuration de l'agent IA](#configuration-de-lagent-ia)
- [Ajouter tes manuels](#ajouter-tes-manuels)
- [Utilisation](#utilisation)
- [Confidentialité](#confidentialité)
- [Mises à jour](#mises-à-jour)
- [Structure du projet](#structure-du-projet)
- [Limites connues](#limites-connues)
- [Licence](#licence)

---

## Fonctionnalités

**Agent conversationnel sur tes manuels (RAG)**
- Répond **avec ses propres mots** à partir de tes PDF : valeurs, voyants, alarmes, câblage, procédures (étapes numérotées).
- **Cite ses sources** : un appui ouvre la page exacte du manuel.
- **Réponses complètes** : pour « tous les voyants… », il ramène tout ce que les manuels contiennent, en tableau.
- **Pose des questions** pour préciser (« Lequel as-tu devant toi ? ») au lieu de deviner.
- **Garde-fou de modèle** : il ne répond jamais avec le manuel d'un autre modèle (ex. 400 au lieu de 900) sans le dire.
- **Comprend le contexte** : suite d'une conversation, nouveau sujet, ou demande sur sa dernière réponse
  (« traduis en anglais », « plus simplement »).
- **Français ou anglais**, selon la langue de ta question.

**Comme l'app Claude**
- ■ **Stop** pendant une réponse.
- **Appui long sur un message** : 🔤 Sélectionner le texte · 💾 Sauvegarder dans la Mémoire · 📤 Partager · ↻ Réessayer · ✎ Modifier ta question.
- Réponses **mises en forme** (titres, listes, tableaux) qui s'affichent au fur et à mesure.
- Menu ☰ latéral, conversations multiples, flèche ↓ pour revenir en bas du fil.

**Rédaction**
- Donne un texte mal formulé (notes de terrain, dictée) : il le **réécrit proprement**, sans rien inventer.
- « Mets ça en commentaire de WO : … » → **commentaire de rapport de work order** (constat, diagnostic, intervention, résultat).

**Mémoire de terrain**
- **Appui long sur une réponse › 💾 Sauvegarder dans la Mémoire** : la réponse est gardée avec sa question,
  l'équipement, la **date et l'heure** ; tu complètes le n° de work order et la cause dans l'onglet Mémoire.
- La fois suivante, **ton expérience passe en premier**.
- **Rapport du jour**, export / import de la Mémoire.
- **Tri** : sélectionner et supprimer plusieurs fiches, ou effacer d'un coup les problèmes jamais résolus.

**Lecteur de manuels (sans l'agent)**
- Recherche par **mots clés** dans un manuel (mots surlignés) ou dans **tous les manuels**, hors ligne.
- Aller directement à une **page**, glisser pour tourner, **signets ⭐**, sommaire du PDF, reprise à la dernière page lue.
- **Historique** de tes recherches.

**Pensée pour le terrain**
- **Fonctionne hors ligne** : l'app s'ouvre et cherche dans tes manuels sans réseau.
- **Recherche hybride** : par les mots **et** par le sens (« ça clignote rouge » trouve « red LED flashing »).
- Thèmes (dont *Plein soleil* et *Vision de nuit*), taille du texte, gestes de balayage.
- **100 % gratuit** : hébergement GitHub Pages + palier gratuit de Google Gemini.

---

## Comment ça marche

```
 Ta question ──► Réécriture (contexte, anglais technique) ──► Recherche dans TES manuels
                                                                   │  par les mots (BM25)
                                                                   │  par le sens (multilingual-e5-small)
                                                                   ▼
            Réponse rédigée ◄── Agent IA (Gemini) ◄── pages trouvées + conversation + ta Mémoire
```

- Les **PDF, l'index de recherche, les conversations et la Mémoire restent sur le téléphone** (IndexedDB).
- Seules les quelques pages trouvées pour ta question partent vers l'agent IA (voir [Confidentialité](#confidentialité)).
- Rien de lourd ne tourne sur le téléphone : pas de plantage par manque de mémoire.

---

## Installation

L'app est une **PWA** : elle s'installe depuis le navigateur, sans App Store.

### iPhone / iPad (recommandé)
1. Ouvre l'adresse de l'app dans **Safari** :
   `https://<ton-nom-github>.github.io/manuels-st/`
2. Touche **Partager** (carré avec flèche) → **Sur l'écran d'accueil** → **Ajouter**.
3. Ouvre toujours l'app **depuis son icône** : c'est cet espace qui garde tes données.

### Android / ordinateur
Ouvre l'adresse dans **Chrome** ou **Edge**, puis menu ⋮ → **Installer l'application**.
*(Conçue et testée d'abord pour iPhone.)*

### Héberger ta propre copie (gratuit)
1. Crée un compte [GitHub](https://github.com) et **active la double authentification**.
2. Crée un dépôt `manuels-st` (public) et envoie-y les fichiers de ce dépôt.
3. **Settings › Pages** : branche `main`, dossier `/ (root)`, **Save**.
4. Après une ou deux minutes, l'app est en ligne à `https://<ton-nom>.github.io/manuels-st/`.

> ⚠ Ne change jamais le nom du dépôt ni ton nom d'utilisateur après l'installation : les données de l'app sont
> rattachées à l'adresse. Une autre adresse = une app vide.

Le pas-à-pas détaillé (y compris pour couper le site après l'installation) est dans [`GUIDE.md`](GUIDE.md).

---

## Configuration de l'agent IA

L'agent fonctionne avec **ta propre clé gratuite** Google Gemini.

1. Va sur [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → **Create API key**
   (elle commence par `AIza` ou `AQ.`).
2. Dans l'app : **☰ › Réglages › Agent IA**, colle la clé → **Enregistrer la clé**.
3. Tu dois voir « ✓ Agent en ligne prêt · Google Gemini ».

- La clé reste **uniquement sur ton téléphone**. Ne la partage jamais et ne la mets jamais dans le dépôt.
- Le modèle le plus récent est choisi automatiquement. Si la limite gratuite est atteinte, l'app passe d'elle-même
  au modèle rapide pendant une heure.
- Autres services acceptés (reconnus d'après la clé) : **Mistral**, **OpenRouter**, **Groq**.

---

## Ajouter tes manuels

**Dans l'app** : **☰ › Manuels › ＋ Importer des PDF** (plusieurs à la fois, depuis Fichiers, iCloud Drive ou OneDrive).

- Un PDF du même nom remplace l'ancien.
- Donne des noms clairs (`Fabricant_Modele_Type.pdf`) : ils apparaissent dans les sources.
- « Pages sans texte » = PDF scanné : passe-le d'abord dans un OCR.
- **Sélectionner** pour supprimer plusieurs manuels, ou **Tout supprimer**.

**Recherche par le sens** (recommandée) : **Réglages › Recherche par le sens › Activer** (Wi-Fi, ≈ 140 Mo, une seule fois).
Les manuels importés sont indexés sur le téléphone. Pour une grosse bibliothèque, l'index peut être préparé sur un PC
puis importé (**Manuels › Importer l'index de recherche**, fichier `index-sens.json`) : c'est beaucoup plus rapide.

> Les manuels ne sont **jamais** publiés dans ce dépôt (`.gitignore` bloque `*.pdf`).

---

## Utilisation

| Action | Comment |
|---|---|
| Poser une question | Tape ou dicte (🎤 du clavier) dans la zone en bas |
| Arrêter une réponse | Bouton ■ pendant que l'agent écrit |
| Voir la source | **Sources** sous la réponse → page exacte du manuel |
| Sélectionner, partager, refaire une réponse | **Appui long** sur la réponse → Sélectionner le texte · Partager · Réessayer |
| Corriger ta question | **Appui long** sur ta dernière question → Modifier |
| Traduire / simplifier la réponse | « traduis en anglais », « explique plus simplement » |
| Rédiger un commentaire de WO | « mets ça en commentaire de WO : *tes notes* » |
| Garder une réponse utile | **Appui long** sur la réponse → 💾 Sauvegarder dans la Mémoire |
| Rapport de la journée | **☰ › Mémoire › 📄 Rapport du jour** |
| Nouvelle conversation | Crayon ✎ en haut à droite, ou menu ☰ |

Toujours **vérifier la page citée** avant d'appliquer une valeur technique.

---

## Confidentialité

| Reste sur le téléphone | Part chez le service d'IA (avec ta clé) |
|---|---|
| Tes PDF complets | Ta question |
| L'index de recherche | Les pages de manuels trouvées pour la question |
| Tes conversations | Le fil récent de la conversation |
| Ta Mémoire, les n° de work order | Une de tes résolutions si elle correspond (sans le n° de WO) |
| Ta clé (stockée localement) | Le texte que tu demandes de réécrire |

- **Verrou intégré** (Content Security Policy) : l'app ne peut se connecter qu'à elle-même, au téléchargement du
  modèle de recherche par le sens (Hugging Face) et aux services d'IA acceptés (Gemini, Mistral, OpenRouter, Groq).
- ⚠ Sur le **palier gratuit**, Google peut utiliser les échanges pour améliorer ses modèles. Utilise l'app avec des
  **manuels publics** ; n'y mets ni document interne, ni nom, ni mot de passe, ni information confidentielle.
- Aucune publicité, aucun traceur, aucun compte à créer dans l'app.

---

## Mises à jour

L'app se met à jour toute seule à la prochaine ouverture avec du réseau (ferme-la et rouvre-la, au besoin deux fois),
**sans toucher à tes données**.

Pour publier une nouvelle version :
```bash
git add -A
git commit -m "Description du changement"
git push
```
Pense à augmenter `VERSION` dans `sw.js` pour que les téléphones rechargent les fichiers.

**Sauvegarde** : exporte régulièrement ta Mémoire (**☰ › Mémoire › Exporter**) et garde une copie de tes PDF.
Si l'icône de l'app est supprimée, iOS efface tout ce qu'elle contient.

---

## Structure du projet

```
├── index.html              Interface (chat, menu, Mémoire, Manuels, Réglages)
├── style.css               Styles et thèmes
├── sw.js                   Service worker : fonctionnement hors ligne, mises à jour
├── manifest.webmanifest    Installation (nom, icônes)
├── js/
│   ├── app.js              Interface, conversations, Stop, appui long (Sélectionner / Réessayer / Modifier)
│   ├── agent-local.js      Agent : contexte, réécriture, rédaction, consignes, garde-fou de modèle
│   ├── agent-cloud.js      Connexion au service d'IA (Gemini, Mistral, OpenRouter, Groq), flux, suite auto
│   ├── rag.js              Recherche hybride (mots + sens), fusion des résultats
│   ├── recherche.js        Recherche par mots (BM25), correction des références mal tapées
│   ├── sens.js / passages.js  Recherche par le sens (vecteurs, découpage en passages)
│   ├── memoire.js          Mémoire de terrain : suivis, résolutions, rapport du jour
│   ├── conversations.js    Conversations multiples
│   ├── db.js               Stockage local (IndexedDB)
│   └── lecteur-pdf.js …    Lecture des PDF, apparence, glossaire
└── vendor/                 Bibliothèques tierces (PDF.js, Transformers.js, ONNX Runtime)
```

**Technologies** : JavaScript (modules ES, sans framework), IndexedDB, Service Worker, PDF.js,
Transformers.js + ONNX Runtime Web (modèle `multilingual-e5-small`), API compatible OpenAI (Gemini).

---

## Limites connues

- Les PDF scannés sans texte doivent passer par un OCR avant l'import.
- L'agent a besoin de réseau ; sans réseau, l'app cherche dans les manuels mais ne rédige pas de réponse.
- Le palier gratuit de l'IA a des limites par minute et par jour.
- Les réponses dépendent de la qualité des manuels importés : **vérifie toujours la source** avant d'agir.

---

## Licence

Copyright © 2026 **ElectricByFranck**. Tous droits réservés sauf ceux accordés par la licence ci-dessous.

Ce projet est sous licence **[PolyForm Noncommercial 1.0.0](LICENSE.md)** :
- ✅ utilisation, copie et modification autorisées pour un usage **personnel ou non commercial** ;
- ❌ **toute utilisation commerciale est interdite** sans l'accord écrit de l'auteur ;
- toute copie doit conserver la mention de l'auteur (« Required Notice »).

Pour un usage commercial, contacte l'auteur via son profil GitHub.

Les bibliothèques tierces du dossier `vendor/` restent sous leur propre licence (Apache 2.0, MIT) :
voir [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).

---

## English summary

**S&C ElectricByFranck** is an installable, offline-capable web app (PWA) for railway signalling and telecom
technicians. It answers questions **from your own technical manuals** (hybrid keyword + semantic search, RAG),
in **French or English**, citing the exact manual page, with a Claude-app-like chat (stop, copy, retry, edit,
formatted answers). It can also rewrite rough field notes into clean **work-order comments**, and keeps a
**field memory** of what fixed past problems.

- **Install**: open the app URL in Safari → Share → *Add to Home Screen* (or Chrome → *Install app*).
- **AI agent**: paste your free Google Gemini API key in *Settings › AI Agent* (Mistral, OpenRouter and Groq also work).
- **Privacy**: PDFs, index, conversations and memory stay on the device; only the pages found for a question are
  sent to the AI service. Use public manuals only.
- **License**: [PolyForm Noncommercial 1.0.0](LICENSE.md) — free for personal and non-commercial use;
  **commercial use requires the author's written permission**. Third-party components: see
  [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
