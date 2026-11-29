import { App, Notice, TFile, TFolder } from "obsidian";
import type PrepElevesPlugin from "./main";
import { callAi, AiError } from "./ai";
import {
	buildMarkdownSystemPrompt,
	markdownUserPrompt,
	PDF_SYSTEM_PROMPT,
	pdfUserPrompt,
} from "./prompts";
import { extractPdfText } from "./pdf";
import { markdownToPdfBuffer } from "./pdf-export";
import { extractJson, matchLevel, normalize, sanitizeFilename, stripFrontmatter, stripLevelTokens, uniquePath } from "./utils";

const ORIGINAL_MARKER_RE = /^<!-- prep-eleves-original:(.*?) -->\n?/;
const DEAD_RETRY_MS = 5 * 60 * 1000;

export interface QueueStats {
	pending: number;
	failed: number;
	folderFound: boolean;
	lastError: string | null;
}

export class QueueProcessor {
	private app: App;
	private plugin: PrepElevesPlugin;
	private processing = false;
	private deadFiles = new Map<string, number>();
	private lastError: string | null = null;

	constructor(plugin: PrepElevesPlugin) {
		this.plugin = plugin;
		this.app = plugin.app;
	}

	get queueFolder(): string {
		return this.plugin.settings.queueFolder;
	}

	async enqueue(file: TFile): Promise<void> {
		const queue = this.plugin.settings.queueFolder;
		await ensureFolder(this.app, queue);
		const target = uniquePath(this.app.vault, `${queue}/${file.name}`);
		const isMd = file.extension === "md";
		const keepOriginal = isMd || this.plugin.settings.copyInsteadOfMove;
		if (keepOriginal) {
			if (isMd) {
				const raw = await this.app.vault.read(file);
				await this.app.vault.create(target, `<!-- prep-eleves-original:${file.path} -->\n${raw}`);
			} else {
				const data = await this.app.vault.readBinary(file);
				await this.app.vault.createBinary(target, data);
			}
		} else {
			await this.app.fileManager.renameFile(file, target);
		}
		this.deadFiles.delete(target);
		this.lastError = null;
		new Notice(`« ${file.name} » ajouté à la file d'attente. Il sera traité en arrière-plan.`);
		setTimeout(() => this.processQueue(), 2000);
	}

	clearFailed(): void {
		this.deadFiles.clear();
		this.lastError = null;
	}

	stats(): QueueStats {
		const folder = this.app.vault.getAbstractFileByPath(this.queueFolder);
		if (!(folder instanceof TFolder)) {
			return { pending: 0, failed: 0, folderFound: false, lastError: this.lastError };
		}
		let pending = 0;
		let failed = 0;
		for (const child of folder.children) {
			if (!(child instanceof TFile)) continue;
			const deadAt = this.deadFiles.get(child.path);
			if (deadAt !== undefined && Date.now() - deadAt < DEAD_RETRY_MS) failed++;
			else pending++;
		}
		return { pending, failed, folderFound: true, lastError: this.lastError };
	}

	async processQueue(): Promise<void> {
		if (this.processing) return;
		const folder = this.app.vault.getAbstractFileByPath(this.queueFolder);
		if (!(folder instanceof TFolder)) return;
		const files = folder.children
			.filter(
				(f): f is TFile =>
					f instanceof TFile &&
					(this.deadFiles.get(f.path) === undefined || Date.now() - (this.deadFiles.get(f.path) as number) >= DEAD_RETRY_MS)
			)
			.sort((a, b) => a.stat.ctime - b.stat.ctime);
		if (files.length === 0) return;

		this.processing = true;
		const file = files[0];
		try {
			await this.processFile(file);
			this.deadFiles.delete(file.path);
			this.lastError = null;
		} catch (e) {
			const message = e instanceof AiError ? e.message : String(e);
			this.lastError = `${file.name} : ${message}`;
			console.error("Préparer pour les élèves : échec de traitement", file.path, e);
			new Notice(`Préparation IA échouée pour « ${file.name} » : ${message} (nouvel essai dans 5 min)`, 10000);
			this.deadFiles.set(file.path, Date.now());
		} finally {
			this.processing = false;
		}
	}

	private async processFile(file: TFile): Promise<void> {
		if (file.extension === "md") {
			await this.processMarkdown(file);
		} else if (file.extension === "pdf") {
			await this.processPdf(file);
		} else {
			await this.moveUnchanged(file);
		}
	}

	private resolveLevel(aiLevel: string, originalPath: string, hintText = ""): string | null {
		const { levels, defaultLevel } = this.plugin.settings;
		if (aiLevel) {
			const match = levels.find((l) => normalize(l) === normalize(aiLevel));
			if (match) return match;
		}
		const fromHint = hintText ? matchLevel(hintText, levels) : null;
		if (fromHint) return fromHint;
		const fromPath = matchLevel(originalPath, levels);
		if (fromPath) return fromPath;
		return defaultLevel.trim() || null;
	}

	private async destinationFolder(originalPath: string, level: string | null): Promise<string> {
		const parts = [this.plugin.settings.outputRoot];
		if (this.plugin.settings.splitByLevel && level) parts.push(sanitizeFilename(level));
		const path = parts.filter(Boolean).join("/");
		await ensureFolder(this.app, path);
		return path;
	}

