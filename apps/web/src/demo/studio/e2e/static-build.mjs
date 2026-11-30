// Serve the immutable Vite output to a private BCLI context directly over CDP.
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
const types = {
	".html": "text/html",
	".js": "text/javascript",
	".css": "text/css",
	".wasm": "application/wasm",
	".json": "application/json",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".webp": "image/webp",
	".woff2": "font/woff2",
	".woff": "font/woff",
	".ico": "image/x-icon",
	".pdf": "application/pdf",
	".mp4": "video/mp4",
	".webm": "video/webm",
};
export async function serveStaticBuild(context, url, directory) {
	if (!directory) return;
	const root = resolve(directory);
	await context.route(url.origin + "/**", async (route) => {
		const request = route.request();
		const path = decodeURIComponent(new URL(request.url()).pathname)
			.replace(/^\/app\//, "/")
			.replace(/^\/$/, "/index.html");
		const file = resolve(root, "." + path);
		if (request.method() !== "GET" || !file.startsWith(root + sep)) {
			await route.abort();
			return;
		}
		try {
			const body = await readFile(file);
			await route.fulfill({
				body,
				contentType: types[extname(file)] || "application/octet-stream",
			});
		} catch {
			await route
				.fulfill({ status: 404, body: "Missing static asset" })
				.catch(() => {});
		}
	});
}
