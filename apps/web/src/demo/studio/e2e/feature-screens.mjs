// Capture a selection of real, seeded product views in an isolated BCLI context.
// Only the public demo readback supplies row IDs; all navigation and searches
// happen through the application. The HTML and the world's tables are untouched.
import { serveStaticBuild } from "./static-build.mjs";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
const require = createRequire(import.meta.url),
	{ chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.argv[2]),
	output = resolve(process.argv[3]);
const browser = await chromium.connectOverCDP(
	JSON.parse(await readFile(process.env.BCLI_SESSION_FILE, "utf8")).cdp_url,
);
const ctx = await browser.newContext({
	viewport: { width: 1440, height: 900 },
	locale: "de-AT",
	timezoneId: "Europe/Vienna",
	colorScheme: "light",
	reducedMotion: "reduce",
});
await serveStaticBuild(ctx, base, process.env.BCLI_STATIC_DIST);
const page = await ctx.newPage(),
	evidence = [],
	errors = [];
const cdp = await ctx.newCDPSession(page);
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(10000);
const pick = (arr, match) => arr?.find(match) ?? arr?.[0];
async function route(target) {
	await page.evaluate((h) => {
		location.hash = h;
	}, target);
	await page.waitForTimeout(400);
	await page.evaluate(() => window.__MACRO_DEMO__.idle(300, 8000));
}
async function photo(name, loc, detail) {
	await loc.first().waitFor({ state: "visible", timeout: 45000 });
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await page.waitForTimeout(450);
	const png = Buffer.from(
		(
			await cdp.send("Page.captureScreenshot", {
				format: "png",
				fromSurface: true,
				captureBeyondViewport: false,
			})
		).data,
		"base64",
	);
	await writeFile(join(output, name + ".png"), png);
	if (
		process.env.REQUIRE_GERMAN_CRM &&
		["crm", "firma", "kontakte", "kontakt"].includes(name)
	) {
		const visible = await page.locator("body").innerText();
		for (const english of [
			"Last interacted",
			"Your own collections of companies",
			"Bring your customers to",
			"Import customers",
			"Import companies and contacts from HubSpot",
		]) {
			if (visible.includes(english))
				throw Error("CRM-Oberfläche noch auf Englisch: " + english);
		}
	}
	const facts = await page.evaluate(() => ({
		hash: location.hash,
		lang: document.documentElement.lang,
		heading: [...document.querySelectorAll("h1,h2")]
			.filter((e) => e.getBoundingClientRect().height > 0)
			.map((e) => e.innerText)
			.slice(-10),
		body: document.body.innerText.split("\n").slice(-100),
	}));
	evidence.push({
		name,
		detail,
		sha256: createHash("sha256").update(png).digest("hex"),
		...facts,
	});
	console.log(name, facts.hash, facts.heading.join(" · ").slice(-160));
}
async function attempt(name, work) {
	const only = process.env.FEATURES?.split(",");
	if (only && !only.includes(name)) return;
	try {
		await work();
	} catch (e) {
		evidence.push({
			name,
			error: e.message.split("\n").slice(0, 4).join(" "),
			route: page.url(),
			visibleText: (
				await page
					.locator("body")
					.innerText()
					.catch(() => "")
			)
				.split("\n")
				.slice(-32),
		});
		console.log(name, "unavailable", e.message.slice(0, 150));
	}
	await writeFile(
		join(output, ".screen-evidence.json"),
		JSON.stringify({ evidence, errors }, null, 2),
	);
}
try {
	await mkdir(output, { recursive: true });
	await page.goto(
		new URL("?demo-locale=de&demo-fast&demo-start=signed-in#/home", base).href,
		{ waitUntil: "commit", timeout: 180000 },
	);
	await page
		.getByText("Woran möchten Sie arbeiten?", { exact: true })
		.first()
		.waitFor({ timeout: 300000 });
	const no = page.getByRole("button", { name: "Nicht jetzt", exact: true });
	if (await no.first().isVisible()) await no.first().click();
	const tables = await page.evaluate(async () => {
		const d = window.__MACRO_DEMO__;
		await d.ready;
		const result = {};
		for (const [key, rows] of Object.entries(d.store.world.tables))
			result[key] = Object.values(rows).map((x) => ({
				id: x.id,
				name: x.name || x.title || x.displayName || x.subject,
				threadId: x.threadId,
				active: x.active,
			}));
		return result;
	});
	const row = (table, matcher) =>
		pick(tables[table], (r) => matcher?.test(String(r.name)));
	await attempt("e-mail", async () => {
		const m = row("email_messages", /Flottenmodul|Angebot|Donautal/);
		if (!m?.threadId)
			throw Error("Kein synthetischer Nachrichtenfaden in diesem Build");
		await route("/mail/" + m.threadId);
		await photo("e-mail", page.getByText(m.name, { exact: false }), m.name);
	});
	await attempt("kanal", async () => {
		const c = row("comms_channels", /^allgemein$/i);
		if (!c?.id) throw Error("Keine Kanaldaten");
		await route("/channels/" + c.id);
		await photo(
			"kanal",
			page
				.getByText(/Die Weihnachtsfeier findet|Bäckerei Steinbauer steigt/)
				.first(),
			c.name,
		);
	});
	await attempt("aufgaben", async () => {
		await route("/tasks");
		const all = page.getByText("Alle Aufgaben", { exact: true });
		if (await all.first().isVisible()) await all.first().click();
		const marker = page.locator("[role=row]:visible").filter({
			hasText: /Release|ISO|Donautal|Ticket|Kunden|Vertrieb|Audit|Flotten/i,
		});
		await photo("aufgaben", marker, "Aufgabenliste");
	});
	await attempt("projekte", async () => {
		const r = row("tpd_initiatives", /Release|ISO/);
		if (!r?.id) throw Error("Keine Projektdaten");
		await route("/tasks/projects/" + r.id + "/tasks");
		await photo(
			"projekte",
			page
				.locator("[role=row]:visible")
				.filter({ hasText: /Audit-Log-Export|Offline-Hinweis|Techniker-App/ }),
			"Aufgaben des Projekts " + r.name,
		);
	});
	await attempt("projektuebersicht", async () => {
		const project = row("tpd_initiatives", /Release/);
		await route("/tasks/projects/" + project.id + "/overview");
		await photo(
			"projektuebersicht",
			page.getByText(/bringt den Offline-Modus der Techniker-App/),
			"Projektbeschreibung mit Ziel, Meilensteinen und Risiken",
		);
	});
	await attempt("kalender", async () => {
		await route("/calendar/week");
		await photo(
			"kalender",
			page
				.locator(".calendar-event-title:visible")
				.filter({ hasText: /Jour fixe|Abstimmung Gap|Sprint-Review/ }),
			"Kalenderwoche",
		);
	});
	async function crmRecord(kind, name) {
		await route("/companies");
		if (kind === "contact") {
			await page.getByText("Personen", { exact: true }).first().click();
		}
		const record = page.getByText(name, { exact: true }).first();
		await record.waitFor({ state: "attached", timeout: 30000 });
		await record.scrollIntoViewIfNeeded();
		return record;
	}
	for (const [kind, name, listName, detailName] of [
		["company", "Donautal Logistik AG", "crm", "firma"],
		["contact", "Markus Ebner", "kontakte", "kontakt"],
	]) {
		await attempt(listName, async () => {
			const row = await crmRecord(kind, name);
			await photo(listName, row, "Listenansicht mit " + name);
		});
		await attempt(detailName, async () => {
			const row = await crmRecord(kind, name);
			await row.first().click();
			await page.waitForFunction(
				(type) => location.hash.includes("/companies/" + type + "/"),
				kind,
			);
			await page.evaluate(() => window.__MACRO_DEMO__.idle(450, 8000));
			await photo(
				detailName,
				page.getByText(name, { exact: true }).last(),
				"Detailansicht von " + name,
			);
		});
	}
	await attempt("drive", async () => {
		await route("/drive");
		await photo(
			"drive",
			page.getByText("Mein Drive", { exact: true }),
			"Dateien und Arbeitsordner",
		);
	});
	await attempt("agenten", async () => {
		const url = new URL(base);
		url.search = "?demo-locale=de&demo-fast&demo-start=signed-in";
		url.hash = "/agents";
		await page.goto(url.href, { waitUntil: "commit" });
		const sessions = page.locator("[data-agent-session-row]:visible");
		await sessions.first().waitFor({ timeout: 150000 });
		await photo(
			"agenten",
			sessions,
			"Agentenbereich mit Liste der gespeicherten Sitzungen",
		);
	});
	await attempt("routinen", async () => {
		await route("/routines/new");
		await photo(
			"routinen",
			page.getByRole("button", {
				name: /^(Create routine|Routine erstellen)$/,
			}),
			"Eine Routine entwerfen",
		);
	});
	await attempt("suche", async () => {
		await route("/search");
		const input = page
			.locator('[contenteditable="true"]:visible,input[type=search]:visible')
			.first();
		await input.fill("Donautal");
		await page.waitForTimeout(1100);
		await page.evaluate(() => window.__MACRO_DEMO__.idle(300, 6000));
		await photo("suche", input, "Suche nach Donautal");
	});
} finally {
	await ctx.close();
	await browser.close();
}
