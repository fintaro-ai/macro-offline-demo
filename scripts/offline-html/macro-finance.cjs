// Compact build for the published Macro client + its native Finance route.
// See docs/demo/finance-review.md for the pinned client and full Vite build.
const fs = require("node:fs");
const { join, resolve, dirname } = require("node:path");
const { gzipSync, gunzipSync } = require("node:zlib");
const { createHash } = require("node:crypto");
const { createRequire } = require("node:module");

const [input, output] = process.argv.slice(2);
if (!input || !output || fs.existsSync(output))
	throw Error(
		"Usage: node macro-finance.cjs <packed-client.html> <new-output.html>",
	);
const deps = resolve(process.env.MACRO_DEPS || join(__dirname, "../.."));
const load = createRequire(join(deps, "package.json"));
const esbuild = load("esbuild");
const babel = load("@babel/core");
const acorn = load("acorn");
const solid = createRequire(load.resolve("vite-plugin-solid"))(
	"babel-preset-solid",
);
const src = join(__dirname, "../../apps/web/src/demo/finance");
const client = fs.readFileSync(input);
const digest = (data) => createHash("sha256").update(data).digest("hex");
const start = Buffer.from(
	'<script id="macro-package-code" type="application/octet-stream">',
);
const split = client.indexOf(start);
if (split < 0 || split !== client.lastIndexOf(start))
	throw Error("Missing Macro package");
const end = client.indexOf("</script>", split);
const payload = client.toString("ascii", split + start.length, end);
const pkg = JSON.parse(gunzipSync(Buffer.from(payload, "base64")));
const modules = pkg.modules;
const vendor = "vendor-1-DtNtgUFG.js";
const routes = "startup-app-2-D1QBDcJ7.js";
const finance = "fintaro-finance.js";
const prefix = "macro-offline:/";
if (!modules[vendor] || !modules[routes] || !modules[finance])
	throw Error("Unexpected base client");
function once(text, before, after) {
	const pos = text.indexOf(before);
	if (pos < 0 || pos !== text.lastIndexOf(before))
		throw Error("Unexpected input: " + before);
	return text.slice(0, pos) + after + text.slice(pos + before.length);
}
// The compact build uses the pinned client instead of rebuilding Vite's
// preset glob. Register the generated kit in the same Studio, gallery, AI
// and picker as the source build. Fail on a different client layout.
function registerFinanceTheme() {
	const kit = JSON.parse(
		fs.readFileSync(join(src, "../studio/presets/fintaro-finance.json"), "utf8"),
	);
	const studio = "startup-app-1-HAxbtWtv.js";
	const picker = "shell-DXnbqpDm.js";
	const moduleName = "fintaro-finance-preset.js";
	if (kit.id !== "fintaro-finance" || !kit.updatedAt || modules[moduleName])
		throw Error("Unexpected Finance preset");
	modules[moduleName] = "export default " + JSON.stringify(kit) + ";";
	const entries = [
		["Af=[`fintaro-workspace`,", "Af=[`fintaro-workspace`,`fintaro-finance`,"],
		["brands:[`fintaro-workspace`,", "brands:[`fintaro-workspace`,`fintaro-finance`,"],
		['"fintaro-workspace":`2026-12-07T00:00:00.000Z`',
			'"fintaro-workspace":`2026-12-07T00:00:00.000Z`,"fintaro-finance":' +
				JSON.stringify(kit.updatedAt)],
		['"./fintaro-workspace.json":',
			'"./fintaro-finance.json":()=>import("' + prefix + moduleName +
				'").then(m=>m.default),"./fintaro-workspace.json":'],
	];
	for (const [before, after] of entries)
		modules[studio] = once(modules[studio], before, after);
	modules[picker] = once(
		modules[picker],
		"d_=[`kira`,`fintaro-workspace`]",
		"d_=[`kira`,`fintaro-workspace`,`fintaro-finance`]",
	);
}

