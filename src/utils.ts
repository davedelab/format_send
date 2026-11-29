export function normalize(s: string): string {
	return s
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "");
}

export function sanitizeFilename(name: string): string {
	let result = name
		.replace(/[\u0000-\u001f\u007f]/g, " ")
		.replace(/[\\/:*?"<>|#^\[\]]/g, " ")
		.replace(/\s+/g, " ")
		.trim()
		.replace(/^[ .]+/, "")
		.replace(/[ .]+$/, "");
	if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(result)) {
		result = "_" + result;
	}
	if (!result) result = "Sans titre";
	return result.slice(0, 100).replace(/[ .]+$/, "");
}

const LEVEL_VARIANTS: Record<string, string[]> = {
	"2de": ["2nde", "seconde"],
	"1re": ["1ère", "1ere", "première", "premiere"],
	tale: ["terminale"],
};

function levelTokens(level: string): string[] {
	const tokens = new Set<string>([level]);
	const extra = LEVEL_VARIANTS[normalize(level)];
	if (extra) extra.forEach((v) => tokens.add(v));
	const digit = level.match(/^(\d+)[a-zà-ÿ]*$/i);
	if (digit) {
		tokens.add(`${digit[1]}e`);
		tokens.add(`${digit[1]}ème`);
		tokens.add(`${digit[1]}eme`);
	}
	return Array.from(tokens).filter(Boolean);
}

export function stripLevelTokens(text: string, levels: string[]): string {
	let result = text;
	for (const level of levels) {
		const l = level.trim();
		if (!l) continue;
		for (const token of levelTokens(l)) {
			const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			const re = new RegExp(`(^|[\\s\\-\u2013\u2014_:]+)${escaped}(?=$|[\\s\\-\u2013\u2014_:])`, "giu");
			result = result.replace(re, "$1");
		}
	}
	return result
		.replace(/^[\s\-\u2013\u2014_:]+/, "")
		.replace(/[\s\-\u2013\u2014_:]+$/, "")
		.replace(/\s{2,}/g, " ")
		.trim();
}

export function stripFrontmatter(content: string): string {
	if (!content.startsWith("---")) return content;
	const end = content.indexOf("\n---", 3);
	if (end === -1) return content;
	return content.slice(content.indexOf("\n", end + 1) + 1).replace(/^\s+/, "");
}

function escapeControlCharsInStrings(json: string): string {
	let out = "";
	let inString = false;
	for (let i = 0; i < json.length; i++) {
		const c = json[i];
		if (!inString) {
			if (c === '"') inString = true;
			out += c;
			continue;
		}
		if (c === "\\") {
			out += c + (json[i + 1] ?? "");
			i++;
			continue;
		}
		if (c === '"') {
			inString = false;
			out += c;
			continue;
		}
		if (c === "\n") {
			out += "\\n";
			continue;
		}
		if (c === "\r") {
			out += "\\r";
			continue;
		}
		if (c === "\t") {
			out += "\\t";
			continue;
		}
		out += c;
	}
	return out;
}

export function extractJson(text: string): any | null {
	const cleaned = text.replace(/```(?:json)?/gi, "");
	const start = cleaned.indexOf("{");
	const end = cleaned.lastIndexOf("}");
	if (start === -1 || end === -1 || end <= start) return null;
	const raw = cleaned.slice(start, end + 1);
	try {
		return JSON.parse(raw);
	} catch {
		try {
			return JSON.parse(escapeControlCharsInStrings(raw));
		} catch {
			return null;
		}
	}
}

export function matchLevel(path: string, levels: string[]): string | null {
	const segments = path.split("/").map((seg) => normalize(seg));
	for (const level of levels) {
		const nl = normalize(level.trim());
		if (!nl) continue;
		for (const seg of segments) {
			if (seg === nl || seg.startsWith(nl + " ") || seg.startsWith(nl + "-") || seg.includes(nl)) {
				return level.trim();
			}
		}
	}
	return null;
}

export function uniquePath(vault: any, path: string): string {
	if (!vault.getAbstractFileByPath(path)) return path;
	const dot = path.lastIndexOf(".");
	const base = dot > 0 ? path.slice(0, dot) : path;
	const ext = dot > 0 ? path.slice(dot) : "";
	for (let i = 2; i < 1000; i++) {
		const candidate = `${base} ${i}${ext}`;
		if (!vault.getAbstractFileByPath(candidate)) return candidate;
	}
	return `${base} ${Date.now()}${ext}`;
}
