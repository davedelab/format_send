import { MarkdownRenderer } from "obsidian";
import type { Component } from "obsidian";

const FALLBACK_CSS = `
:root {
  --background-primary: #ffffff;
  --background-secondary: #f5f6f8;
  --background-modifier-border: #dcdcdc;
  --text-normal: #1f1f1f;
  --text-muted: #6e6e6e;
  --text-faint: #999999;
  --text-accent: #4a6ee0;
  --text-on-accent: #ffffff;
  --bold-color: #1f1f1f;
  --italic-color: #1f1f1f;
  --h1-color: #1f1f1f;
  --h2-color: #1f1f1f;
  --h3-color: #1f1f1f;
  --h4-color: #1f1f1f;
  --inline-title-color: #1f1f1f;
  --link-color: #4a6ee0;
  --link-unresolved-color: #b08a3e;
  --link-external-color: #4a6ee0;
  --hr-color: #d5d5d5;
  --blockquote-border-color: #9a9a9a;
  --code-background: #f2f2f2;
  --code-normal: #1f1f1f;
  --checkbox-color: #4a6ee0;
  --checkbox-border-color: #999999;
  --table-header-background: #f2f3f5;
  --table-background: #ffffff;
  --table-border-color: #d5d5d5;
  --font-text-size: 11pt;
  --callout-info: #2892ee;
  --callout-question: #e0ac00;
  --callout-success: #00c199;
  --callout-note: #2892ee;
  --callout-example: #7852ee;
  --callout-warning: #e07000;
  --callout-default: #2892ee;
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
}
.markdown-preview-view a.internal-link {
  color: #1f1f1f;
  text-decoration: none;
}
.markdown-preview-view img {
  max-width: 100%;
}
`;

function collectAppCss(): string {
	const parts: string[] = [];
	for (const style of Array.from(document.querySelectorAll("style"))) {
		parts.push(style.textContent ?? "");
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
${FALLBACK_CSS}
@page { size: A4; }
</style>
</head>
<body>
<div class="markdown-preview-view markdown-rendered">${bodyHtml}</div>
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
		await inlineImages(container);

		const html = buildHtml(container.innerHTML, collectAppCss());
		const fs = require("fs");
		const os = require("os");
		const path = require("path");
		const tmpFile = path.join(os.tmpdir(), `prep-eleves-${Date.now()}.html`);
		fs.writeFileSync(tmpFile, html, "utf-8");

		const win = new BrowserWindow({ show: false });
		try {
			await win.loadFile(tmpFile);
			await new Promise((resolve) => setTimeout(resolve, 400));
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