// A file: reload can drop both browser storage areas while IndexedDB keeps
// the kit. Carry the selected mode in the normal demo link, alongside the
// existing route. Remove the hint when switching to another kit.
function keepFileAppearance() {
	if (location.protocol !== "file:" || window.parent !== window) return;
	const root = document.documentElement;
	let active = false;
	const sync = () => {
		const finance = root.dataset.brandKit === "fintaro-finance";
		if (!finance && !active) return;
		try {
			const url = new URL(location.href);
			if (url.searchParams.has("demo-reset")) return;
			const mode = JSON.parse(localStorage.getItem("macro-theme-mode") || "null");
			if (finance && ["dark", "light", "system"].includes(mode))
				url.searchParams.set("demo-theme", mode);
			else if (active) url.searchParams.delete("demo-theme");
			active = finance;
			if (url.href !== location.href)
				history.replaceState(history.state, "", url.href);
		} catch {
			// A browser may disable localStorage for file URLs.
		}
	};
	new MutationObserver(sync).observe(root, {
		attributeFilter: ["data-brand-kit", "data-theme-light"],
	});
}

// Resolve the same already-loaded Solid instance, router, typed IDs and task
// handlers as the rest of the client. A second Solid instance loses pane context.
const reexport = (name, spec) =>
	"export {" + spec + '} from "' + prefix + name + '";\n';
const commons = "startup-app-canvasRender-3-CDlfLTto.js";
const solidExports = [...modules[vendor].matchAll(/\bas FT_([\w$]+)/g)].map(
	([, s]) => "FT_" + s + " as " + s,
);
// The prebuilt client already carries all three sample PDFs and its PDF.js
// runtime. Reuse its module map and its bundled classic worker on file://.
const proofs = {
	"assets/documents-editors/rechnung-rz-sued.de.pdf?inline": "rechnung-rz-sued.de-BoYhx-7Q.js",
	"assets/documents-editors/honorarnote-moser.de.pdf?inline": "honorarnote-moser.de-ByWRl4oa.js",
	"pdfjs-dist": "pdf-Crjz9rTC.js",
};
const worker = "pdfjs-worker-anw5SW9o.js";
// The account view's invoice reminder uses Macro's email follow-up. The
// pinned client keeps the mutation module-private; export it for the view.
const reminders = "startup-app-canvasRender-10-ZB48GKOU.js";
function exportFollowup() {
	const fn =
		"async function mT(e,t,n){let r=await on(()=>Cr.reminders.setEmailFollowup(e,t))";
	modules[reminders] = once(modules[reminders], fn, "export {mT as FTFollowup};" + fn);
}
if (!pkg.workers[worker] || !modules[proofs["pdfjs-dist"]])
	throw Error("Missing packaged PDF.js runtime");
