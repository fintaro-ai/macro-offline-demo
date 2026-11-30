// Run against an existing demo build and a private BCLI Cloud Chromium session.
// The runner uses the public demo start options and the studio's own controls.
import { serveStaticBuild } from "./static-build.mjs";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const sharp = require("sharp");
const origin = new URL(process.argv[2]);
const output = resolve(process.argv[3]);
const session = JSON.parse(
	await readFile(process.env.BCLI_SESSION_FILE, "utf8"),
);
const presets = [
	"kira-editorial",
	"kira-sculptural",
	"kira-bento",
	"fintaro-workspace",
	"servas",
	"macro-original",
	"alpenblick",
	"donautal",
];
const browser = await chromium.connectOverCDP(session.cdp_url);
const context = await browser.newContext({
	locale: "de-AT",
	timezoneId: "Europe/Vienna",
});
await serveStaticBuild(context, origin, process.env.BCLI_STATIC_DIST);
const problems = [];
const flows = new Map();
let page;
let cdp;

async function useFlow(flow, hash) {
	const previous = flows.get(flow);
	if (previous) {
		({ page, cdp } = previous);
		await page.bringToFront();
		await route(hash);
		return;
	}
	page = await context.newPage();
	cdp = await context.newCDPSession(page);
	flows.set(flow, { page, cdp });
	page.on("pageerror", (e) =>
		problems.push({ type: "pageerror", detail: e.message }),
	);
	page.on("console", (message) => {
		if (message.type() === "error") {
			problems.push({
				type: "console-error",
				detail: message.text().slice(0, 400),
			});
		}
	});
	page.on("request", (r) => {
		const u = new URL(r.url());
		if (/^https?:$/.test(u.protocol) && u.origin !== origin.origin)
			problems.push({ type: "external-request", detail: u.origin });
	});
	page.setDefaultTimeout(45000);
	await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
	await device(false);
	await navigate(flow, hash);
}

