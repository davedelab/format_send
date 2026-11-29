# Préparer pour les élèves (IA)

Plugin Obsidian pour enseignants : il nettoie, renomme et range automatiquement vos documents de cours à l'aide de l'IA, pour les distribuer aux élèves (Pronote, ENT...).

## Fonctionnement

1. **Clic droit** sur un document (markdown ou PDF) → **« Préparer pour les élèves (IA) »**.
2. Le fichier est placé dans une **file d'attente** (dossier configurable, `_À traiter (IA)` par défaut). **Les fichiers originaux restent toujours en place** (markdown comme PDF) : une copie part en file d'attente.
3. En arrière-plan, pendant que vous continuez à travailler, le plugin :
   - **PDF** : extraction du texte uniquement pour détecter le niveau de classe ; le fichier n'est **pas transformé** : une copie est renommée `Niveau - Nom du fichier.pdf` et déposée dans le dossier de sortie, l'original reste dans son répertoire.
   - **Markdown** : envoie le contenu à l'IA qui produit une **version élève nettoyée** (suppression du YAML frontmatter, des menus/liens vers les autres fichiers de la séquence, de la partie méthodologique et des indications pour l'enseignant ; exercices et corrections conservés et mis en valeur avec des callouts Obsidian), puis **convertit cette version en PDF** (même nom, même dossier). Le fichier md nettoyé est conservé à côté du PDF.
4. Les fichiers sont renommés `Niveau - Titre` et déposés dans le **dossier de sortie**, dans le sous-dossier du niveau.
5. Le **fichier markdown d'origine** reçoit à la fin une note repliable indiquant qu'il a été traité, avec la date et le lien vers la version élève créée :

```markdown
> [!info]- Préparé pour les élèves (IA)
> Version élève générée le 29/11/2025 à 18:04 : [[Cours à distribuer/5e/5e - Le récit d'aventures]]
```

## Installation

### Depuis les fichiers du projet

1. Compilez le plugin : `npm install` puis `npm run build` (génère `main.js`).
2. Dans votre coffre Obsidian, créez le dossier `.obsidian/plugins/prep-eleves-ia/`.
3. Copiez-y **uniquement** `main.js` et `manifest.json`. Ne supprimez pas `data.json` s'il existe déjà : c'est lui qui contient vos réglages et vos clés API. Pour remplacer le plugin, remplacez seulement `main.js` et `manifest.json`.
4. Dans Obsidian : Paramètres → Plugins communautaires → activez **Préparer pour les élèves (IA)**.
5. Filet de sécurité : les réglages proposent des boutons **Exporter** / **Importer** (fichier JSON) pour sauvegarder et restaurer vos profils et clés API en un clic.

## Configuration

