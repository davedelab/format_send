import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type PrepElevesPlugin from "./main";
import { callAi, AiError } from "./ai";

export interface ApiProfile {
	name: string;
	url: string;
	apiKey: string;
	model: string;
}

export interface PrepElevesSettings {
	profiles: ApiProfile[];
	activeProfile: string;
	queueFolder: string;
	outputRoot: string;
	splitByLevel: boolean;
	levels: string[];
	defaultLevel: string;
	extraInstructions: string;
	createPdf: boolean;
	annotateOriginal: boolean;
	copyInsteadOfMove: boolean;
	intervalSeconds: number;
}

export const API_PRESETS: Record<string, { url: string; model: string; label: string }> = {
	mistral: {
		url: "https://api.mistral.ai/v1/chat/completions",
		model: "mistral-small-latest",
		label: "Mistral AI",
	},
	google: {
		url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
		model: "gemini-2.5-flash",
		label: "Google AI Studio (Gemini)",
	},
	openrouter: {
		url: "https://openrouter.ai/api/v1/chat/completions",
		model: "openrouter/auto",
		label: "OpenRouter",
	},
	openai: {
		url: "https://api.openai.com/v1/chat/completions",
		model: "gpt-4o-mini",
		label: "OpenAI",
	},
	custom: { url: "", model: "", label: "Compatible OpenAI (autre)" },
};

export const DEFAULT_SETTINGS: PrepElevesSettings = {
	profiles: [
		{
			name: "Principal",
			url: API_PRESETS.mistral.url,
			apiKey: "",
			model: API_PRESETS.mistral.model,
		},
	],
	activeProfile: "Principal",
	queueFolder: "_À traiter (IA)",
	outputRoot: "Cours à distribuer",
	splitByLevel: true,
	levels: ["6e", "5e", "4e", "3e", "2de", "1re", "Tale"],
	defaultLevel: "",
	extraInstructions: "",
	createPdf: true,
	annotateOriginal: true,
	copyInsteadOfMove: true,
	intervalSeconds: 15,
};

export class PrepElevesSettingTab extends PluginSettingTab {
	plugin: PrepElevesPlugin;

