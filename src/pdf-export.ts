import { MarkdownRenderer } from "obsidian";
import type { Component } from "obsidian";

const PRINT_CSS = `
:root {
  --background-primary: #ffffff;
  --background-secondary: #f5f6f8;
  --background-modifier-border: #dcdcdc;
  --text-normal: #1f1f1f;
  --text-muted: #6e6e6e;
  --text-faint: #999999;
  --text-accent: #2f6fd0;
  --text-on-accent: #ffffff;
  --bold-color: #111111;
  --italic-color: #1f1f1f;
  --h1-color: #1a3c6e;
  --h2-color: #2f6fd0;
  --h3-color: #1f1f1f;
  --h4-color: #1f1f1f;
  --inline-title-color: #1a3c6e;
  --link-color: #2f6fd0;
  --link-unresolved-color: #b08a3e;
  --link-external-color: #2f6fd0;
  --hr-color: #d5d5d5;
  --blockquote-border-color: #9a9a9a;
  --code-background: #f3f3f3;
  --code-normal: #1f1f1f;
  --checkbox-color: #2f6fd0;
  --checkbox-border-color: #999999;
  --table-header-background: #eef2f8;
  --table-background: #ffffff;
  --table-border-color: #cfd6df;
  --font-text-size: 11pt;
  --callout-info: 40, 146, 238;
  --callout-note: 40, 146, 238;
  --callout-question: 224, 160, 20;
  --callout-help: 224, 160, 20;
  --callout-success: 0, 175, 140;
  --callout-check: 0, 175, 140;
  --callout-example: 120, 82, 238;
  --callout-warning: 224, 112, 0;
  --callout-danger: 214, 61, 46;
  --callout-error: 214, 61, 46;
  --callout-quote: 158, 158, 158;
  --callout-default: 40, 146, 238;
  --callout-color: 40, 146, 238;
}
body {
  margin: 0;
  background: #ffffff;
  color: #1f1f1f;
  font-family: -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}
.markdown-preview-view {
  padding: 0;
  margin: 0;
  max-width: 100%;
  background: #ffffff;
  color: #1f1f1f;
  font-size: 11pt;
  line-height: 1.55;
}
.markdown-preview-view h1 {
  font-size: 19pt;
  color: #1a3c6e;
  border-bottom: 2px solid #2f6fd0;
  padding-bottom: 6px;
  margin: 0 0 14px 0;
  break-after: avoid;
}
.markdown-preview-view h2 {
  font-size: 15pt;
  color: #2f6fd0;
  margin: 20px 0 8px 0;
  break-after: avoid;
}
.markdown-preview-view h3 {
  font-size: 12.5pt;
  color: #1f1f1f;
  margin: 16px 0 6px 0;
  break-after: avoid;
}
.markdown-preview-view h4, .markdown-preview-view h5, .markdown-preview-view h6 {
  font-size: 11.5pt;
  margin: 12px 0 4px 0;
  break-after: avoid;
}
.markdown-preview-view p { margin: 6px 0; }
.markdown-preview-view ul, .markdown-preview-view ol { margin: 6px 0; padding-left: 26px; }
.markdown-preview-view li { margin: 3px 0; }
.markdown-preview-view strong { color: #111111; font-weight: 700; }
.markdown-preview-view em { color: #1f1f1f; }
.markdown-preview-view a { color: #2f6fd0; text-decoration: none; }
.markdown-preview-view a.internal-link { color: #1f1f1f; text-decoration: none; }
.markdown-preview-view img { max-width: 100%; }
.markdown-preview-view hr { border: none; border-top: 1px solid #d5d5d5; margin: 18px 0; }
.markdown-preview-view blockquote {
  border-left: 3px solid #9a9a9a;
  padding: 2px 0 2px 14px;
  margin: 10px 0;
  color: #444444;
}
.markdown-preview-view code {
  background: #f3f3f3;
  color: #1f1f1f;
  padding: 1px 5px;
  border-radius: 3px;
  font-size: 10pt;
}
.markdown-preview-view pre {
  background: #f6f6f6;
  border: 1px solid #e2e2e2;
  border-radius: 6px;
  padding: 10px 12px;
}
.markdown-preview-view table {
  border-collapse: collapse;
  width: 100%;
  margin: 12px 0;
  font-size: 10.5pt;
}
.markdown-preview-view th {
  background: #eef2f8;
  color: #1a3c6e;
  font-weight: 700;
}
.markdown-preview-view th, .markdown-preview-view td {
  border: 1px solid #cfd6df;
  padding: 6px 9px;
  text-align: left;
}
.markdown-preview-view input[type="checkbox"] { margin-right: 6px; }
.markdown-preview-view .callout {
  --callout-color: var(--callout-info);
  border-radius: 8px;
  border-left: 4px solid rgb(var(--callout-color));
  background: rgba(var(--callout-color), 0.07);
  padding: 10px 14px;
  margin: 14px 0;
  break-inside: avoid;
}
.markdown-preview-view .callout-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-weight: 700;
  color: rgb(var(--callout-color));
}
.markdown-preview-view .callout-icon {
  width: 16px;
  height: 16px;
  background-color: rgb(var(--callout-color));
  flex-shrink: 0;
}
.markdown-preview-view .callout-content { padding-top: 4px; }
.markdown-preview-view .callout-content p:first-child { margin-top: 0; }
.markdown-preview-view .callout-content p:last-child { margin-bottom: 0; }
.markdown-preview-view .callout .callout {
  margin: 10px 0 4px 0;
}
`;

