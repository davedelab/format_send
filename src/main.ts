import { Notice, Plugin, TFile } from "obsidian";
import { DEFAULT_SETTINGS, PrepElevesSettings, PrepElevesSettingTab, ApiProfile } from "./settings";
import { QueueProcessor } from "./queue";

export default class PrepElevesPlugin extends Plugin {
	settings: PrepElevesSettings;
	queue: QueueProcessor;

	async onload(): Promise<void> {
		await this.loadSettings();
		this.queue = new QueueProcessor(this);

		this.registerEvent(
			this.app.workspace.on("file-menu", (menu, file, source) => {
				if (!(file instanceof TFile)) return;
				if (source === this.settings.queueFolder) return;
				menu.addItem((item) =>
					item
						.setTitle("Préparer pour les élèves (IA)")
						.setIcon("graduation-cap")
						.setSection("prep-eleves")
						.onClick(async () => {
							try {
								await this.queue.enqueue(file);
							} catch (e) {
								new Notice(`Impossible d'ajouter à la file : ${e}`);
							}
						})
				);
			})
		);

		this.addCommand({
			id: "prep-eleves-active-file",
			name: "Préparer le fichier actif pour les élèves (IA)",
			checkCallback: (checking: boolean) => {
				const file = this.app.workspace.getActiveFile();
				if (!(file instanceof TFile)) return false;
				if (checking) return true;
				this.queue.enqueue(file);
				return true;
			},
		});

		this.addCommand({
			id: "prep-eleves-process-queue",
			name: "Traiter la file d'attente maintenant",
			callback: () => this.queue.processQueue(),
		});

		this.addCommand({
			id: "prep-eleves-retry-failed",
			name: "Retraiter les fichiers en échec de la file",
			callback: () => {
				this.queue.clearFailed();
				this.queue.processQueue();
			},
		});

		this.addRibbonIcon("graduation-cap", "Traiter la file d'attente (IA)", () => this.queue.processQueue());

		this.addSettingTab(new PrepElevesSettingTab(this.app, this));

		this.registerInterval(
			window.setInterval(() => this.queue.processQueue(), Math.max(5, this.settings.intervalSeconds) * 1000)
		);

		this.app.workspace.onLayoutReady(() => {
			setTimeout(() => this.queue.processQueue(), 3000);
		});
	}

	onunload(): void {}

	getActiveProfile(): ApiProfile {
		const profiles = this.settings.profiles;
		return profiles.find((p) => p.name === this.settings.activeProfile) ?? profiles[0];
	}

	async loadSettings(): Promise<void> {
		const data = (await this.loadData()) ?? {};
		this.settings = Object.assign({}, DEFAULT_SETTINGS, data);
		if (!Array.isArray(this.settings.profiles) || this.settings.profiles.length === 0) {
			const legacyUrl = (data as any).apiUrl as string | undefined;
			const legacy: ApiProfile = legacyUrl
				? { name: "Principal", url: legacyUrl, apiKey: (data as any).apiKey ?? "", model: (data as any).model ?? "" }
				: DEFAULT_SETTINGS.profiles[0];
			this.settings.profiles = [legacy];
			this.settings.activeProfile = legacy.name;
		}
		if (!this.settings.profiles.some((p) => p.name === this.settings.activeProfile)) {
			this.settings.activeProfile = this.settings.profiles[0].name;
		}
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
		this.queue.clearFailed();
	}
}