	constructor(app: App, plugin: PrepElevesPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	private async testProfile(profile: ApiProfile): Promise<void> {
		if (!profile.apiKey) {
			new Notice(`✗ « ${profile.name} » : aucune clé API enregistrée pour ce profil.`, 8000);
			return;
		}
		if (!profile.url || !profile.model) {
			new Notice(`✗ « ${profile.name} » : URL ou modèle manquant.`, 8000);
			return;
		}
		new Notice(`Test de « ${profile.name} » en cours…`);
		try {
			const reply = await callAi(profile, "Tu es un assistant de test.", "Réponds uniquement : OK");
			new Notice(`✓ « ${profile.name} » fonctionne (${profile.model} → ${reply.trim().slice(0, 40)})`, 10000);
		} catch (e) {
			const message = e instanceof AiError ? e.message : String(e);
			console.error("Préparer pour les élèves : test de connexion échoué", profile.name, e);
			new Notice(`✗ « ${profile.name} » : ${message}`, 15000);
		}
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		const settings = this.plugin.settings;
		const active = this.plugin.getActiveProfile();
		if (!active) return;

		new Setting(containerEl).setName("Profils IA").setHeading();

		new Setting(containerEl)
			.setName("Profil actif")
			.setDesc("Profil utilisé pour traiter la file d'attente.")
			.addDropdown((drop) => {
				for (const profile of settings.profiles) drop.addOption(profile.name, profile.name);
				drop.setValue(settings.activeProfile).onChange(async (value) => {
					settings.activeProfile = value;
					await this.plugin.saveSettings();
					this.display();
				});
			})
			.addButton((btn) =>
				btn.setIcon("plus").setTooltip("Ajouter un profil").onClick(async () => {
					let i = settings.profiles.length + 1;
					while (settings.profiles.some((p) => p.name === `Profil ${i}`)) i++;
					settings.profiles.push({ name: `Profil ${i}`, url: "", apiKey: "", model: "" });
					settings.activeProfile = `Profil ${i}`;
					await this.plugin.saveSettings();
					this.display();
				})
			)
			.addButton((btn) =>
				btn.setIcon("trash").setTooltip("Supprimer ce profil").onClick(async () => {
					if (settings.profiles.length <= 1) return;
					settings.profiles = settings.profiles.filter((p) => p.name !== active.name);
					settings.activeProfile = settings.profiles[0].name;
					await this.plugin.saveSettings();
					this.display();
				})
			);

		new Setting(containerEl)
			.setName("État du profil actif")
			.setDesc(
				active.apiKey
					? `Clé API enregistrée (${active.apiKey.length} caractères). URL : ${active.url || "⚠ manquante"}`
					: "⚠ Aucune clé API enregistrée pour ce profil : saisissez-la ci-dessous."
			);

		new Setting(containerEl).setName("Profils enregistrés").setHeading();
		for (const profile of settings.profiles) {
			const status = profile.apiKey ? "clé enregistrée" : "⚠ sans clé";
			const isActive = profile.name === settings.activeProfile;
			const setting = new Setting(containerEl)
				.setName(profile.name + (isActive ? "  ·  ACTIF" : ""))
				.setDesc(`${status} · modèle : ${profile.model || "non défini"}`);
			setting.addButton((btn) =>
				btn.setButtonText("Tester").setTooltip("Envoie une requête minimale pour vérifier ce profil").onClick(() =>
					this.testProfile(profile)
				)
			);
			if (!isActive) {
				setting.addButton((btn) =>
					btn.setButtonText("Activer").onClick(async () => {
						settings.activeProfile = profile.name;
						await this.plugin.saveSettings();
						this.display();
					})
				);
			}
		}

		new Setting(containerEl)
			.setName("Sauvegarde de la configuration")
			.setDesc(
				"Les réglages (y compris les clés) sont stockés dans .obsidian/plugins/prep-eleves-ia/data.json. " +
					"Conservez ce fichier lors d'une réinstallation, ou utilisez Exporter/Importer."
			)
			.addButton((btn) =>
				btn.setButtonText("Exporter").onClick(() => {
					const blob = new Blob([JSON.stringify(this.plugin.settings, null, 2)], { type: "application/json" });
					const url = URL.createObjectURL(blob);
					const a = document.createElement("a");
					a.href = url;
					a.download = "prep-eleves-ia-reglages.json";
					a.click();
					setTimeout(() => URL.revokeObjectURL(url), 5000);
				})
			)
			.addButton((btn) =>
				btn.setButtonText("Importer").onClick(() => {
					const input = document.createElement("input");
					input.type = "file";
					input.accept = ".json,application/json";
					input.onchange = async () => {
						const file = input.files?.[0];
						if (!file) return;
						try {
							const data = JSON.parse(await file.text());
							Object.assign(this.plugin.settings, data);
							if (!Array.isArray(this.plugin.settings.profiles) || this.plugin.settings.profiles.length === 0) {
								this.plugin.settings.profiles = DEFAULT_SETTINGS.profiles.slice();
								this.plugin.settings.activeProfile = this.plugin.settings.profiles[0].name;
							}
							if (!this.plugin.settings.profiles.some((p) => p.name === this.plugin.settings.activeProfile)) {
								this.plugin.settings.activeProfile = this.plugin.settings.profiles[0].name;
							}
							await this.plugin.saveSettings();
							this.display();
							new Notice("Réglages importés avec succès.");
						} catch {
							new Notice("Fichier de réglages invalide.");
						}
					};
					input.click();
				})
			);

		new Setting(containerEl)
			.setName("Nom du profil")
			.addText((text) =>
				text.setValue(active.name).onChange(async (value) => {
					const newName = value.trim();
					if (!newName || (newName !== active.name && settings.profiles.some((p) => p.name === newName))) return;
					const wasActive = settings.activeProfile === active.name;
					active.name = newName;
					if (wasActive) settings.activeProfile = newName;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Préremplir avec un fournisseur")
			.setDesc("Remplit l'URL et le modèle du profil actif.")
			.addDropdown((drop) =>
				drop
					.addOptions(Object.fromEntries(Object.entries(API_PRESETS).map(([k, v]) => [k, v.label])))
					.setValue("custom")
					.onChange(async (value) => {
						const preset = API_PRESETS[value];
						if (preset) {
							active.url = preset.url;
							active.model = preset.model;
							await this.plugin.saveSettings();
							this.display();
						}
					})
			);

		new Setting(containerEl)
			.setName("URL de l'API")
			.setDesc("Endpoint chat/completions (format OpenAI).")
			.addText((text) =>
				text.setValue(active.url).onChange(async (value) => {
					active.url = value.trim();
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Clé API")
			.setDesc("Stockée localement dans la configuration du coffre Obsidian.")
			.addText((text) => {
				text.inputEl.type = "password";
				text.setPlaceholder(`clé API du profil « ${active.name} »`);
				text.setValue(active.apiKey).onChange(async (value) => {
					active.apiKey = value.trim();
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName("Modèle")
			.addText((text) =>
				text.setValue(active.model).onChange(async (value) => {
					active.model = value.trim();
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Test de connexion")
			.setDesc("Vérifie immédiatement ce profil avec une requête minimale.")
			.addButton((btn) =>
				btn.setButtonText("Tester maintenant").onClick(() => this.testProfile(active))
			);

		new Setting(containerEl).setName("Consignes de préparation").setHeading();

		new Setting(containerEl)
			.setName("Consignes supplémentaires")
			.setDesc(
				"Consignes ajoutées à l'IA lors de la création des versions élève (markdown). " +
					"Une par ligne, par ex. : conserver les légendes des images."
			)
			.addTextArea((text) => {
				text.inputEl.rows = 6;
				text.inputEl.cols = 50;
				text.setPlaceholder("Ex. : conserver les citations du texte support…\nUtiliser uniquement des listes à puces…");
				text.setValue(settings.extraInstructions).onChange(async (value) => {
					settings.extraInstructions = value;
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName("Convertir en PDF")
			.setDesc(
				"Après nettoyage, convertit chaque version élève en PDF (même nom, même dossier). " +
					"Le fichier md nettoyé est conservé à côté. Nécessite Obsidian sur ordinateur."
			)
			.addToggle((toggle) =>
				toggle.setValue(settings.createPdf).onChange(async (value) => {
					settings.createPdf = value;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl).setName("Dossiers").setHeading();

		new Setting(containerEl)
			.setName("File d'attente")
			.setDesc("Les fichiers placés ici via le clic droit sont traités automatiquement.")
			.addText((text) =>
				text.setValue(settings.queueFolder).onChange(async (value) => {
					settings.queueFolder = value.trim();
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Dossier racine de sortie")
			.setDesc("Les documents traités sont déposés ici (sous-dossier par niveau si activé).")
			.addText((text) =>
				text.setValue(settings.outputRoot).onChange(async (value) => {
					settings.outputRoot = value.trim();
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Un sous-dossier par niveau")
			.addToggle((toggle) =>
				toggle.setValue(settings.splitByLevel).onChange(async (value) => {
					settings.splitByLevel = value;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Niveaux de classe")
			.setDesc("Séparés par des virgules. Utilisés pour la détection et le nommage.")
			.addTextArea((text) =>
				text.setValue(settings.levels.join(", ")).onChange(async (value) => {
					settings.levels = value.split(",").map((l) => l.trim()).filter(Boolean);
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Niveau par défaut")
			.setDesc("Utilisé si le niveau ne peut pas être détecté (laisser vide pour déposer à la racine).")
			.addText((text) =>
				text.setValue(settings.defaultLevel).onChange(async (value) => {
					settings.defaultLevel = value.trim();
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl).setName("Traitement").setHeading();

		new Setting(containerEl)
			.setName("Annoter les fichiers markdown d'origine")
			.setDesc(
				"Ajoute à la fin de chaque md traité la mention du traitement et le lien vers la version élève créée. " +
					"L'original est toujours conservé (une copie part en file d'attente)."
			)
			.addToggle((toggle) =>
				toggle.setValue(settings.annotateOriginal).onChange(async (value) => {
					settings.annotateOriginal = value;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Conserver les autres originaux (PDF…)")
			.setDesc("Si activé, les fichiers non-markdown sont copiés dans la file d'attente au lieu d'être déplacés.")
			.addToggle((toggle) =>
				toggle.setValue(settings.copyInsteadOfMove).onChange(async (value) => {
					settings.copyInsteadOfMove = value;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Intervalle de traitement (secondes)")
			.setDesc("Fréquence de vérification de la file d'attente.")
			.addText((text) =>
				text.setValue(String(settings.intervalSeconds)).onChange(async (value) => {
					const n = parseInt(value, 10);
					if (!isNaN(n) && n >= 5) {
						settings.intervalSeconds = n;
						await this.plugin.saveSettings();
					}
				})
			);
	}
}