const targets = {
	"features/block-pdf/PdfViewer/pdfjs-worker?worker":
		`export default function PdfJsWorker() {
			const url = globalThis.__macroOfflineURL("file:///__macro_offline__/${worker}");
			return new Worker(url.href, { type: "classic" });
		}`,
	"solid-js":
		reexport(vendor, solidExports.join(",")) +
		'import {FT_isHydrating as isHydrating} from "' +
		prefix +
		vendor +
		'";\nexport ' +
		fs
			.readFileSync(join(deps, "node_modules/solid-js/web/dist/web.js"), "utf8")
			.match(/function setProperty\(node, name, value\) \{[^}]*\}/)[0],
	"@ui":
		reexport(
			"startup-app-canvasRender-2-z6kL2AM7.js",
			"It as Button, Ot as Input, pt as Badge, Lt as buttonClasses, Jn as Panel, Xn as Scroll, R as Item, L as Card, Kt as Hotkey, mt as CountBadge",
		) + reexport(commons, "di as Tabs, Ti as NavRow, bi as ProgressRing"),
	"@app/lib/split-router": reexport(
		"startup-app-canvasRender-5-D5mP_Mzv.js",
		"fc as useNavigate, vc as createSearchParams",
	),
	"@app/routes/routes": reexport(
		"startup-app-3-Ocx2BRA2.js",
		"sr as taskDetailRoute",
	),
	"@core/mobile/isTouchDevice": reexport(
		"startup-app-canvasRender-1-CmlNd5QA.js",
		"Pr as isTouchDevice",
	),
	"@core/util/fireAndForget": reexport(
		"startup-app-canvasRender-1-CmlNd5QA.js",
		"zi as fireAndForget",
	),
	"@property/constants": reexport(commons, "Z as PROPERTY_OPTION_IDS"),
	"@queries/reminders/email-followup": reexport(
		reminders,
		"w as useEmailFollowupQuery, FTFollowup as executeEmailFollowup",
	),
	"store/current": reexport("startup-app-1-HAxbtWtv.js", "ya as getDemoStore"),
	"store/ids": reexport("startup-app-1-HAxbtWtv.js", "Hi as ids"),
	"handlers/auth/model": reexport("model-DynK1RbE.js", "l as teamOf"),
	"handlers/tasks-projects-databases/model":
		reexport(commons, "Q as SYS") + reexport("model-DDm15Hf3.js", "r as TPD"),
	"handlers/tasks-projects-databases/tasks-rest": reexport(
		"tasks-rest-FP9zePST.js",
		"t as createTask",
	),
	"handlers/tasks-projects-databases/properties": reexport(
		"properties-hRBwePJO.js",
		"n as V, h as optionLabel, D as valueOf",
	),
	"handlers/tasks-projects-databases/tasks": reexport(
		"tasks-BwVE5Zum.js",
		"h as tasksTable, o as isTaskDone, m as taskStatus",
	),
};
targets["solid-js/web"] = targets["solid-js"];
const compile = (code, filename) => {
	const jsx = esbuild.transformSync(code, {
		loader: "tsx",
		jsx: "preserve",
		target: "esnext",
	}).code;
	return {
		contents: babel.transformSync(jsx, {
			filename,
			babelrc: false,
			configFile: false,
			presets: [[solid, { generate: "dom", hydratable: false }]],
		}).code,
		loader: "js",
		resolveDir: dirname(filename),
	};
};
const plugin = {
	name: "macro-imports",
	setup(build) {
		build.onResolve({ filter: /.*/ }, (args) => {
			if (args.path.startsWith(prefix))
				return { path: args.path, external: true };
			const key = args.path.replace(/^(\.\.\/)+/, "");
			if (Object.hasOwn(proofs, key))
				return { path: prefix + proofs[key], external: true };
			if (Object.hasOwn(targets, key)) return { path: key, namespace: "macro" };
			if (/^@phosphor\/[a-z0-9-]+\.svg$/.test(key))
				return {
					path: join(
						deps,
						"node_modules/@phosphor-icons/core/assets/regular",
						key.slice(10),
					),
					namespace: "icon",
				};
		});
		build.onLoad({ filter: /.*/, namespace: "macro" }, (args) => ({
			contents: targets[args.path],
		}));
		build.onLoad({ filter: /.*/, namespace: "icon" }, (args) => {
			const shape = fs
				.readFileSync(args.path, "utf8")
				.replace(/<svg[^>]*>/, '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">')
				.replace(/<title>.*?<\/title>/, "");
			return compile(
				"export default function Icon(){return " + shape + "}",
				args.path + ".tsx",
			);
		});
		build.onLoad({ filter: /\.tsx$/ }, (args) =>
			compile(fs.readFileSync(args.path, "utf8"), args.path),
		);
	},
};
async function main() {
	registerFinanceTheme();
	exportFollowup();
	const build = await esbuild.build({
		entryPoints: [join(src, "route-view.tsx")],
		bundle: true,
		write: false,
		outdir: "out",
		format: "esm",
		target: "esnext",
		platform: "browser",
		plugins: [plugin],
		charset: "utf8",
		nodePaths: [join(deps, "node_modules")],
		legalComments: "inline",
		minify: true,
	});
	const js = build.outputFiles.find((f) => f.path.endsWith(".js")).text;
	const css = build.outputFiles.find((f) => f.path.endsWith(".css")).text;
	const parse = (code) =>
		acorn.parse(code, { ecmaVersion: "latest", sourceType: "module" }).body;
	const exportsOf = (ast) =>
		new Set(
			ast.flatMap((n) =>
				n.type === "ExportDefaultDeclaration"
					? ["default"]
					: n.type === "ExportNamedDeclaration"
					? n.specifiers.map((s) => s.exported.name)
					: [],
			),
		);
	const ast = parse(js);
	if (!exportsOf(ast).has("FinanceRouteView"))
		throw Error("No route component");
	for (const node of ast.filter((n) => n.type === "ImportDeclaration")) {
		const name = node.source.value.slice(prefix.length);
		if (!modules[name]) throw Error("Missing client module " + name);
		const names = exportsOf(parse(modules[name]));
		for (const spec of node.specifiers) {
			const id = spec.type === "ImportDefaultSpecifier" ? "default" : spec.imported.name;
			if (!names.has(id)) throw Error("Missing " + name + " export " + id);
		}
	}
	modules[finance] = js;
	modules[routes] = once(
		modules[routes],
		'id:"view-finance",path:"finance",claim:',
		'id:"view-finance",path:"finance",search:["finance"],claim:',
	);
	let head = client.toString("utf8", 0, split);
	head = once(head, "</head>", `<script>(${keepFileAppearance})();</script></head>`);
	const old = head.match(/<style id="fintaro-finance">[\s\S]*?<\/style>/)?.[0];
	if (!old || /<\/style/i.test(css)) throw Error("Unexpected Finance styles");
	head = once(head, old, '<style id="macro-finance">' + css + "</style>");
	head = once(
		head,
		"?demo-brand=fintaro-workspace&demo-locale=de&workspace-shell=off",
		"?demo-brand=fintaro-finance&demo-locale=de&workspace-shell=off",
	);
	// Avoid materialising all 66 MB of JS as one UTF-16 JSON string and then
	// keeping it in the runtime asset resolver alongside the module blobs.
	const encode = (obj) =>
		gzipSync(JSON.stringify(obj), { level: 6 }).toString("base64");
	const packed = encode({ ...pkg, modules: {} });
	const batches = [];
	let batch = {},
		size = 0;
	for (const [file, code] of Object.entries(modules)) {
		if (size && size + code.length > 2_000_000) {
			batches.push(encode(batch));
			batch = {};
			size = 0;
		}
		batch[file] = code;
		size += code.length;
	}
	if (size) batches.push(encode(batch));
	const loaderStart = client.lastIndexOf(
		"<script>(async function loadOfflineMacro()",
	);
	if (loaderStart <= end) throw Error("Missing client bootstrap");
	const loader = once(
		client.toString("utf8", loaderStart),
		"for(const [key,code] of Object.entries(pkg.modules)) {",
		`for (const el of document.querySelectorAll('script[data-macro-modules]')) {
    const stream = new Blob([bytes(el.textContent)]).stream().pipeThrough(new DecompressionStream('gzip'));
    el.textContent = ''; el.remove();
    for (const [key,code] of Object.entries(await new Response(stream).json())) {`,
	);
	const boot = once(
		loader,
		"const map=document.createElement('script');map.type=",
		"}\n  const map=document.createElement('script');map.type=",
	);
	head = head.replace(/<link rel="preload" data-macro-href="[^"]+"[^>]*>/g, "");
	const fd = fs.openSync(output, "wx");
	try {
		for (const chunk of [
			head,
			start,
			packed,
			client.subarray(end, loaderStart),
		])
			fs.writeFileSync(fd, chunk);
		for (const data of batches)
			fs.writeFileSync(
				fd,
				'<script type="application/octet-stream" data-macro-modules>' +
					data +
					"</script>\n",
			);
		fs.writeFileSync(fd, boot);
	} finally {
		fs.closeSync(fd);
	}
	console.log({
		inputSHA256: digest(client),
		modules: Object.keys(modules).length,
		financeBytes: js.length,
		cssBytes: css.length,
		output,
	});
}
main().catch((e) => {
	console.error(e);
	process.exitCode = 1;
});