| Réglage | Description |
|---|---|
| **Profils IA** | Plusieurs profils configurables (un par compte/fournisseur), avec un profil **actif** utilisé pour le traitement. Boutons + et − pour ajouter/supprimer des profils. La liste « Profils enregistrés » montre l'état de chaque profil (clé, modèle, actif) avec un bouton **Tester** et un bouton **Activer**. |
| **Préremplir avec un fournisseur** | **Mistral AI** (clé sur [console.mistral.ai](https://console.mistral.ai)), **Google AI Studio / Gemini** (clé sur [aistudio.google.com](https://aistudio.google.com/apikey), modèle `gemini-2.5-flash`), **OpenRouter** (clé sur [openrouter.ai/keys](https://openrouter.ai/keys)), **OpenAI**, ou toute URL compatible OpenAI. |
| **Consignes supplémentaires** | Consignes ajoutées à l'IA pour les versions élève (une par ligne), ex. « conserver les légendes des images ». |
| **Convertir en PDF** | Convertit chaque version élève markdown en PDF (activé par défaut ; nécessite Obsidian sur ordinateur). |
| **File d'attente** | Dossier où le clic droit dépose les fichiers (`_À traiter (IA)`). |
| **Dossier racine de sortie** | Dossier des documents traités (`Cours à distribuer`). |
| **Un sous-dossier par niveau** | Crée `Cours à distribuer/5e/`, etc. |
| **Niveaux de classe** | Liste utilisée pour la détection (`6e, 5e, 4e, 3e, 2de, 1re, Tale`). |
| **Niveau par défaut** | Utilisé si le niveau n'est pas détecté (vide = racine). |
| **Annoter les fichiers markdown d'origine** | Mention de traitement + lien vers la version élève ajoutés à la fin de l'original (activé par défaut ; l'original md est donc toujours conservé). |
| **Conserver les autres originaux (PDF…)** | Copie vers la file d'attente au lieu de déplacer, pour les fichiers non-markdown (activé par défaut : les originaux restent en place). |
| **Intervalle de traitement** | Fréquence de vérification de la file (15 s par défaut). |

## Détection du niveau

Le niveau est déterminé dans cet ordre :
1. Détection par l'IA à partir du contenu (mention explicite, type d'exercices, œuvre étudiée).
2. Présence d'un niveau dans le chemin du fichier d'origine (`Cours/5ème/...` → `5e`).
3. Niveau par défaut défini dans les réglages.

## Commandes

- **Préparer le fichier actif pour les élèves (IA)** : équivalent du clic droit sur le fichier ouvert.
- **Traiter la file d'attente maintenant** : traitement immédiat (aussi disponible via l'icône 🎓 dans le ruban de gauche).
- **Retraiter les fichiers en échec de la file** : relance le traitement des fichiers restés bloqués (utile après avoir saisi la clé API). Toute modification des réglages relance aussi automatiquement les fichiers en échec.

## Tester une configuration IA

Chaque profil dispose d'un bouton **Tester** (liste « Profils enregistrés » et section du profil actif). Il envoie une requête minimale et affiche le résultat exact :

- ✓ fonctionne → le nom du modèle et la réponse s'affichent.
- ✗ clé invalide (401/403) → la clé est erronée, supprimée ou restreinte : recréez-la sur la console du fournisseur.
- ✗ quota dépassé (429) → le palier gratuit est épuisé pour aujourd'hui : attendez la réinitialisation (minuit heure du Pacifique pour Gemini) ou basculez sur un autre profil.
- ✗ modèle introuvable (404) → vérifiez l'orthographe exacte du modèle.

Si une clé Gemini « ne fonctionne plus », la cause la plus fréquente est le **quota gratuit quotidien atteint** (il se réinitialise à minuit, heure du Pacifique) ou une clé saisie dans un autre profil que celui testé.

## En cas d'erreur « clé API manquante »

Ce message vient du plugin et signifie que le **profil actif** n'a pas de clé enregistrée. Vérifications :
1. Dans les réglages, le menu « Profil actif » détermine quel profil sert au traitement — les champs en dessous concernent CE profil uniquement.
2. La ligne « État du profil actif » indique si la clé est bien enregistrée.
3. Après correction, la file se relance automatiquement (ou via la commande « Retraiter les fichiers en échec »).

## Remarques

- La clé API de chaque profil reste dans la configuration locale de votre coffre, elle n'est envoyée qu'au fournisseur d'IA correspondant.
- Google AI Studio et OpenRouter sont accessibles via leurs endpoints compatibles OpenAI, gérés nativement par le plugin.
- Si un PDF est un scan (image sans texte), l'IA se base sur le nom du fichier ; complétez si besoin le nom avant le clic droit.
- La conversion md → PDF utilise le moteur de rendu d'Obsidian avec une mise en page dédiée à l'impression : callouts colorés (exercices en orange, corrections en vert), titres hiérarchisés bleus, tableaux et listes mis en forme, images incluses. Les corrections repliées sont dépliées dans le PDF. Fonctionne sur ordinateur uniquement.
- En cas d'échec (API indisponible...), le fichier reste dans la file d'attente, une notification s'affiche et **un nouvel essai a lieu automatiquement 5 minutes plus tard**.
- Une **barre d'état** en bas de la fenêtre Obsidian affiche l'état de la file : « Prép élèves : N en attente » (⚠ = dernière erreur, survolez pour la lire), ou « dossier file introuvable » si le réglage ne correspond à aucun dossier existant.
- Si vous renommez ou déplacez le dossier de file d'attente dans Obsidian, pensez à mettre à jour le réglage « File d'attente » : le plugin ne suit pas les renommages.
