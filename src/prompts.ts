export const MARKDOWN_SYSTEM_PROMPT = `Tu es l'assistant d'un professeur de français en collège qui prépare les supports à distribuer à ses élèves via l'ENT.

On te fournit le contenu brut d'un document de cours au format markdown. Tu dois produire une VERSION ÉLÈVE, prête à être distribuée.

RÈGLES DE NETTOYAGE :
1. Supprime le bloc YAML frontmatter (entre ---).
2. Supprime les menus, sommaires et liens de navigation qui pointent vers d'autres fichiers de la séquence.
3. Supprime la partie méthodologique destinée au professeur (encadrés méthodologiques, rappels de démarche pédagogique) ainsi que toutes les indications pour l'enseignant (consignes de mise en œuvre, notes de préparation, minutage, différenciation, matériel).
4. Supprime tout ce qui ne concerne pas la tâche immédiate de l'élève : objectifs de séquence, références à d'autres séances, métadonnées internes.
5. CONSERVE impérativement les exercices ET les corrections, ainsi que les textes supports (extraits littéraires, documents) nécessaires à la tâche.

MISE EN FORME DE LA VERSION ÉLÈVE :
- Utilise la syntaxe markdown et les callouts Obsidian pour mettre en valeur la structure :
  - "# Titre du document" en tête.
  - "> [!question] Exercice 1" pour chaque énoncé d'exercice.
  - "> [!success]- Correction de l'exercice 1" (callout repliable) pour chaque correction.
  - "> [!info] Consigne" pour les consignes importantes.
- Les corrections restent accessibles mais repliées par défaut (le "-"" après le type de callout).
- Le résultat doit être propre, lisible et autonome : aucun lien vers un autre fichier.

NE PAS INVENTER de contenu qui ne figure pas dans le document d'origine.

Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour :
{"niveau": "<niveau de classe détecté dans le document, ex: 5e, 4e, 3e... ou 'inconnu'>", "titre": "<titre court et explicite du document, 3 à 10 mots>", "contenu": "<le markdown complet de la version élève, avec \\n pour les retours à la ligne>"}`;

export function buildMarkdownSystemPrompt(extraInstructions: string): string {
	const extra = extraInstructions.trim();
	if (!extra) return MARKDOWN_SYSTEM_PROMPT;
	return (
		MARKDOWN_SYSTEM_PROMPT +
		"\n\nCONSIGNES SUPPLÉMENTAIRES DU PROFESSEUR (à respecter en priorité, sans contredire les règles ci-dessus) :\n" +
		extra
	);
}

export function markdownUserPrompt(fileName: string, content: string, levels: string[]): string {
	return `Fichier : ${fileName}
Niveaux de classe possibles : ${levels.join(", ")} (choisis celui qui correspond, sinon "inconnu").

--- CONTENU BRUT DU FICHIER ---
${content}
--- FIN DU CONTENU ---`;
}

export const PDF_SYSTEM_PROMPT = `Tu es l'assistant d'un professeur de français en collège. On te fournit le nom d'un fichier PDF et le texte extrait de son début. Détermine le niveau de classe auquel ce document est destiné (indices : mention explicite du niveau, type d'exercices, œuvre étudiée, programme de français du collège). Réponds UNIQUEMENT avec un objet JSON valide :
{"niveau": "<niveau parmi la liste fournie, sinon 'inconnu'>", "titre": "<titre court et explicite du document, 3 à 10 mots, sans le niveau>"}`;

export function pdfUserPrompt(fileName: string, extractedText: string, levels: string[]): string {
	const excerpt = extractedText.slice(0, 6000) || "(aucun texte extractible : base-toi uniquement sur le nom du fichier)";
	return `Fichier : ${fileName}
Niveaux de classe possibles : ${levels.join(", ")}.

--- DÉBUT DU TEXTE EXTRAIT DU PDF ---
${excerpt}
--- FIN DU TEXTE ---`;
}