function collectAppCss(): string {
	const parts: string[] = [];
	for (const sheet of Array.from(document.styleSheets)) {
		try {
			for (const rule of Array.from(sheet.cssRules)) {
				if ((rule as any).media && /print/i.test((rule as any).media.mediaText)) {
					continue;
				}
				parts.push(rule.cssText);
			}
		} catch {
			// feuille de style cross-origin : ignorée
		}
	}
	return parts.join("\n");
}

async function inlineImages(container: HTMLElement): Promise<void> {
	for (const img of Array.from(container.querySelectorAll("img"))) {
		const src = img.getAttribute("src") ?? "";
		if (!src || src.startsWith("data:")) continue;
		try {
			const res = await fetch(src);
			const blob = await res.blob();
			if (blob.size > 8 * 1024 * 1024) {
				img.remove();
				continue;
			}
			const dataUrl = await new Promise<string>((resolve, reject) => {
				const reader = new FileReader();
				reader.onload = () => resolve(reader.result as string);
				reader.onerror = reject;
				reader.readAsDataURL(blob);
			});
			img.setAttribute("src", dataUrl);
		} catch {
			img.remove();
		}
	}
}

function buildHtml(bodyHtml: string, appCss: string): string {
	return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
${appCss}
${PRINT_CSS}
@page { size: A4; }
</style>
</head>
<body>
<div class="print markdown-preview-view markdown-rendered">${bodyHtml}</div>
</body>
</html>`;
}

function getRemote(): any {
	try {
		return require("@electron/remote");
	} catch {
		const electron = (window as any).electron ?? (globalThis as any).electron;
		if (electron?.remote) return electron.remote;
		throw new Error("Electron inaccessible (@electron/remote indisponible) : la conversion PDF nécessite Obsidian pour ordinateur.");
	}
}

export async function markdownToPdfBuffer(
	app: any,
	component: Component,
	markdown: string,
	sourcePath: string
): Promise<ArrayBuffer> {
	const remote = getRemote();
	const BrowserWindow = remote.BrowserWindow;

	const container = document.body.createDiv();
	container.addClass("markdown-preview-view", "markdown-rendered");
	container.style.position = "absolute";
	container.style.left = "-10000px";
	container.style.width = "800px";
	document.body.appendChild(container);

	try {
		const renderer = (MarkdownRenderer as any).render ?? (MarkdownRenderer as any).renderMarkdown;
		if (renderer.length >= 5) {
			await renderer.call(MarkdownRenderer, app, markdown, container, sourcePath, component);
		} else {
			await renderer.call(MarkdownRenderer, markdown, container, sourcePath, component);
		}
		for (const callout of Array.from(container.querySelectorAll(".callout.is-collapsed"))) {
			callout.removeClass("is-collapsed");
		}
		await inlineImages(container);

		const html = buildHtml(container.innerHTML, collectAppCss());
		const fs = require("fs");
		const os = require("os");
		const path = require("path");
		const tmpFile = path.join(os.tmpdir(), `prep-eleves-${Date.now()}.html`);
		fs.writeFileSync(tmpFile, html, "utf-8");

		const win = new BrowserWindow({ show: false, width: 1240, height: 1754 });
		try {
			await win.loadFile(tmpFile);
			await new Promise((resolve) => setTimeout(resolve, 400));
			try {
				const textLength: number = await win.webContents.executeJavaScript("document.body.innerText.length");
				if (!textLength) {
					console.error("Préparer pour les élèves : la page à imprimer est vide (contenu ou CSS en cause)");
				}
			} catch {
				// vérification indicative uniquement
			}
			let data: Buffer;
			try {
				data = await win.webContents.printToPDF({
					printBackground: true,
					pageSize: "A4",
					preferCSSPageSize: false,
					margins: { top: 0.6, bottom: 0.6, left: 0.55, right: 0.55 },
				});
			} catch {
				data = await win.webContents.printToPDF({ printBackground: true, pageSize: "A4" });
			}
			const buf: Buffer = data;
			return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
		} finally {
			win.destroy();
			try {
				fs.unlinkSync(tmpFile);
			} catch {
				// nettoyage best-effort
			}
		}
	} finally {
		container.remove();
	}
}
