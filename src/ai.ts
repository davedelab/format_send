import { requestUrl } from "obsidian";

export interface AiConfig {
	name?: string;
	url: string;
	apiKey: string;
	model: string;
}

export class AiError extends Error {}

const MAX_TOKENS = 8192;

async function requestOnce(config: AiConfig, system: string, user: string): Promise<string> {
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
			max_tokens: MAX_TOKENS,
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
	const choice = res.json?.choices?.[0];
	const content = choice?.message?.content;
	if (typeof content === "string" && content.trim().length > 0) {
		return content;
	}
	const finishReason = choice?.finish_reason ?? res.json?.candidates?.[0]?.finishReason;
	console.error(
		"Préparer pour les élèves : réponse IA inattendue",
		JSON.stringify(res.json)?.slice(0, 2000)
	);
	if (finishReason === "length" || finishReason === "MAX_TOKENS") {
		throw new AiError("Réponse tronquée par la limite de tokens du modèle (MAX_TOKENS). Réessayez ou réduisez le document.");
	}
	if (finishReason === "content_filter" || finishReason === "SAFETY") {
		throw new AiError("Réponse bloquée par les filtres de sécurité du modèle. Réessayez ou modifiez le document.");
	}
	throw new AiError(`Réponse IA vide${finishReason ? ` (raison : ${finishReason})` : ""}. Détails dans la console (Ctrl+Maj+I).`);
}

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
	let lastError: AiError | null = null;
	for (let attempt = 1; attempt <= 2; attempt++) {
		try {
			return await requestOnce(config, system, user);
		} catch (e) {
			if (!(e instanceof AiError)) throw e;
			lastError = e;
			if (e.message.includes("MAX_TOKENS") || e.message.includes("sécurité")) throw e;
		}
	}
	throw lastError ?? new AiError("Échec de l'appel IA.");
}
