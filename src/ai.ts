import { requestUrl } from "obsidian";

export interface AiConfig {
	name?: string;
	url: string;
	apiKey: string;
	model: string;
}

export class AiError extends Error {}

export async function callAi(config: AiConfig, system: string, user: string): Promise<string> {
	const label = config.name ? ` (profil « ${config.name} »)` : "";
	if (!config.apiKey) {
		throw new AiError(
			`Clé API manquante${label}. Ouvrez les réglages du plugin et vérifiez que la clé est saisie dans le profil ACTIF.`
		);
	}
	if (!config.url) {
		throw new AiError(`URL de l'API manquante${label}. Vérifiez le profil actif dans les réglages du plugin.`);
	}
	const res = await requestUrl({
		url: config.url,
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${config.apiKey}`,
		},
		body: JSON.stringify({
			model: config.model,
			temperature: 0.2,
			messages: [
				{ role: "system", content: system },
				{ role: "user", content: user },
			],
		}),
		throw: false,
	});
	if (res.status >= 400) {
		let detail = "";
		try {
			detail = res.json?.error?.message ?? res.text ?? "";
		} catch {
			detail = res.text ?? "";
		}
		throw new AiError(`Erreur API (${res.status}) : ${detail.slice(0, 300)}`);
	}
	try {
		const content = res.json?.choices?.[0]?.message?.content;
		if (typeof content === "string" && content.length > 0) return content;
		throw new AiError("Réponse IA inattendue (contenu vide).");
	} catch (e) {
		if (e instanceof AiError) throw e;
		throw new AiError("Impossible de lire la réponse de l'API IA.");
	}
}
