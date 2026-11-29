function latin1(bytes: Uint8Array): string {
	const out: string[] = [];
	const chunkSize = 65536;
	for (let i = 0; i < bytes.length; i += chunkSize) {
		out.push(String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)) as any));
	}
	return out.join("");
}

function trimTrailingWhitespace(bytes: Uint8Array): Uint8Array {
	let end = bytes.length;
	while (end > 0 && (bytes[end - 1] === 0x0a || bytes[end - 1] === 0x0d || bytes[end - 1] === 0x20)) end--;
	return bytes.subarray(0, end);
}

async function tryInflate(chunk: Uint8Array): Promise<Uint8Array | null> {
	const DS = (globalThis as any).DecompressionStream;
	if (!DS) return null;
	chunk = trimTrailingWhitespace(chunk);
	for (const format of ["deflate", "deflate-raw"]) {
		try {
			const stream = new DS(format);
			const blob = new Blob([chunk as any]);
			const buf = await new Response(blob.stream().pipeThrough(stream)).arrayBuffer();
			if (buf.byteLength > 0) return new Uint8Array(buf);
		} catch {
			// try next format
		}
	}
	return null;
}

function decodePdfString(s: string): string {
	let out = "";
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if (c !== "\\") {
			out += c;
			continue;
		}
		const next = s[i + 1];
		if (next === undefined) break;
		if (next >= "0" && next <= "7") {
			let oct = "";
			let j = i + 1;
			while (j < s.length && oct.length < 3 && s[j] >= "0" && s[j] <= "7") {
				oct += s[j];
				j++;
			}
			out += String.fromCharCode(parseInt(oct, 8));
			i = j - 1;
		} else {
			const map: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" };
			out += map[next] ?? next;
			i++;
		}
	}
	return out;
}

function extractFromContent(content: string): string | null {
	const showOps =
		/\((?:\\.|[^\\()])*\)\s*(?:Tj|TJ|'|")|<\s*[0-9A-Fa-f\s]*?\s*>\s*(?:Tj|TJ)|\[(?:[^\]\\]|\\.)*?\]\s*TJ/g;
	const pieces: string[] = [];
	let found = false;
	for (const match of content.matchAll(showOps)) {
		found = true;
		const op = match[0];
		const parenRe = /\((?:\\.|[^\\()])*\)|<\s*[0-9A-Fa-f\s]*?\s*>/g;
		for (const strMatch of op.matchAll(parenRe)) {
			const token = strMatch[0];
			if (token.startsWith("(")) {
				pieces.push(decodePdfString(token.slice(1, -1)));
			} else {
				const hex = token.slice(1, -1).replace(/\s+/g, "");
				let decoded = "";
				if (hex.length % 2 === 0) {
					for (let i = 0; i < hex.length; i += 2) {
						const code = parseInt(hex.slice(i, i + 2), 16);
						if (code >= 32 || code === 10) decoded += String.fromCharCode(code);
					}
				}
				pieces.push(decoded);
			}
		}
		pieces.push(" ");
	}
	if (!found) return null;
	const text = pieces.join("").replace(/\s+/g, " ").trim();
	const letters = (text.match(/[A-Za-zÀ-ÿ]/g) || []).length;
	if (letters < 3) return null;
	return text;
}

export async function extractPdfText(data: ArrayBuffer): Promise<string> {
	try {
		const bytes = new Uint8Array(data);
		const raw = latin1(bytes);
		let out = "";
		let idx = 0;
		let guard = 0;
		while (guard++ < 5000) {
			const s = raw.indexOf("stream", idx);
			if (s === -1) break;
			let p = s + "stream".length;
			if (raw[p] === "\r") p++;
			if (raw[p] === "\n") p++;
			const e = raw.indexOf("endstream", p);
			if (e === -1) break;
			idx = e + "endstream".length;
			let text: string | null = null;
			const inflated = await tryInflate(bytes.subarray(p, e));
			if (inflated) {
				text = extractFromContent(latin1(inflated));
			}
			if (!text) {
				text = extractFromContent(raw.slice(p, e));
			}
			if (text) out += text + "\n";
			if (out.length > 20000) break;
		}
		return out.replace(/[ \t]+/g, " ").trim();
	} catch {
		return "";
	}
}
