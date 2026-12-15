// node --test scripts/demo-pages/publish-gh-pages.test.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { publish, redact } from "./publish-gh-pages.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const NOT_FOUND = readFileSync(join(here, "404.html"), "utf8");
let work;

const git = (args, cwd) =>
	execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

function bareRemote() {
	const remote = join(work, "remote.git");
	git(["init", "--quiet", "--bare", "-b", "main", remote]);
	return remote;
}

/** A packed site: index.html, .nojekyll, 404.html and some files. */
function site(name, files = {}) {
	const dir = join(work, name);
	const all = {
		"index.html": `<p>${name}</p>`,
		".nojekyll": "",
		"404.html": NOT_FOUND,
		...files,
	};
	for (const [path, text] of Object.entries(all)) {
		mkdirSync(dirname(join(dir, path)), { recursive: true });
		writeFileSync(join(dir, path), text);
	}
	return dir;
}

function tree(remote) {
	return git(["ls-tree", "-r", "--name-only", "gh-pages"], remote)
		.split("\n")
		.sort();
}

const show = (remote, path) => git(["show", `gh-pages:${path}`], remote);
const commits = (remote) =>
	Number(git(["rev-list", "--count", "gh-pages"], remote));

beforeEach(() => {
	work = mkdtempSync(join(tmpdir(), "publish-test-"));
});
afterEach(() => rmSync(work, { recursive: true, force: true }));

test("a root publish keeps configured lanes and routes their missing paths", () => {
	const remote = bareRemote();
	const lanesConfig = join(work, "demo-lanes.json");
	writeFileSync(
		lanesConfig,
		JSON.stringify({ "team-a": { branchPrefix: "team-a/" } }),
	);

	publish({
		site: site("root1", { "assets/a.js": "a1" }),
		remote,
		root: true,
		lanesConfig,
	});
	publish({
		site: site("lane1", { "assets/x.js": "x" }),
		remote,
		lane: "team-a",
		lanesConfig,
	});
	publish({
		site: site("root2", { "assets/b.js": "b2" }),
		remote,
		root: true,
		lanesConfig,
	});

	assert.deepEqual(tree(remote), [
		".nojekyll",
		"404.html",
		"assets/b.js",
		"index.html",
		"lanes.json",
		"team-a/.nojekyll",
		"team-a/404.html",
		"team-a/assets/x.js",
		"team-a/index.html",
	]);
	assert.equal(show(remote, "index.html"), "<p>root2</p>");
	assert.equal(show(remote, "team-a/index.html"), "<p>lane1</p>");
	assert.deepEqual(JSON.parse(show(remote, "lanes.json")), {
		lanes: ["team-a"],
	});
	assert.match(show(remote, "404.html"), /var lanes = \["team-a"\];/);
	assert.equal(commits(remote), 1);
});

test("a lane publish replaces only its own folder", () => {
	const remote = bareRemote();
	const lanesConfig = false;
	publish({ site: site("root", {}), remote, root: true, lanesConfig });
	publish({
		site: site("a1", { "old.js": "1" }),
		remote,
		lane: "team-a",
		lanesConfig,
	});
	publish({ site: site("b1", {}), remote, lane: "team-b", lanesConfig });
	publish({
		site: site("a2", { "new.js": "2" }),
		remote,
		lane: "team-a",
		lanesConfig,
	});

	const files = tree(remote);
	assert.ok(files.includes("team-a/new.js"));
	assert.ok(!files.includes("team-a/old.js"));
	assert.ok(files.includes("team-b/index.html"));
	assert.equal(show(remote, "index.html"), "<p>root</p>");
	assert.deepEqual(JSON.parse(show(remote, "lanes.json")), {
		lanes: ["team-a", "team-b"],
	});
});