async function navigate(flow, hash) {
	const url = new URL(origin);
	url.searchParams.set("demo-fast", "");
	url.searchParams.set("demo-locale", "de");
	url.searchParams.set("demo-start", flow);
	url.hash = hash;
	await page.goto(url.href, { waitUntil: "commit", timeout: 300000 });
}
async function route(hash) {
	await page.evaluate((value) => {
		location.hash = value;
	}, hash);
}
async function device(mobile) {
	await cdp.send("Emulation.setTouchEmulationEnabled", {
		enabled: mobile,
		...(mobile ? { maxTouchPoints: 5 } : {}),
	});
	const width = mobile ? 390 : 1440,
		height = mobile ? 844 : 900;
	await page.setViewportSize({ width, height });
	await cdp.send("Emulation.setDeviceMetricsOverride", {
		width,
		height,
		deviceScaleFactor: mobile ? 2 : 1,
		mobile,
		screenWidth: width,
		screenHeight: height,
	});
}
async function mode(label) {
	const radio = page
		.getByRole("radiogroup", { name: "Darstellung", exact: true })
		.getByRole("radio", { name: label, exact: true });
	await radio.focus();
	await page.keyboard.press("Space");
	await page.waitForFunction(
		(expected) => document.documentElement.dataset.themeLight === expected,
		String(label !== "Dunkel"),
	);
}
async function waitKit(id) {
	await page.waitForFunction(
		(expected) =>
			(document.documentElement.dataset.brandKit ?? "macro-original") ===
			expected,
		id,
	);
}
async function dismissNotification() {
	const close = page.getByRole("button", { name: "Nicht jetzt", exact: true });
	if (await close.first().isVisible()) await close.first().click();
}
async function capture(id, screen, marker, extra = {}) {
	await marker.first().waitFor({ state: "visible", timeout: 300000 });
	await waitKit(id);
	if (screen === "home" || screen === "handy") {
		await page.evaluate(() => window.__MACRO_DEMO__.idle(450, 8000));
		await page
			.locator("[data-soup-entity]:visible")
			.first()
			.waitFor({ timeout: 18000 });
	}
	if (screen === "home") {
		await page
			.locator("[data-home-today]")
			.getByText("Jour fixe Geschäftsführung", { exact: true })
			.first()
			.waitFor({ timeout: 45000 });
	}
	if (screen.startsWith("studio-")) {
		await page
			.getByText("Strategie 2027", { exact: true })
			.first()
			.waitFor({ timeout: 45000 });
	}
	await page.evaluate(() => document.fonts.ready);
	await dismissNotification();
	await page.mouse.move(0, 0);
	await page.waitForFunction(
		() => !document.querySelector("[data-tour-popover]"),
	);
	await page.waitForTimeout(350);
	const facts = await page.evaluate(() => {
		const h = document.documentElement,
			body = document.body.innerText;
		const shell = document.querySelector(".onboarding-flow");
		const action = shell?.querySelector("button.bg-ink");
		const rgb = (x) => (!x ? null : getComputedStyle(x).backgroundColor);
		const dangerContrast = Array.from(
			document.querySelectorAll("[data-board-mode]"),
			(board) => {
				const button = [...board.querySelectorAll("button")].find(
					(el) => el.innerText === "Löschen",
				);
				const canvas = document
					.createElement("canvas")
					.getContext("2d", { willReadFrequently: true });
				const paint = (color) => {
					canvas.fillStyle = color;
					canvas.fillRect(0, 0, 1, 1);
				};
				const luminance = () => {
					const values = [...canvas.getImageData(0, 0, 1, 1).data]
						.slice(0, 3)
						.map((v) => v / 255)
						.map((v) =>
							v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
						);
					return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
				};
				paint(getComputedStyle(board).backgroundColor);
				paint(getComputedStyle(button).backgroundColor);
				const background = luminance();
				paint(getComputedStyle(button).color);
				const foreground = luminance();
				const ratio =
					(Math.max(background, foreground) + 0.05) /
					(Math.min(background, foreground) + 0.05);
				return {
					mode: board.dataset.boardMode,
					ratio: Number(ratio.toFixed(2)),
				};
			},
		);
		return {
			dangerContrast,
			themeNames: [...document.querySelectorAll("button span.truncate")]
				.filter(
					(label) =>
						label.clientWidth &&
						/(?: · |Macro )(?:Hell|Dunkel)$/.test(label.innerText),
				)
				.map((label) => ({
					text: label.innerText,
					clipped: label.scrollWidth > label.clientWidth + 1,
					contentWidth: label.scrollWidth,
					availableWidth: label.clientWidth,
				})),
			feedRows: document.querySelectorAll("[role=grid] [data-soup-entity]")
				.length,
			kit: h.dataset.brandKit ?? "macro-original",
			light: h.dataset.themeLight,
			lang: h.lang,
			touch: matchMedia("(pointer: coarse)").matches,
			width: innerWidth,
			height: innerHeight,
			scrollWidth: h.scrollWidth,
			tour: !!document.querySelector("[data-tour-popover]"),
			heading: [...document.querySelectorAll("h1,h2")]
				.filter((x) => x.getBoundingClientRect().height > 0)
				.slice(0, 5)
				.map((x) => x.innerText),
			shell: rgb(shell),
			action: rgb(action),
			body,
		};
	});
	if (
		facts.lang !== "de" ||
		facts.scrollWidth > facts.width + 1 ||
		facts.tour ||
		facts.kit !== id
	)
		throw Error("Viewport, tour or kit: " + id + "/" + screen);
	if (
		/What should we work on\?|No activity yet|Unknown Channel|(?:^|\n)(?:Yesterday|Last 7 days)(?:\n|$)|Enable notifications|Continue with Google|Create your workspace|Colors and style for light mode/.test(
			facts.body,
		)
	)
		throw Error("English UI: " + id + "/" + screen);
	if (extra.primary && facts.action !== extra.primary)
		throw Error(
			"Unexpected action color " +
				id +
				"/" +
				screen +
				": " +
				facts.action +
				" expected " +
				extra.primary,
		);
	if (screen === "settings" && facts.themeNames.some((name) => name.clipped)) {
		if (process.env.REQUIRE_FULL_THEME_NAMES) {
			throw Error(
				"Farbschema-Beschriftung abgeschnitten: " +
					JSON.stringify(facts.themeNames),
			);
		}
		console.warn(
			"Farbschema-Beschriftung prüfen:",
			id,
			JSON.stringify(facts.themeNames),
		);
	}
	if (screen === "handy" && (!facts.touch || facts.width !== 390))
		throw Error("Phone layout missing");
	if (
		screen.startsWith("studio-") &&
		facts.light !== String(screen === "studio-hell")
	)
		throw Error("Appearance mismatch");
	const dir = join(output, id);
	await mkdir(dir, { recursive: true });
	const frame = await cdp.send("Page.captureScreenshot", {
		format: "png",
		fromSurface: true,
		captureBeyondViewport: false,
	});
	const png = Buffer.from(frame.data, "base64");
	await writeFile(join(dir, screen + ".png"), png);
	await sharp(png)
		.resize({ width: 360, withoutEnlargement: true })
		.jpeg({ quality: 84 })
		.toFile(join(dir, screen + "-klein.jpg"));
	const meta = await sharp(png).metadata();
	const mobile = screen === "handy";
	if (
		meta.width !== (mobile ? 780 : 1440) ||
		meta.height !== (mobile ? 1688 : 900)
	)
		throw Error("Screenshot dimensions: " + id + "/" + screen);
	const evidence = {
		screen,
		id,
		file: id + "/" + screen + ".png",
		pixelWidth: meta.width,
		pixelHeight: meta.height,
		sha256: createHash("sha256").update(png).digest("hex"),
		...facts,
	};
	await writeFile(
		join(output, "." + id + "-" + screen + ".json"),
		JSON.stringify(evidence),
	);
	console.log(id, screen, evidence.sha256.slice(0, 12), facts.action ?? "");
}
try {
	// Let a fresh user's signed-in workspace load its real favorites and feeds.
	await useFlow("signed-in", "/home");
	await page
		.locator("[data-soup-entity]:visible")
		.first()
		.waitFor({ timeout: 300000 });
	await page
		.getByText("Strategie 2027", { exact: true })
		.first()
		.waitFor({ timeout: 90000 });
	const scope = process.env.BRANDING_SCREENS || "all";
	for (const id of presets.filter(
		(x) => !process.env.BRANDS || process.env.BRANDS.split(",").includes(x),
	)) {
		const kit =
			id === "macro-original"
				? { name: "Original Macro" }
				: JSON.parse(
						await readFile(
							new URL("../presets/" + id + ".json", import.meta.url),
							"utf8",
						),
					);
		const primary = kit.themes
			? "rgb(" +
				kit.themes.light.primary
					.slice(1)
					.match(/../g)
					.map((x) => parseInt(x, 16))
					.join(", ") +
				")"
			: null;
		if (
			scope !== "desktop" &&
			new URL(page.url()).searchParams.get("demo-start") !== "signed-in"
		) {
			page = flows.get("signed-in").page;
			cdp = flows.get("signed-in").cdp;
			await page.bringToFront();
			await navigate("signed-in", "/branding-studio");
		} else {
			await useFlow("signed-in", "/branding-studio");
		}
		await page
			.getByRole("button", { name: "Markenvorlagen", exact: true })
			.click({ timeout: 180000 });
		await device(false);
		await page
			.getByRole("heading", {
				name: "Markenvorlagen",
				exact: true,
				level: 1,
			})
			.waitFor({ timeout: 300000 });
		await dismissNotification();
		if (
			((await page.locator("html").getAttribute("data-brand-kit")) ??
				"macro-original") !== id
		) {
			await page
				.getByRole("button", { name: kit.name + " anwenden", exact: true })
				.click();
		}
		await waitKit(id);
		if (scope === "settings") {
			await page
				.getByText(kit.name + " angewendet", { exact: true })
				.waitFor({ state: "hidden", timeout: 15000 });
			await route("/settings/appearance");
			await capture(
				id,
				"settings",
				page.getByText("Farbschema", { exact: true }),
			);
			continue;
		}
		if (scope !== "auth") {
			await page
				.getByRole("button", { name: "Komponenten", exact: true })
				.first()
				.click();
			await page
				.getByRole("heading", { name: "Komponenten", level: 1, exact: true })
				.waitFor();
			await mode("Hell");
			// A transient status message after applying a kit would cover the specimens.
			await page
				.getByText(kit.name + " angewendet", { exact: true })
				.waitFor({ state: "hidden", timeout: 15000 });
			await capture(
				id,
				"studio-hell",
				page.locator('[data-board-mode="light"]'),
			);
			await mode("Dunkel");
			await capture(
				id,
				"studio-dunkel",
				page.locator('[data-board-mode="dark"]'),
			);
			await mode("System");
			await route("/settings/appearance");
			await capture(
				id,
				"settings",
				page.getByText("Farbschema", { exact: true }),
			);
			await route("/home");
			await capture(
				id,
				"home",
				page.getByText("Woran möchten Sie arbeiten?", { exact: true }),
			);
			await device(true);
			await capture(
				id,
				"handy",
				page
					.locator(
						"[role=grid][aria-multiselectable=true]:not([aria-busy=true])",
					)
					.first(),
			);
			await device(false);
		}
		if (scope === "desktop") continue;
		await navigate("signed-out", "/login");
		await capture(
			id,
			"login",
			page.getByRole("button", { name: "Mit Google fortfahren", exact: true }),
			{ primary },
		);
		await navigate("onboarding", "/onboarding");
		await capture(
			id,
			"onboarding",
			page.getByRole("heading", {
				name: "Arbeitsbereich erstellen",
				exact: true,
			}),
			{ primary },
		);
	}
} finally {
	await mkdir(output, { recursive: true });
	await writeFile(
		join(output, ".browser-events.json"),
		JSON.stringify(problems),
	);
	console.log("Browser events:", JSON.stringify(problems).slice(0, 1800));
	await context.close();
	await browser.close();
}