	private async processMarkdown(file: TFile): Promise<void> {
		let raw = await this.app.vault.read(file);
		let originalPath: string | null = null;
		const markerMatch = raw.match(ORIGINAL_MARKER_RE);
		if (markerMatch) {
			originalPath = markerMatch[1];
			raw = raw.slice(markerMatch[0].length);
		}

		const response = await callAi(
			this.plugin.getActiveProfile(),
			buildMarkdownSystemPrompt(this.plugin.settings.extraInstructions),
			markdownUserPrompt(file.name, raw.slice(0, 30000), this.plugin.settings.levels)
		);
		const parsed = extractJson(response);
		if (!parsed || typeof parsed.contenu !== "string") {
			throw new AiError("L'IA n'a pas renvoyé de contenu exploitable.");
		}
		const content = stripFrontmatter(parsed.contenu);
		if (!content.trim()) {
			throw new AiError("L'IA a renvoyé un contenu vide : le fichier n'a pas été créé. Relancez le traitement.");
		}
		const aiTitle = String(parsed.titre ?? "");
		const level = this.resolveLevel(String(parsed.niveau ?? ""), originalPath ?? file.path, aiTitle);
		const cleanedTitle = stripLevelTokens(aiTitle || file.basename, this.plugin.settings.levels);
		const title = sanitizeFilename(cleanedTitle) || file.basename;
		const name = `${level ? `${level} - ` : ""}${title}.md`;
		const folder = await this.destinationFolder(originalPath ?? file.path, level);
		const target = uniquePath(this.app.vault, `${folder}/${name}`);
		await this.app.vault.create(target, content);

		let pdfPath: string | null = null;
		if (this.plugin.settings.createPdf) {
			try {
				const pdfData = await markdownToPdfBuffer(this.app, this.plugin, content, target);
				const pdfTarget = uniquePath(this.app.vault, target.replace(/\.md$/, ".pdf"));
				await this.app.vault.createBinary(pdfTarget, pdfData);
				pdfPath = pdfTarget;
			} catch (e) {
				console.error("Préparer pour les élèves : conversion PDF échouée", e);
				new Notice(`Version élève créée, mais conversion PDF impossible : ${e}`, 10000);
			}
		}

		if (originalPath && this.plugin.settings.annotateOriginal) {
			const original = this.app.vault.getAbstractFileByPath(originalPath);
			if (original instanceof TFile) {
				await this.annotateOriginal(original, target, pdfPath);
				await this.app.vault.delete(file);
				new Notice(`Version élève prête : ${target}${pdfPath ? " + PDF" : ""} (original annoté)`);
				return;
			}
		}
		await this.app.vault.delete(file);
		new Notice(`Document élève prêt : ${target}${pdfPath ? " + PDF" : ""}`);
	}

	private async annotateOriginal(original: TFile, studentPath: string, pdfPath: string | null): Promise<void> {
		const content = await this.app.vault.read(original);
		const now = new Date();
		const date =
			now.toLocaleDateString("fr-FR") + " à " + now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
		const link = studentPath.replace(/\.md$/, "");
		let line = `> Version élève générée le ${date} : [[${link}]]`;
		if (pdfPath) line += ` (PDF : [[${pdfPath.replace(/\.pdf$/, "")}]])`;
		const block = `\n\n---\n\n> [!info]- Préparé pour les élèves (IA)\n${line}\n`;
		await this.app.vault.modify(original, content + block);
	}

	private async processPdf(file: TFile): Promise<void> {
		const data = await this.app.vault.readBinary(file);
		const text = await extractPdfText(data);
		const response = await callAi(
			this.plugin.getActiveProfile(),
			PDF_SYSTEM_PROMPT,
			pdfUserPrompt(file.name, text, this.plugin.settings.levels)
		);
		const parsed = extractJson(response);
		const level = this.resolveLevel(String(parsed?.niveau ?? ""), file.path);
		const base = stripLevelTokens(file.basename, this.plugin.settings.levels) || file.basename;
		const name = `${level ? `${level} - ` : ""}${sanitizeFilename(base)}.pdf`;
		const folder = await this.destinationFolder(file.path, level);
		const target = uniquePath(this.app.vault, `${folder}/${name}`);
		await this.app.fileManager.renameFile(file, target);
		new Notice(`PDF renommé et déplacé : ${target}`);
	}

	private async moveUnchanged(file: TFile): Promise<void> {
		const level = this.resolveLevel("", file.path);
		const folder = await this.destinationFolder(file.path, level);
		const target = uniquePath(this.app.vault, `${folder}/${file.name}`);
		await this.app.fileManager.renameFile(file, target);
		new Notice(`Fichier déplacé : ${target}`);
	}
}

export async function ensureFolder(app: App, path: string): Promise<void> {
	const parts = path.split("/").filter(Boolean);
	let current = "";
	for (const part of parts) {
		current = current ? `${current}/${part}` : part;
		const existing = app.vault.getAbstractFileByPath(current);
		if (existing instanceof TFolder) continue;
		if (existing) throw new Error(`Un fichier occupe déjà le chemin de dossier « ${current} ».`);
		try {
			await app.vault.createFolder(current);
		} catch {
			// déjà créé entre-temps
		}
	}
}