test("a root publish drops a lane that is no longer configured", () => {
	const remote = bareRemote();
	const lanesConfig = join(work, "demo-lanes.json");
	writeFileSync(lanesConfig, JSON.stringify({ "team-a": {} }));
	publish({ site: site("root1"), remote, root: true, lanesConfig });
	publish({ site: site("lane1"), remote, lane: "team-a", lanesConfig });

	writeFileSync(lanesConfig, "{}");
	publish({ site: site("root2"), remote, root: true, lanesConfig });

	assert.ok(!tree(remote).some((path) => path.startsWith("team-a/")));
	assert.deepEqual(JSON.parse(show(remote, "lanes.json")), { lanes: [] });
});

test("a lane may not take a folder of the root", () => {
	const remote = bareRemote();
	publish({
		site: site("root", { "assets/a.js": "a" }),
		remote,
		root: true,
		lanesConfig: false,
	});

	assert.throws(
		() =>
			publish({
				site: site("lane"),
				remote,
				lane: "assets",
				lanesConfig: false,
			}),
		/already has assets\//,
	);
});

test("the combined site must stay under the size limit", () => {
	const remote = bareRemote();
	publish({
		site: site("root", { "big.bin": "x".repeat(600) }),
		remote,
		root: true,
		lanesConfig: false,
	});

	assert.throws(
		() =>
			publish({
				site: site("lane", { "big.bin": "y".repeat(600) }),
				remote,
				lane: "team-a",
				lanesConfig: false,
				maxSiteBytes: 1000,
			}),
		/GitHub Pages publishes at most 1000/,
	);
	assert.equal(show(remote, "index.html"), "<p>root</p>");
});

test("a dry run assembles without pushing", () => {
	const remote = bareRemote();
	publish({ site: site("root"), remote, root: true, lanesConfig: false });
	const out = join(work, "out");

	const result = publish({
		site: site("lane"),
		remote,
		lane: "team-a",
		lanesConfig: false,
		dryRun: out,
	});

	assert.equal(result.pushed, false);
	assert.match(result.report, /lanes: team-a/);
	assert.equal(
		readFileSync(join(out, "team-a/index.html"), "utf8"),
		"<p>lane</p>",
	);
	assert.ok(!tree(remote).some((path) => path.startsWith("team-a/")));
});

test("a publish into an empty remote starts the branch", () => {
	const remote = bareRemote();

	publish({ site: site("lane"), remote, lane: "team-a", lanesConfig: false });

	assert.deepEqual(tree(remote), [
		".nojekyll",
		"lanes.json",
		"team-a/.nojekyll",
		"team-a/404.html",
		"team-a/index.html",
	]);
});

test("refuses a folder that pack.mjs did not make", () => {
	const dir = join(work, "raw");
	mkdirSync(dir);
	writeFileSync(join(dir, "index.html"), "");

	assert.throws(
		() => publish({ site: dir, remote: bareRemote(), root: true }),
		/\.nojekyll/,
	);
});

test("never prints a token in a remote URL", () => {
	// Built from parts so the credential does not read as an address.
	const host = "github.com/owner/repo.git";
	assert.equal(
		redact(`https://x-access-token:secret${"@"}${host}`),
		`https://***${"@"}${host}`,
	);
});

test("the root 404 page sends a lane’s web path back to that lane", () => {
	const script = NOT_FOUND.match(/<script>([\s\S]*?)<\/script>/)[1]
		.replace("'__DEMO_BASE_PATH__'", JSON.stringify("/repo/"))
		.replace("'__DEMO_LANES__'", JSON.stringify(["team-a"]));
	const land = (pathname) => {
		let target;
		const location = {
			pathname,
			hostname: "owner.github.io",
			search: "",
			hash: "",
			replace: (url) => {
				target = url;
			},
		};
		new Function("location", script)(location);
		return target;
	};

	assert.equal(
		land("/repo/team-a/app/settings/billing"),
		"/repo/team-a/#/settings/billing",
	);
	assert.equal(land("/repo/app/mail"), "/repo/#/mail");
	assert.equal(land("/repo/other/app/mail"), "/repo/#/other/app/mail");
});
